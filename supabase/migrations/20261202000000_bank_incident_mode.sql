-- Phase 8 · Stage 8W — bank-wide emergency freeze (incident mode).
--
-- One singleton row, read-only to signed-in users, toggled only by aal2 staff
-- RPCs. The one shared guard is added as a single line to each outgoing-money
-- entry point; _transfer_core keeps all of its existing logic. Deposits and
-- incoming credits have no guard. The scheduled runner checks the singleton
-- before the loop and again each iteration, and special-cases BANK_PAUSED, so
-- an incident started mid-run never records a failed payment.

-- ------------------------------------------------------------------------------
-- 1. Singleton state
-- ------------------------------------------------------------------------------
create table if not exists public.bank_incident_state (
  singleton boolean primary key default true check (singleton),
  active boolean not null default false,
  started_at timestamptz null,
  started_by uuid null references public.profiles(id) on delete set null,
  reason_public text null,
  reason_internal text null
);

insert into public.bank_incident_state (singleton) values (true)
on conflict (singleton) do nothing;

alter table public.bank_incident_state enable row level security;
revoke all on public.bank_incident_state from public, anon, authenticated, service_role;
grant select (active, started_at, reason_public) on public.bank_incident_state to authenticated;

drop policy if exists "bank_incident_state_read_public_fields" on public.bank_incident_state;
create policy "bank_incident_state_read_public_fields" on public.bank_incident_state
  for select to authenticated using (singleton);

create index if not exists idx_bank_incident_state_active
  on public.bank_incident_state(active) where active;

-- Customer-facing security events, in addition to the existing Bantay kinds.
alter table public.security_events drop constraint if exists security_events_kind_check;
alter table public.security_events add constraint security_events_kind_check
  check (kind in (
    'risky_payment_challenged', 'risky_payment_warning', 'risky_payment_confirmed',
    'new_device', 'signin_failures', 'code_failures', 'mfa_changed',
    'password_changed', 'limit_changed', 'account_locked', 'account_unlocked',
    'protective_lock',
    'bank_incident', 'bank_incident_resolved'
  ));

-- ------------------------------------------------------------------------------
-- 2. One guard helper; clients cannot call it directly
-- ------------------------------------------------------------------------------
create or replace function public.assert_bank_not_paused()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.bank_incident_state where singleton and active
  ) then
    raise exception 'BANK_PAUSED';
  end if;
end;
$$;

revoke all on function public.assert_bank_not_paused() from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. Read status and aal2 staff toggle RPCs
-- ------------------------------------------------------------------------------
create or replace function public.get_bank_status()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state public.bank_incident_state%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  select * into v_state from public.bank_incident_state where singleton;
  if not found then
    return jsonb_build_object('active', false, 'started_at', null, 'reason_public', null);
  end if;

  return jsonb_build_object(
    'active', v_state.active,
    'started_at', case when v_state.active then v_state.started_at else null end,
    'reason_public', case when v_state.active then v_state.reason_public else null end
  );
end;
$$;

revoke all on function public.get_bank_status() from public, anon, service_role;
grant execute on function public.get_bank_status() to authenticated;

