-- Phase 8 · Fix — chat quota counts only AI answers
--
-- The 8N gates consumed a per-user day, a rolling minute and a global slot for
-- every request. This migration makes those counters represent delivered AI
-- answers only. Curated, guide, refusal and fallback answers never consume.
-- A model slot is still reserved atomically before every provider attempt so
-- parallel calls cannot exceed the caps; a failed, refused or curated outcome
-- is refunded in the same atomic way. No applied migration is edited.

-- Caps stay configurable in the singleton config. These are the approved demo
-- values; the captain/owner can change them without touching application code.
alter table public.bantay_chat_config
  alter column per_user_daily_cap set default 200,
  alter column per_minute_cap set default 10,
  alter column daily_global_cap set default 2000;

update public.bantay_chat_config
   set per_user_daily_cap = 200,
       per_minute_cap = 10,
       daily_global_cap = 2000
 where id = true;

-- The quality fix added curated/card answer sources; let them be stored.
alter table public.bantay_chat_messages
  drop constraint if exists bantay_chat_messages_source_check;
alter table public.bantay_chat_messages
  add constraint bantay_chat_messages_source_check
  check (source is null or source in ('ai', 'article', 'fallback', 'refusal', 'curated', 'card'));

-- 7a (replacement). Kill-switch check only: it never increments a counter.
-- Curated, guide and refusal answers remain available at the cap; only the
-- provider path below asks for a slot.
create or replace function public.bantay_chat_check_quota(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_per_user_daily_cap int;
  v_minute_count int := 0;
  v_day_count int := 0;
begin
  select enabled, per_user_daily_cap
    into v_enabled, v_per_user_daily_cap
    from public.bantay_chat_config
    where id = true;

  if not found or v_enabled is not true then
    return jsonb_build_object('allowed', false, 'reason', 'chat_disabled', 'quota_remaining', 0);
  end if;

  -- Housekeeping only: drop rows far older than any provider timeout. The
  -- rolling-minute query below filters on its own one-minute window.
  delete from public.bantay_chat_requests
    where created_at < now() - interval '1 hour';

  select count(*)::int
    into v_minute_count
    from public.bantay_chat_requests
    where user_id = p_user_id and created_at > now() - interval '1 minute';

  -- A scalar subquery keeps coalesce() from being nulled by SELECT INTO when
  -- the caller has no usage row for today.
  select coalesce((
    select message_count
      from public.bantay_chat_usage
     where user_id = p_user_id
       and day = (now() at time zone 'Asia/Manila')::date
  ), 0)::int into v_day_count;

  return jsonb_build_object(
    'allowed', true,
    'reason', null,
    'quota_remaining', greatest(v_per_user_daily_cap - v_day_count, 0),
    'minute_count', v_minute_count,
    'day_count', v_day_count
  );
end;
$$;
revoke all on function public.bantay_chat_check_quota(uuid) from public, anon, authenticated;
grant execute on function public.bantay_chat_check_quota(uuid) to service_role;

-- 7b (replacement). One atomic check-and-reserve for all three caps. The
-- config row is locked so parallel calls cannot all read "under the cap".
-- `reservation_id` identifies the inserted minute row and is used by the
-- refund RPC, making a repeated refund a no-op.
create or replace function public.bantay_chat_reserve_model_call(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_per_user_daily_cap int;
  v_per_minute_cap int;
  v_daily_global_cap int;
  v_today date := (now() at time zone 'Asia/Manila')::date;
  v_minute_count int;
  v_day_count int;
  v_global_count int;
  v_reservation_id uuid;
begin
  perform 1 from public.bantay_chat_config where id = true for update;

  select enabled, per_user_daily_cap, per_minute_cap, daily_global_cap
    into v_enabled, v_per_user_daily_cap, v_per_minute_cap, v_daily_global_cap
    from public.bantay_chat_config
    where id = true;

  if not found or v_enabled is not true then
    return jsonb_build_object(
      'allowed', false, 'reason', 'chat_disabled', 'quota_remaining', 0,
      'model_calls', 0, 'limit_reached', true, 'reservation_id', null
    );
  end if;

  select count(*)::int
    into v_minute_count
    from public.bantay_chat_requests
    where user_id = p_user_id and created_at > now() - interval '1 minute';

  if v_minute_count >= v_per_minute_cap then
    return jsonb_build_object(
      'allowed', false, 'reason', 'rate_limited',
      'quota_remaining', greatest(v_per_user_daily_cap - coalesce((
        select message_count from public.bantay_chat_usage
        where user_id = p_user_id and day = v_today
      ), 0), 0),
      'model_calls', coalesce((select model_calls from public.bantay_chat_global_usage where day = v_today), 0),
      'limit_reached', true, 'reservation_id', null
    );
  end if;

  select coalesce((
    select message_count
      from public.bantay_chat_usage
     where user_id = p_user_id and day = v_today
  ), 0)::int into v_day_count;

  if v_day_count >= v_per_user_daily_cap then
    return jsonb_build_object(
      'allowed', false, 'reason', 'daily_limit', 'quota_remaining', 0,
      'model_calls', coalesce((select model_calls from public.bantay_chat_global_usage where day = v_today), 0),
      'limit_reached', true, 'reservation_id', null
    );
  end if;

  select coalesce((
    select model_calls
      from public.bantay_chat_global_usage
     where day = v_today
  ), 0)::int into v_global_count;

  if v_global_count >= v_daily_global_cap then
    return jsonb_build_object(
      'allowed', false, 'reason', 'global_limit',
      'quota_remaining', greatest(v_per_user_daily_cap - v_day_count, 0),
      'model_calls', v_global_count, 'limit_reached', true, 'reservation_id', null
    );
  end if;

  insert into public.bantay_chat_requests (user_id)
    values (p_user_id)
    returning id into v_reservation_id;

  insert into public.bantay_chat_usage (user_id, day, message_count, updated_at)
    values (p_user_id, v_today, 1, now())
    on conflict (user_id, day)
    do update set message_count = public.bantay_chat_usage.message_count + 1,
                  updated_at = now();

  insert into public.bantay_chat_global_usage (day, model_calls)
    values (v_today, 1)
    on conflict (day)
    do update set model_calls = public.bantay_chat_global_usage.model_calls + 1;

  return jsonb_build_object(
    'allowed', true,
    'reason', null,
    'quota_remaining', greatest(v_per_user_daily_cap - (v_day_count + 1), 0),
    'model_calls', v_global_count + 1,
    'limit_reached', false,
    'reservation_id', v_reservation_id::text
  );
end;
$$;
revoke all on function public.bantay_chat_reserve_model_call(uuid) from public, anon, authenticated;
grant execute on function public.bantay_chat_reserve_model_call(uuid) to service_role;

-- 7d (new). Undo one slot atomically when the model did not deliver an AI
-- answer. The row id makes the refund idempotent and caller-scoped. Day comes
-- from the reservation, not from refund time, so a Manila midnight is safe.
create or replace function public.bantay_chat_refund_model_call(
  p_user_id uuid,
  p_reservation_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
  v_per_user_daily_cap int;
  v_created_at timestamptz;
  v_reservation_day date;
  v_day_count int;
  v_global_count int;
begin
  -- Serialize with reservations without making the kill switch block a refund.
  perform 1 from public.bantay_chat_config where id = true for update;

  select created_at
    into v_created_at
    from public.bantay_chat_requests
    where id = p_reservation_id and user_id = p_user_id;

  if not found then
    select enabled, per_user_daily_cap
      into v_enabled, v_per_user_daily_cap
      from public.bantay_chat_config where id = true;
    if not found then v_per_user_daily_cap := 0; end if;
    return jsonb_build_object('refunded', false, 'quota_remaining', v_per_user_daily_cap);
  end if;

  delete from public.bantay_chat_requests
    where id = p_reservation_id and user_id = p_user_id;

  v_reservation_day := (v_created_at at time zone 'Asia/Manila')::date;

  update public.bantay_chat_usage
     set message_count = greatest(message_count - 1, 0), updated_at = now()
   where user_id = p_user_id and day = v_reservation_day;

  update public.bantay_chat_global_usage
     set model_calls = greatest(model_calls - 1, 0)
   where day = v_reservation_day;

  select enabled, per_user_daily_cap
    into v_enabled, v_per_user_daily_cap
    from public.bantay_chat_config where id = true;
  if not found then v_per_user_daily_cap := 0; end if;

  select coalesce((
    select message_count
      from public.bantay_chat_usage
     where user_id = p_user_id and day = v_reservation_day
  ), 0)::int into v_day_count;

  select coalesce((
    select model_calls
      from public.bantay_chat_global_usage
     where day = v_reservation_day
  ), 0)::int into v_global_count;

  return jsonb_build_object(
    'refunded', true,
    'quota_remaining', greatest(v_per_user_daily_cap - v_day_count, 0),
    'model_calls', v_global_count
  );
end;
$$;
revoke all on function public.bantay_chat_refund_model_call(uuid, uuid) from public, anon, authenticated;
grant execute on function public.bantay_chat_refund_model_call(uuid, uuid) to service_role;
