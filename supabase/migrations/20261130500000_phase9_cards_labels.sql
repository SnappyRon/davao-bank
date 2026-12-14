-- Phase 9 · Card labels without simulation wording
--
-- Re-creates only the three Phase 9 cards read functions that emit the
-- hardcoded card-payment label. Function bodies are byte-identical to
-- 20261130200000 except for the label text. Also renames an already-seeded
-- card biller display name; the historical seed hook is untouched.

create or replace function public.get_my_card_statement(p_statement_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
  v_paid bigint;
  v_payments jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select s.*, cc.masked_last4, cc.credit_limit_cents
    into v_row
  from public.credit_card_statements s
  join public.credit_cards cc on cc.user_id = s.user_id
  where s.id = p_statement_id and s.user_id = v_uid;

  if not found then
    return null;
  end if;

  v_paid := public._phase9_cards_paid_for_statement(p_statement_id);

  select coalesce(jsonb_agg(jsonb_build_object(
      'reference_id', public._phase9_format_reference(t.id),
      'label', 'Card payment · Davao Bank Card',
      'amount_cents', le.amount,
      'created_at', t.created_at
    ) order by t.created_at desc), '[]'::jsonb)
  into v_payments
  from public.bill_payments bp
  join public.billers b on b.id = bp.biller_id
  join public.transactions t on t.id = bp.transaction_id
  join public.ledger_entries le on le.transaction_id = t.id and le.direction = 'debit' and le.account_id = bp.payer_account
  where bp.biller_reference = v_row.payment_reference
    and bp.payer_account in (select id from public.accounts where user_id = v_uid);

  return jsonb_build_object(
    'id', v_row.id,
    'masked_last4', v_row.masked_last4,
    'period_start', v_row.period_start,
    'period_end', v_row.period_end,
    'issued_at', v_row.issued_at,
    'due_date', v_row.due_date,
    'total_due_cents', v_row.total_due_cents,
    'minimum_due_cents', v_row.minimum_due_cents,
    'paid_cents', v_paid,
    'amount_due_cents', greatest(v_row.total_due_cents - v_paid, 0),
    'payment_reference', v_row.payment_reference,
    'payments', v_payments
  );
end;
$$;

create or replace function public.get_my_card_transactions(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  with raw_rows as (
    select
      t.created_at,
      jsonb_build_object(
        'reference_id', public._phase9_format_reference(t.id),
        'type', 'card_merchant_payment',
        'label', 'Card merchant payment · ' || m.name,
        'amount_cents', le.amount,
        'created_at', t.created_at
      ) as item
    from public.transfers tr
    join public.transactions t on t.id = tr.transaction_id
    join public.accounts a on a.id = tr.from_account
    join public.demo_merchants m on m.settlement_account_id = tr.to_account
    join public.ledger_entries le on le.transaction_id = t.id and le.account_id = tr.from_account and le.direction = 'debit'
    where a.user_id = v_uid and t.reference like 'Card merchant:%'
    union all
    select
      t.created_at,
      jsonb_build_object(
        'reference_id', public._phase9_format_reference(t.id),
        'type', 'card_payment',
        'label', 'Card payment · Davao Bank Card',
        'amount_cents', le.amount,
        'created_at', t.created_at
      ) as item
    from public.bill_payments bp
    join public.billers b on b.id = bp.biller_id
    join public.credit_cards cc on cc.biller_id = b.id
    join public.accounts a on a.id = bp.payer_account
    join public.transactions t on t.id = bp.transaction_id
    join public.ledger_entries le on le.transaction_id = t.id and le.account_id = bp.payer_account and le.direction = 'debit'
    where a.user_id = v_uid and cc.user_id = v_uid
  ), limited as (
    select item, created_at from raw_rows order by created_at desc limit v_limit
  )
  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb)
    into v_result
  from limited;

  return v_result;
end;
$$;

create or replace function public.admin_get_card_activity(p_user_id uuid, p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_result jsonb;
begin
  perform public.assert_admin_aal2();
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  with raw_rows as (
    select t.created_at, jsonb_build_object(
      'reference_id', public._phase9_format_reference(t.id), 'type', 'card_merchant_payment',
      'label', 'Card merchant payment · ' || m.name,
      'amount_cents', le.amount, 'created_at', t.created_at
    ) as item
    from public.transfers tr
    join public.transactions t on t.id = tr.transaction_id
    join public.accounts a on a.id = tr.from_account
    join public.demo_merchants m on m.settlement_account_id = tr.to_account
    join public.ledger_entries le on le.transaction_id = t.id and le.account_id = tr.from_account and le.direction = 'debit'
    where a.user_id = p_user_id and t.reference like 'Card merchant:%'
    union all
    select t.created_at, jsonb_build_object(
      'reference_id', public._phase9_format_reference(t.id), 'type', 'card_payment',
      'label', 'Card payment · Davao Bank Card',
      'amount_cents', le.amount, 'created_at', t.created_at
    )
    from public.bill_payments bp
    join public.billers b on b.id = bp.biller_id
    join public.credit_cards cc on cc.biller_id = b.id
    join public.accounts a on a.id = bp.payer_account
    join public.transactions t on t.id = bp.transaction_id
    join public.ledger_entries le on le.transaction_id = t.id and le.account_id = bp.payer_account and le.direction = 'debit'
    where a.user_id = p_user_id and cc.user_id = p_user_id
  ), limited as (
    select item, created_at from raw_rows order by created_at desc limit v_limit
  )
  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_result from limited;

  perform public.write_audit(
    'admin_card_viewed', 'card_activity', p_user_id::text,
    jsonb_build_object('staff_id', auth.uid(), 'target_user_id', p_user_id, 'result', 'activity_only')
  );
  return v_result;
end;
$$;

-- Display-only rename. No id, settlement account, role or money path changes.
-- The historical seed hook is intentionally untouched; QA must confirm the
-- hosted seed order does not recreate the old demo biller after this rename.
update public.billers b
set name = btrim(regexp_replace(b.name, '\s*\(simulation\)\s*$', ''))
where b.name like 'Davao Bank Card%'
  and b.name like '%(simulation)%'
  and not exists (
    select 1
    from public.billers other
    where other.name = 'Davao Bank Card' and other.id <> b.id
  );