create or replace function public.admin_start_incident(
  p_reason_public text,
  p_reason_internal text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_public text := btrim(coalesce(p_reason_public, ''));
  v_internal text := btrim(coalesce(p_reason_internal, ''));
  v_body text := 'We''ve paused all transfers while we check a security issue. Your balance is safe and visible. Davao Bank will never ask you to move your money.';
  v_customer record;
  v_notified int := 0;
begin
  perform public.assert_admin_aal2();
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.is_admin() then raise exception 'Admin privilege required'; end if;
  if v_public = '' then raise exception 'Public reason is required'; end if;
  if v_internal = '' then raise exception 'Internal reason is required'; end if;
  if length(v_public) > 500 or length(v_internal) > 500 then
    raise exception 'Reason is too long';
  end if;

  update public.bank_incident_state
  set active = true,
      started_at = now(),
      started_by = auth.uid(),
      reason_public = v_public,
      reason_internal = v_internal
  where singleton
    and not active;

  if not found then raise exception 'Bank incident already active'; end if;

  for v_customer in
    select id from public.profiles where role = 'customer' and status = 'active'
  loop
    insert into public.security_events (user_id, kind, severity, facts)
    values (
      v_customer.id,
      'bank_incident',
      'warning',
      jsonb_build_object('title', 'Transfers are paused', 'body', v_body)
    );

    insert into public.notifications (user_id, type, message)
    values (v_customer.id, 'bank_incident', v_body);

    v_notified := v_notified + 1;
  end loop;

  perform public.write_audit(
    'bank_incident_started',
    'bank_incident_state',
    'true',
    jsonb_build_object(
      'reason_public', v_public,
      'reason_internal', v_internal,
      'notified_customers', v_notified
    )
  );

  return public.get_bank_status() || jsonb_build_object('notified_customers', v_notified);
end;
$$;

revoke all on function public.admin_start_incident(text, text) from public, anon, service_role;
grant execute on function public.admin_start_incident(text, text) to authenticated;

create or replace function public.admin_end_incident(p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := btrim(coalesce(p_note, ''));
  v_title text := 'Transfers are back on';
  v_body text := 'Transfers are back on. You can send money again.';
  v_customer record;
  v_notified int := 0;
begin
  perform public.assert_admin_aal2();
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.is_admin() then raise exception 'Admin privilege required'; end if;
  if v_note = '' then raise exception 'Closing note is required'; end if;
  if length(v_note) > 500 then raise exception 'Closing note is too long'; end if;

  update public.bank_incident_state
  set active = false,
      started_at = null,
      started_by = null,
      reason_public = null,
      reason_internal = null
  where singleton
    and active;

  if not found then raise exception 'No active bank incident'; end if;

  for v_customer in
    select id from public.profiles where role = 'customer' and status = 'active'
  loop
    insert into public.security_events (user_id, kind, severity, facts)
    values (
      v_customer.id,
      'bank_incident_resolved',
      'info',
      jsonb_build_object('title', v_title, 'body', v_body)
    );

    insert into public.notifications (user_id, type, message)
    values (v_customer.id, 'bank_incident_resolved', v_body);

    v_notified := v_notified + 1;
  end loop;

  perform public.write_audit(
    'bank_incident_ended',
    'bank_incident_state',
    'true',
    jsonb_build_object('note', v_note, 'notified_customers', v_notified)
  );

  return public.get_bank_status() || jsonb_build_object('notified_customers', v_notified);
end;
$$;

revoke all on function public.admin_end_incident(text) from public, anon, service_role;
grant execute on function public.admin_end_incident(text) to authenticated;

-- ------------------------------------------------------------------------------
-- 4. Outgoing-money guards. Each definition below is the latest applied body
--    with only the guard line added (scheduled runner has the skip branch).
-- ------------------------------------------------------------------------------

-- _transfer_core
CREATE OR REPLACE FUNCTION public._transfer_core(p_actor uuid, p_from uuid, p_to uuid, p_amount bigint, p_idempotency_key text, p_reference text, p_tx_type text DEFAULT 'transfer'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_existing_tx record;
  v_from_acc record;
  v_to_acc record;
  v_source_balance bigint;
  v_tx_id uuid;
  v_transfer_id uuid;
  v_clean_ref text;
  v_first_acc uuid;
  v_second_acc uuid;
  v_effective_type text := coalesce(p_tx_type, 'transfer');
begin
  -- Bank-wide emergency freeze guard (Phase 8 W).
  perform public.assert_bank_not_paused();
  -- 1. Idempotency First: check for existing transaction with same key
  if p_idempotency_key is not null and p_idempotency_key <> '' then
    select id, type, status, reference, created_at into v_existing_tx
    from public.transactions
    where idempotency_key = p_idempotency_key;

    if found then
      return jsonb_build_object(
        'id', v_existing_tx.id,
        'type', v_existing_tx.type,
        'status', v_existing_tx.status,
        'reference', v_existing_tx.reference,
        'created_at', v_existing_tx.created_at,
        'idempotent_replay', true
      );
    end if;
  else
    raise exception 'Idempotency key is required';
  end if;

  -- 2. Basic Validation & Authorization
  if p_actor is null then
    raise exception 'Authentication required';
  end if;

  -- Check actor profile suspension status
  if exists (
    select 1
    from public.profiles
    where id = p_actor
      and status <> 'active'
  ) then
    raise exception 'Your profile is suspended';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Transfer amount must be greater than zero';
  end if;

  if p_amount > 500000000 then -- PHP 5,000,000.00 prototype ceiling
    raise exception 'Transfer amount exceeds maximum allowed limit of PHP 5,000,000';
  end if;

  if p_from is null or p_to is null then
    raise exception 'Source and destination accounts are required';
  end if;

  if p_from = p_to then
    raise exception 'Cannot transfer funds to the same account';
  end if;

  -- 3. Concurrency Safety: Deterministic Row Locking
  if p_from < p_to then
    v_first_acc := p_from;
    v_second_acc := p_to;
  else
    v_first_acc := p_to;
    v_second_acc := p_from;
  end if;

  perform 1 from public.accounts where id = v_first_acc for update;
  perform 1 from public.accounts where id = v_second_acc for update;

  -- 4. Account Verification
  select id, account_number, user_id, status, currency
  into v_from_acc
  from public.accounts
  where id = p_from;

  if not found then
    raise exception 'Source account does not exist';
  end if;

  if v_from_acc.user_id <> p_actor then
    raise exception 'Unauthorized: source account does not belong to caller';
  end if;

  if v_from_acc.status <> 'active' then
    raise exception 'Source account is not active (current status: %)', v_from_acc.status;
  end if;

  select id, account_number, user_id, status, currency
  into v_to_acc
  from public.accounts
  where id = p_to;

  if not found then
    raise exception 'Destination account does not exist';
  end if;

  if v_to_acc.status <> 'active' then
    raise exception 'Destination account is not active (current status: %)', v_to_acc.status;
  end if;

  if v_from_acc.currency <> v_to_acc.currency then
    raise exception 'Currency mismatch: cannot transfer between different currencies';
  end if;

  -- 5. Calculate authoritative source balance inside the lock
  select coalesce(sum(case when direction = 'credit' then amount else -amount end), 0)
  into v_source_balance
  from public.ledger_entries
  where account_id = p_from;

  if v_source_balance < p_amount then
    -- Re-check idempotency key first on insufficient funds path (race condition hardening)
    select id, type, status, reference, created_at into v_existing_tx
    from public.transactions
    where idempotency_key = p_idempotency_key;

    if found then
      return jsonb_build_object(
        'id', v_existing_tx.id,
        'type', v_existing_tx.type,
        'status', v_existing_tx.status,
        'reference', v_existing_tx.reference,
        'created_at', v_existing_tx.created_at,
        'idempotent_replay', true
      );
    end if;

    raise exception 'Insufficient funds';
  end if;

  -- 5b. Daily outgoing transfer / bill payment limit guard (Phase 8 Bantay)
  perform public.assert_daily_transfer_limit(p_actor, p_amount, p_idempotency_key);

  -- 5c. Bantay lock and payment-risk guards (Phase 8 D)
  perform public.assert_not_locked(p_actor);
  perform public.assert_payment_risk(p_actor, p_to, p_amount, p_idempotency_key);

  v_clean_ref := coalesce(
    nullif(trim(p_reference), ''),
    case when v_effective_type = 'bill_payment' then 'Bill Payment' else 'Funds Transfer' end
  );

  -- 6. Insert All-or-Nothing Transaction (with race handling)
  begin
    insert into public.transactions (
      type, status, initiated_by, idempotency_key, reference
    ) values (
      v_effective_type, 'completed', p_actor, p_idempotency_key, v_clean_ref
    )
    returning id into v_tx_id;
  exception
    when unique_violation then
      select id, type, status, reference, created_at into v_existing_tx
      from public.transactions
      where idempotency_key = p_idempotency_key;

      return jsonb_build_object(
        'id', v_existing_tx.id,
        'type', v_existing_tx.type,
        'status', v_existing_tx.status,
        'reference', v_existing_tx.reference,
        'created_at', v_existing_tx.created_at,
        'idempotent_replay', true
      );
  end;

  insert into public.transfers (
    transaction_id, from_account, to_account, amount
  ) values (
    v_tx_id, p_from, p_to, p_amount
  )
  returning id into v_transfer_id;

  insert into public.ledger_entries (account_id, transaction_id, direction, amount)
  values (p_from, v_tx_id, 'debit', p_amount);

  insert into public.ledger_entries (account_id, transaction_id, direction, amount)
  values (p_to, v_tx_id, 'credit', p_amount);

  -- 7. Audit log & In-app Notifications
  perform public.write_audit(
    case when v_effective_type = 'bill_payment' then 'bill_payment_completed' else 'funds_transferred' end,
    'transfers',
    v_transfer_id::text,
    jsonb_build_object(
      'transaction_id', v_tx_id,
      'from_account', v_from_acc.account_number,
      'to_account', v_to_acc.account_number,
      'amount_centavos', p_amount,
      'reference', v_clean_ref,
      'type', v_effective_type
    )
  );

  if v_effective_type = 'bill_payment' then
    insert into public.notifications (user_id, type, message, related_transaction_id)
    values (
      v_from_acc.user_id,
      'bill_payment',
      'You paid ₱' || trim(to_char(p_amount / 100.0, 'FM999,999,999,990.00')) ||
      coalesce(' to ' || (select b.name from public.billers b where b.account_id = v_to_acc.id), '') || '.',
      v_tx_id
    );
  else
    insert into public.notifications (user_id, type, message, related_transaction_id)
    values (
      v_from_acc.user_id,
      'transfer_out',
      'You sent ₱' || trim(to_char(p_amount / 100.0, 'FM999,999,999,990.00')) ||
      ' to •• ' || right(v_to_acc.account_number, 4) || '.' ||
      coalesce(' Note: ' || nullif(trim(p_reference), ''), ''),
      v_tx_id
    );

    insert into public.notifications (user_id, type, message, related_transaction_id)
    values (
      v_to_acc.user_id,
      'transfer_in',
      'You received ₱' || trim(to_char(p_amount / 100.0, 'FM999,999,999,990.00')) ||
      ' from •• ' || right(v_from_acc.account_number, 4) || '.',
      v_tx_id
    );
  end if;

  return jsonb_build_object(
    'id', v_tx_id,
    'type', v_effective_type,
    'status', 'completed',
    'amount', p_amount,
    'from_account', v_from_acc.account_number,
    'to_account', v_to_acc.account_number,
    'reference', v_clean_ref,
    'idempotency_key', p_idempotency_key,
    'created_at', now(),
    'idempotent_replay', false
  );
end;
$function$;

-- transfer
CREATE OR REPLACE FUNCTION public.transfer(p_from_account uuid, p_to_account uuid, p_amount bigint, p_idempotency_key text, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
begin
  -- Bank-wide emergency freeze guard (Phase 8 W).
  perform public.assert_bank_not_paused();
  perform public.assert_money_step_up();
  return public._transfer_core(
    auth.uid(),
    p_from_account,
    p_to_account,
    p_amount,
    p_idempotency_key,
    p_reference,
    'transfer'
  );
end;
$function$;

-- transfer_by_account_number
CREATE OR REPLACE FUNCTION public.transfer_by_account_number(p_from_account uuid, p_to_account_number text, p_amount bigint, p_idempotency_key text, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_dest_account_id uuid;
begin
  -- Bank-wide emergency freeze guard (Phase 8 W).
  perform public.assert_bank_not_paused();
  perform public.assert_money_step_up();
  select id into v_dest_account_id
  from public.accounts
  where account_number = trim(p_to_account_number);

  if not found then
    raise exception 'Recipient account number not found: %', p_to_account_number;
  end if;

  return public.transfer(
    p_from_account,
    v_dest_account_id,
    p_amount,
    p_idempotency_key,
    p_reference
  );
end;
$function$;

-- withdraw
CREATE OR REPLACE FUNCTION public.withdraw(p_account uuid, p_amount bigint, p_idempotency_key text, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_caller_id uuid := auth.uid();
  v_existing_tx record;
  v_acc record;
  v_balance bigint;
  v_tx_id uuid;
  v_clean_ref text;
begin
  -- Bank-wide emergency freeze guard (Phase 8 W).
  perform public.assert_bank_not_paused();
  perform public.assert_money_step_up();
  -- 1. Idempotency Check
  if p_idempotency_key is not null and p_idempotency_key <> '' then
    select id, type, status, reference, created_at into v_existing_tx
    from public.transactions
    where idempotency_key = p_idempotency_key;

    if found then
      return jsonb_build_object(
        'id', v_existing_tx.id,
        'type', v_existing_tx.type,
        'status', v_existing_tx.status,
        'reference', v_existing_tx.reference,
        'created_at', v_existing_tx.created_at,
        'idempotent_replay', true
      );
    end if;
  else
    raise exception 'Idempotency key is required';
  end if;

  -- Bantay lock guard (Phase 8 D); idempotent replay returns above.
  perform public.assert_not_locked(v_caller_id);

  -- 2. Basic Validation & Authorization
  if v_caller_id is null then
    raise exception 'Authentication required';
  end if;

  -- Fix 2: Check caller profile suspension status
  if exists (
    select 1
    from public.profiles
    where id = v_caller_id
      and status <> 'active'
  ) then
    raise exception 'Your profile is suspended';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Withdrawal amount must be greater than zero';
  end if;

  if p_amount > 500000000 then
    raise exception 'Withdrawal amount exceeds maximum allowed limit of PHP 5,000,000';
  end if;

  -- 3. Lock account
  perform 1 from public.accounts where id = p_account for update;

  select id, account_number, user_id, status, currency
  into v_acc
  from public.accounts
  where id = p_account;

  if not found then
    raise exception 'Account does not exist';
  end if;

  if v_acc.user_id <> v_caller_id then
    raise exception 'Unauthorized: account does not belong to caller';
  end if;

  if v_acc.status <> 'active' then
    raise exception 'Account is not active (current status: %)', v_acc.status;
  end if;

  -- 4. Calculate current balance inside the lock
  select coalesce(sum(case when direction = 'credit' then amount else -amount end), 0)
  into v_balance
  from public.ledger_entries
  where account_id = p_account;

  if v_balance < p_amount then
    raise exception 'Insufficient funds';
  end if;

  v_clean_ref := coalesce(nullif(trim(p_reference), ''), 'ATM Withdrawal');

  -- 5. Insert Transaction
  begin
    insert into public.transactions (
      type, status, initiated_by, idempotency_key, reference
    ) values (
      'withdrawal', 'completed', v_caller_id, p_idempotency_key, v_clean_ref
    )
    returning id into v_tx_id;
  exception
    when unique_violation then
      select id, type, status, reference, created_at into v_existing_tx
      from public.transactions
      where idempotency_key = p_idempotency_key;

      return jsonb_build_object(
        'id', v_existing_tx.id,
        'type', v_existing_tx.type,
        'status', v_existing_tx.status,
        'reference', v_existing_tx.reference,
        'created_at', v_existing_tx.created_at,
        'idempotent_replay', true
      );
  end;

  insert into public.ledger_entries (account_id, transaction_id, direction, amount)
  values (p_account, v_tx_id, 'debit', p_amount);

  -- 6. Audit & Notification
  perform public.write_audit(
    'withdrawal_completed',
    'accounts',
    p_account::text,
    jsonb_build_object(
      'transaction_id', v_tx_id,
      'account_number', v_acc.account_number,
      'amount_centavos', p_amount,
      'reference', v_clean_ref
    )
  );

  insert into public.notifications (user_id, type, message, related_transaction_id)
  values (
    v_acc.user_id,
    'withdrawal',
    'You cashed out ₱' || trim(to_char(p_amount / 100.0, 'FM999,999,999,990.00')) ||
    ' from •• ' || right(v_acc.account_number, 4) || '.',
    v_tx_id
  );

  return jsonb_build_object(
    'id', v_tx_id,
    'type', 'withdrawal',
    'status', 'completed',
    'amount', p_amount,
    'account_number', v_acc.account_number,
    'reference', v_clean_ref,
    'idempotency_key', p_idempotency_key,
    'created_at', now(),
    'idempotent_replay', false
  );
end;
$function$;

-- pay_bill
CREATE OR REPLACE FUNCTION public.pay_bill(p_from_account uuid, p_biller_id uuid, p_biller_reference text, p_amount bigint, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_caller_id uuid := auth.uid();
  v_biller record;
  v_clean_ref text;
  v_ref_string text;
  v_res jsonb;
  v_tx_id uuid;
begin
  -- Bank-wide emergency freeze guard (Phase 8 W).
  perform public.assert_bank_not_paused();
  perform public.assert_money_step_up();
  if v_caller_id is null then
    raise exception 'Authentication required';
  end if;

  -- Check caller profile suspension
  if exists (
    select 1 from public.profiles where id = v_caller_id and status <> 'active'
  ) then
    raise exception 'Your profile is suspended';
  end if;

  if p_biller_id is null then
    raise exception 'Biller ID is required';
  end if;

  select * into v_biller
  from public.billers
  where id = p_biller_id;

  if not found then
    raise exception 'Biller not found';
  end if;

  if not v_biller.is_active then
    raise exception 'Biller is currently inactive';
  end if;

  v_clean_ref := trim(coalesce(p_biller_reference, ''));
  if v_clean_ref = '' then
    raise exception 'Biller reference is required';
  end if;

  if not (v_clean_ref ~ v_biller.reference_pattern) then
    raise exception 'Invalid reference format for % (expected pattern: %)', v_biller.name, v_biller.reference_pattern;
  end if;

  v_ref_string := 'Bill: ' || v_biller.name || ' · ' || v_clean_ref;

  -- Execute transfer via core money engine
  v_res := public._transfer_core(
    v_caller_id,
    p_from_account,
    v_biller.account_id,
    p_amount,
    p_idempotency_key,
    v_ref_string,
    'bill_payment'
  );

  v_tx_id := (v_res->>'id')::uuid;

  -- Insert bill_payments linkage (if not replay)
  insert into public.bill_payments (
    transaction_id, biller_id, payer_account, biller_reference
  ) values (
    v_tx_id, p_biller_id, p_from_account, v_clean_ref
  )
  on conflict (transaction_id) do nothing;

  return v_res || jsonb_build_object(
    'biller_id', p_biller_id,
    'biller_name', v_biller.name,
    'biller_reference', v_clean_ref
  );
end;
$function$;

-- pay_payment_request
CREATE OR REPLACE FUNCTION public.pay_payment_request(p_request_id uuid, p_from_account uuid, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_caller_id uuid := auth.uid();
  v_req record;
  v_from_acc record;
  v_tx_res jsonb;
  v_tx_id uuid;
begin
  -- Bank-wide emergency freeze guard (Phase 8 W).
  perform public.assert_bank_not_paused();
  perform public.assert_money_step_up();
  if v_caller_id is null then
    raise exception 'Authentication required';
  end if;

  -- 1. Lock payment request row FIRST to prevent race conditions & duplicate payment
  select * into v_req
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Payment request not found';
  end if;

  -- 2. Verify caller is the designated payer
  if v_req.payer_user_id <> v_caller_id then
    raise exception 'Unauthorized to pay this payment request';
  end if;

  -- 3. Idempotent Retry Handling:
  -- If request is already paid by the same idempotency key, return existing success result
  if v_req.status = 'paid' then
    if v_req.transaction_id is not null then
      perform 1
      from public.transactions
      where id = v_req.transaction_id and idempotency_key = p_idempotency_key;

      if found then
        return jsonb_build_object(
          'success', true,
          'request_id', p_request_id,
          'transaction_id', v_req.transaction_id,
          'status', 'paid',
          'idempotent_replay', true
        );
      end if;
    end if;

    raise exception 'Payment request is no longer pending (status: %)', v_req.status;
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Payment request is no longer pending (status: %)', v_req.status;
  end if;

  -- 4. Check expiry
  if now() >= v_req.expires_at then
    update public.payment_requests
    set status = 'expired'
    where id = p_request_id;

    raise exception 'Payment request has expired';
  end if;

  -- 5. Verify source account ownership
  select * into v_from_acc
  from public.accounts
  where id = p_from_account;

  if not found or v_from_acc.user_id <> v_caller_id then
    raise exception 'You do not own the payment source account';
  end if;

  if v_from_acc.status <> 'active' then
    raise exception 'Source payment account is not active';
  end if;

  -- 6. Execute atomic transfer via Single Money Engine (_transfer_core)
  v_tx_res := public._transfer_core(
    v_caller_id,
    p_from_account,
    v_req.requester_account,
    v_req.amount,
    p_idempotency_key,
    coalesce('Request: ' || v_req.note, 'Payment request response'),
    'transfer'
  );

  v_tx_id := (v_tx_res->>'id')::uuid;
  if v_tx_id is null then
    raise exception 'Failed to retrieve transaction id from transfer engine';
  end if;

  -- 7. Update payment request status in the SAME transaction
  update public.payment_requests
  set status = 'paid',
      transaction_id = v_tx_id,
      responded_at = now()
  where id = p_request_id;

  -- 8. Audit trail
  perform public.write_audit(
    'payment_request_paid',
    'payment_requests',
    p_request_id::text,
    jsonb_build_object(
      'transaction_id', v_tx_id,
      'amount', v_req.amount,
      'payer_account', v_from_acc.account_number
    )
  );

  -- 9. Notify requester
  insert into public.notifications (user_id, type, message, related_transaction_id)
  values (
    v_req.requester_id,
    'payment_request_paid',
    '•• ' || right(v_from_acc.account_number, 4) || ' paid your request for ₱' ||
    trim(to_char(v_req.amount / 100.0, 'FM999,999,999,990.00')) || '.',
    v_tx_id
  );

  return jsonb_build_object(
    'success', true,
    'request_id', p_request_id,
    'transaction_id', v_tx_id,
    'status', 'paid',
    'transfer_result', v_tx_res
  );
end;
$function$;

-- pay_demo_merchant
CREATE OR REPLACE FUNCTION public.pay_demo_merchant(p_merchant_id uuid, p_from_account uuid, p_amount_cents bigint, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_merchant record;
  v_card record;
  v_remaining bigint;
  v_result jsonb;
begin
  -- Bank-wide emergency freeze guard (Phase 8 W).
  perform public.assert_bank_not_paused();
  perform public.assert_money_step_up();
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 500000000 then
    raise exception 'Invalid amount';
  end if;

  select * into v_merchant
  from public.demo_merchants
  where id = p_merchant_id and is_active = true;
  if not found then
    raise exception 'Demo merchant not found';
  end if;

  select d.* into v_card
  from public.digital_debit_cards d
  join public.accounts a on a.id = d.linked_account_id
  where d.linked_account_id = p_from_account
    and a.user_id = v_uid
    and a.status = 'active'
    and a.currency = 'PHP'
    and a.type = 'savings'
    and d.user_id = v_uid
    and d.status = 'active';

  if not found then
    raise exception 'No active card is linked to this account';
  end if;
  if v_merchant.category = 'online' and not v_card.online_purchases_enabled then
    raise exception 'Online purchases are turned off for this card';
  end if;

  v_remaining := greatest(v_card.daily_limit_cents - public._phase9_cards_spend_today(v_card.linked_account_id), 0);
  if p_amount_cents > v_remaining then
    raise exception 'Card daily limit reached';
  end if;

  perform public.write_audit(
    'card_merchant_payment_started', 'digital_debit_cards', v_card.id::text,
    jsonb_build_object(
      'card_id', v_card.id, 'merchant_id', v_merchant.id,
      'amount_cents', p_amount_cents, 'idempotency_key', p_idempotency_key
    )
  );

  v_result := public.transfer(
    p_from_account,
    v_merchant.settlement_account_id,
    p_amount_cents,
    p_idempotency_key,
    'Card merchant: ' || v_merchant.name
  );
  return v_result;
end;
$function$;

-- run_due_scheduled_payments (skip + reschedule during an incident)
CREATE OR REPLACE FUNCTION public.run_due_scheduled_payments()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_today date := (now() at time zone 'Asia/Manila')::date;
  v_sched record;
  v_biller record;
  v_run_id uuid;
  v_idempotency_key text;
  v_res jsonb;
  v_tx_id uuid;
  v_processed_count int := 0;
  v_success_count int := 0;
  v_fail_count int := 0;
  v_skipped_count int := 0;
  v_new_runs_done int;
  v_next_date date;
  v_err_msg text;
begin
  -- Bank-wide incident: skip execution and reschedule due payments.
  if exists (
    select 1 from public.bank_incident_state where singleton and active
  ) then
    update public.scheduled_payments
    set next_run_date = case
          when frequency = 'weekly' then (next_run_date + interval '7 days')::date
          when frequency = 'monthly' then
            (start_date + ((runs_done + 1)::text || ' month')::interval)::date
          else (v_today + interval '1 day')::date
        end,
        updated_at = now()
    where status = 'active' and next_run_date <= v_today;

    get diagnostics v_skipped_count = row_count;

    return jsonb_build_object(
      'processed', 0,
      'succeeded', 0,
      'failed', 0,
      'skipped', v_skipped_count,
      'bank_paused', true,
      'execution_date', v_today
    );
  end if;
  for v_sched in
    select *
    from public.scheduled_payments
    where status = 'active'
      and next_run_date <= v_today
    order by next_run_date asc, created_at asc
    for update skip locked
  loop
    -- Recheck inside the loop: an incident can start after this function began.
    -- Leave next_run_date untouched so the due payment is retried after the
    -- incident ends, and never create a run/failure record for a pause.
    if exists (
      select 1 from public.bank_incident_state where singleton and active
    ) then
      v_skipped_count := v_skipped_count + 1;
      continue;
    end if;

    v_processed_count := v_processed_count + 1;

    -- 1. Insert scheduled_payment_runs row for (schedule_id, next_run_date).
    -- If duplicate already exists, unique constraint skips this run.
    begin
      insert into public.scheduled_payment_runs (
        schedule_id, run_date, status
      ) values (
        v_sched.id, v_sched.next_run_date, 'failed'
      )
      returning id into v_run_id;
    exception
      when unique_violation then
        continue; -- Run already recorded or in progress for this date
    end;

    v_idempotency_key := 'sched:' || v_sched.id::text || ':' || v_sched.next_run_date::text;

    -- 2. Execute transfer or bill pay inside isolated sub-block
    begin
      if v_sched.kind = 'transfer' then
        v_res := public._transfer_core(
          v_sched.owner_id,
          v_sched.from_account,
          v_sched.to_account,
          v_sched.amount,
          v_idempotency_key,
          coalesce(v_sched.note, 'Scheduled Transfer'),
          'transfer'
        );
      elsif v_sched.kind = 'bill' then
        select * into v_biller
        from public.billers
        where id = v_sched.biller_id;

        if not found or not v_biller.is_active then
          raise exception 'Biller is inactive or unavailable';
        end if;

        v_res := public._transfer_core(
          v_sched.owner_id,
          v_sched.from_account,
          v_biller.account_id,
          v_sched.amount,
          v_idempotency_key,
          'Bill: ' || v_biller.name || ' · ' || v_sched.biller_reference,
          'bill_payment'
        );

        insert into public.bill_payments (
          transaction_id, biller_id, payer_account, biller_reference
        ) values (
          (v_res->>'id')::uuid, v_sched.biller_id, v_sched.from_account, v_sched.biller_reference
        )
        on conflict (transaction_id) do nothing;
      end if;

      v_tx_id := (v_res->>'id')::uuid;

      -- Update run status to completed
      update public.scheduled_payment_runs
      set status = 'completed',
          transaction_id = v_tx_id,
          failure_reason = null
      where id = v_run_id;

      v_success_count := v_success_count + 1;

    exception
      when others then
        v_err_msg := sqlerrm;

        -- A pause that starts between the loop recheck and _transfer_core is
        -- not a failed payment: remove the provisional run row, count it as
        -- skipped, and leave next_run_date/runs_done exactly as they were.
        if v_err_msg = 'BANK_PAUSED' then
          delete from public.scheduled_payment_runs where id = v_run_id;
          v_processed_count := v_processed_count - 1;
          v_skipped_count := v_skipped_count + 1;
          continue;
        end if;

        -- Record failed run without throwing (does not rollback other schedules)
        update public.scheduled_payment_runs
        set status = 'failed',
            failure_reason = v_err_msg
        where id = v_run_id;

        insert into public.notifications (user_id, type, message)
        values (
          v_sched.owner_id,
          'scheduled_payment_failed',
          'Your scheduled payment of ₱' || trim(to_char(v_sched.amount / 100.0, 'FM999,999,999,990.00')) ||
          ' on ' || to_char(v_sched.next_run_date, 'Mon FMDD') || ' didn''t go through.' ||
          case when v_err_msg ilike '%insufficient funds%' then ' Your balance was too low.' else '' end
        );

        v_fail_count := v_fail_count + 1;
    end;

    -- 3. Advance schedule dates and handle completion (§C.3)
    v_new_runs_done := v_sched.runs_done + 1;

    if v_sched.frequency = 'once' then
      update public.scheduled_payments
      set runs_done = v_new_runs_done,
          status = 'completed',
          updated_at = now()
      where id = v_sched.id;
    else
      -- Advance next_run_date
      if v_sched.frequency = 'weekly' then
        v_next_date := (v_sched.next_run_date + interval '7 days')::date;
      elsif v_sched.frequency = 'monthly' then
        -- Clamps to month-end anchored to start_date without drifting
        v_next_date := (v_sched.start_date + ((v_new_runs_done)::text || ' month')::interval)::date;
      end if;

      -- Check completion rules
      if (v_sched.max_runs is not null and v_new_runs_done >= v_sched.max_runs)
         or (v_sched.end_date is not null and v_next_date > v_sched.end_date) then
        update public.scheduled_payments
        set runs_done = v_new_runs_done,
            next_run_date = v_next_date,
            status = 'completed',
            updated_at = now()
      where id = v_sched.id;
      else
        update public.scheduled_payments
        set runs_done = v_new_runs_done,
            next_run_date = v_next_date,
            updated_at = now()
        where id = v_sched.id;
      end if;
    end if;

  end loop;

  return jsonb_build_object(
    'processed', v_processed_count,
    'succeeded', v_success_count,
    'failed', v_fail_count,
    'skipped', v_skipped_count,
    'bank_paused', v_skipped_count > 0,
    'execution_date', v_today
  );
end;
$function$;
