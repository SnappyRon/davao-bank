-- Phase 9 · Stage 9K — one digital debit card per customer account
--
-- Builds on 20261130200000 (never edited). Customer-owned active PHP savings
-- or checking accounts get a simulated debit card automatically at insert and
-- through a one-time idempotent backfill. No real PAN/CVV is generated: the
-- existing fake generator and encryption helpers are reused unchanged.

-- ---------------------------------------------------------------------------
-- Internal issue helper (never executable by client roles)
-- ---------------------------------------------------------------------------

create or replace function public._phase9_issue_debit_card(p_account_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_existing uuid;
  v_owner uuid;
  v_type text;
  v_currency text;
  v_status text;
  v_role text;
  v_seed integer;
  v_pan text;
  v_expiry date := ((now() at time zone 'Asia/Manila')::date + interval '1 year')::date;
  v_card_id uuid;
begin
  if p_account_id is null then
    return null;
  end if;

  -- Serialise concurrent issue attempts for the same account.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_account_id::text)::bigint);

  select d.id into v_existing
  from public.digital_debit_cards d
  where d.linked_account_id = p_account_id and d.status in ('active', 'frozen')
  order by d.created_at desc limit 1;
  if v_existing is not null then
    return v_existing;
  end if;

  select a.user_id, a.type, a.currency, a.status, p.role
    into v_owner, v_type, v_currency, v_status, v_role
  from public.accounts a
  join public.profiles p on p.id = a.user_id
  where a.id = p_account_id;
  if not found then
    return null;
  end if;

  -- System/biller/merchant, admin, non-PHP and inactive accounts are skipped.
  if v_role <> 'customer'
     or v_type not in ('savings', 'checking')
     or v_currency <> 'PHP'
     or v_status <> 'active' then
    return null;
  end if;

  v_seed := floor(random() * 10)::integer;
  v_pan := public._phase9_fake_pan(v_seed);

  begin
    insert into public.digital_debit_cards (
      user_id, linked_account_id, masked_last4, expiry_month, expiry_year,
      status, online_purchases_enabled, daily_limit_cents, pan_ciphertext, cvv_ciphertext
    ) values (
      v_owner, p_account_id, right(v_pan, 4),
      extract(month from v_expiry)::integer,
      extract(year from v_expiry)::integer,
      'active', true, 50000000,
      public._phase9_cards_encrypt(v_pan),
      public._phase9_cards_encrypt(public._phase9_fake_cvv(v_seed))
    )
    returning id into v_card_id;
  exception when unique_violation then
    -- A concurrent insert won the partial unique index; reuse its usable card.
    select d.id into v_card_id
    from public.digital_debit_cards d
    where d.linked_account_id = p_account_id and d.status in ('active', 'frozen')
    order by d.created_at desc limit 1;
  end;

  return v_card_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Customer account predicate used by the trigger and backfill
-- ---------------------------------------------------------------------------

-- Stage 9H's linked-account guard only accepted savings accounts. Stage 9K
-- allows checking too, while keeping owner, role, currency and status checks.
create or replace function public._phase9_cards_check_linked_account()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_owner uuid;
  v_type text;
  v_currency text;
  v_status text;
  v_role text;
begin
  select a.user_id, a.type, a.currency, a.status, p.role
    into v_owner, v_type, v_currency, v_status, v_role
  from public.accounts a
  join public.profiles p on p.id = a.user_id
  where a.id = new.linked_account_id;

  if not found then
    raise exception 'Linked account not found';
  end if;
  if v_owner <> new.user_id then
    raise exception 'Linked account does not belong to the card owner';
  end if;
  if v_role <> 'customer' then
    raise exception 'Card owner must be a customer';
  end if;
  if v_type not in ('savings', 'checking') or v_currency <> 'PHP' or v_status <> 'active' then
    raise exception 'Card requires an active PHP customer account';
  end if;
  return new;
end;
$$;

create or replace function public._phase9_cards_issue_on_account_insert()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform public._phase9_issue_debit_card(new.id);
  return new;
end;
$$;

drop trigger if exists trg_phase9_cards_issue_account on public.accounts;
create trigger trg_phase9_cards_issue_account
  after insert on public.accounts
  for each row execute function public._phase9_cards_issue_on_account_insert();

-- ---------------------------------------------------------------------------
-- One-time, repeatable backfill (safe to rerun)
-- ---------------------------------------------------------------------------

create or replace function public._phase9_cards_backfill_accounts()
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_account record;
  v_issued integer := 0;
begin
  for v_account in
    select a.id
    from public.accounts a
    join public.profiles p on p.id = a.user_id
    where p.role = 'customer'
      and a.type in ('savings', 'checking')
      and a.currency = 'PHP'
      and a.status = 'active'
      and not exists (
        select 1 from public.digital_debit_cards d
        where d.linked_account_id = a.id and d.status in ('active', 'frozen')
      )
    order by a.created_at, a.id
  loop
    if public._phase9_issue_debit_card(v_account.id) is not null then
      v_issued := v_issued + 1;
    end if;
  end loop;
  return v_issued;
end;
$$;

select public._phase9_cards_backfill_accounts();

revoke all on function public._phase9_issue_debit_card(uuid) from public, anon, authenticated, service_role;
revoke all on function public._phase9_cards_check_linked_account() from public, anon, authenticated, service_role;
revoke all on function public._phase9_cards_issue_on_account_insert() from public, anon, authenticated, service_role;
revoke all on function public._phase9_cards_backfill_accounts() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Customer read shape: one usable debit card per linked account
-- ---------------------------------------------------------------------------

create or replace function public.get_my_cards()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_debits jsonb;
  v_credit jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  with usable as (
    select distinct on (a.id)
      d.id, d.linked_account_id, d.masked_last4, d.expiry_month, d.expiry_year,
      d.status, d.online_purchases_enabled, d.daily_limit_cents, d.created_at,
      a.account_number, a.type as account_type
    from public.digital_debit_cards d
    join public.accounts a on a.id = d.linked_account_id
    where d.user_id = v_uid
      and a.user_id = v_uid
      and d.status in ('active', 'frozen')
    order by a.id, case d.status when 'active' then 0 else 1 end, d.created_at desc
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id,
      'label', initcap(u.account_type) || ' •• ' || right(u.account_number, 4),
      'account_label', initcap(u.account_type) || ' •• ' || right(u.account_number, 4),
      'linked_account_label', initcap(u.account_type) || ' •• ' || right(u.account_number, 4),
      'account_type', u.account_type,
      'linked_account_id', u.linked_account_id,
      'linked_account_last4', right(u.account_number, 4),
      'masked_last4', u.masked_last4,
      'display_number', '•••• ' || u.masked_last4,
      'expiry_month', u.expiry_month,
      'expiry_year', u.expiry_year,
      'status', u.status,
      'online_purchases_enabled', u.online_purchases_enabled,
      'daily_limit_cents', u.daily_limit_cents,
      'remaining_daily_cents', greatest(u.daily_limit_cents - public._phase9_cards_spend_today(u.linked_account_id), 0),
      'remaining_card_day_spend_cents', greatest(u.daily_limit_cents - public._phase9_cards_spend_today(u.linked_account_id), 0)
    ) order by u.created_at), '[]'::jsonb)
  into v_debits
  from usable u;

  select jsonb_build_object(
      'masked_last4', cc.masked_last4,
      'display_number', '•••• ' || cc.masked_last4,
      'credit_limit_cents', cc.credit_limit_cents,
      'status', cc.status,
      'amount_due_cents', coalesce((
        select sum(greatest(s.total_due_cents - public._phase9_cards_paid_for_statement(s.id), 0))
        from public.credit_card_statements s where s.user_id = v_uid
      ), 0),
      'available_credit_cents', greatest(cc.credit_limit_cents - coalesce((
        select sum(greatest(s.total_due_cents - public._phase9_cards_paid_for_statement(s.id), 0))
        from public.credit_card_statements s where s.user_id = v_uid
      ), 0), 0)
    )
  into v_credit
  from public.credit_cards cc
  where cc.user_id = v_uid;

  return jsonb_build_object(
    'debit_cards', v_debits,
    'credit_card', v_credit,
    'notice', 'Simulation — virtual card. Payments use play money and a demo biller; no credit is extended.'
  );
end;
$$;

revoke all on function public.get_my_cards() from public, anon;
grant execute on function public.get_my_cards() to authenticated;
