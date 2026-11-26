// Local-only PGlite checks for Phase 8 Stage 8W bank-wide emergency freeze.
// No hosted writes, no .env access, no money-engine logic changes under test.

export async function runPhase8BankIncidentTests({ as, su, cust, ok, U, A, B }) {
  const aal1Claims = (uid) => ({
    sub: uid,
    aal: 'aal1',
    amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
  });
  const today = (await su(`select (now() at time zone 'Asia/Manila')::date d`))[0].d;
  const pausedBody =
    "We've paused all transfers while we check a security issue. Your balance is safe and visible. Davao Bank will never ask you to move your money.";
  const resolvedBody = 'Transfers are back on. You can send money again.';
  const internalReason = 'CORE-INCIDENT-8W-INTERNAL-ONLY';

  const count = async (sql, params = []) => Number((await su(sql, params))[0].n);
  const notificationCount = (uid, type) =>
    count(
      `select count(*)::int n from public.notifications where user_id=$1 and type=$2`,
      [uid, type]
    );
  const eventCount = (uid, kind) =>
    count(
      `select count(*)::int n from public.security_events where user_id=$1 and kind=$2`,
      [uid, kind]
    );
  const auditCount = (action) =>
    count(`select count(*)::int n from public.audit_logs where action=$1`, [action]);

  // ---- baseline state and read-only access ---------------------------------
  let r = await cust(U.A, `select * from public.get_bank_status() r`);
  ok(
    '8W inactive bank status is readable by a signed-in customer',
    !r.err &&
      r.rows?.[0]?.r?.active === false &&
      r.rows?.[0]?.r?.started_at === null &&
      r.rows?.[0]?.r?.reason_public === null,
    r.err || JSON.stringify(r.rows?.[0]?.r)
  );
  r = await as('anon', null, `select * from public.get_bank_status()`);
  ok(
    '8W anon cannot read bank status',
    /permission denied/i.test(r.err || ''),
    r.err || ''
  );
  r = await cust(
    U.A,
    `select active, started_at, reason_public from public.bank_incident_state`
  );
  ok(
    '8W customer can read only the three public state columns',
    !r.err && r.rows.length === 1,
    r.err || ''
  );
  r = await cust(U.A, `select reason_internal from public.bank_incident_state`);
  ok('8W customer cannot read the internal reason column', !!r.err, r.err || '');
  r = await cust(U.A, `update public.bank_incident_state set active=true`);
  ok('8W customer cannot write incident state directly', !!r.err, r.err || '');
  r = await cust(U.A, `insert into public.bank_incident_state(active) values(true)`);
  ok('8W customer cannot insert another incident row', !!r.err, r.err || '');

  // ---- staff gates ---------------------------------------------------------
  r = await as(
    'authenticated',
    U.A,
    `select public.admin_start_incident('Public', 'Internal')`
  );
  ok(
    '8W customer cannot start an incident',
    /Admin privilege/.test(r.err || ''),
    r.err || ''
  );
  r = await as(
    'authenticated',
    U.ADM,
    `select public.admin_start_incident('Public', 'Internal')`,
    [],
    aal1Claims(U.ADM)
  );
  ok('8W aal1 staff cannot start an incident', r.err === 'STEP_UP_REQUIRED', r.err || '');
  r = await as(
    'authenticated',
    U.ADM,
    `select public.admin_start_incident('', 'Internal')`
  );
  ok(
    '8W incident start rejects an empty public reason',
    /Public reason is required/.test(r.err || ''),
    r.err || ''
  );

  // Fixtures needed while the bank is paused.
  const billerId = (
    await su(
      `select id from public.billers where is_active=true order by created_at limit 1`
    )
  )[0]?.id;
  ok('8W biller fixture exists', !!billerId, String(billerId));
  const merchantId = (
    await su(
      `select id from public.demo_merchants where is_active=true order by created_at limit 1`
    )
  )[0]?.id;
  const cardAccount = (
    await su(
      `select linked_account_id from public.digital_debit_cards where user_id=$1 and status='active' order by created_at limit 1`,
      [U.A]
    )
  )[0]?.linked_account_id;
  ok(
    '8W active card fixture exists for A',
    !!merchantId && !!cardAccount,
    JSON.stringify({ merchantId, cardAccount })
  );
  r = await cust(U.A, `select create_payment_request($1,$2,100,'8w pause') r`, [
    A.id,
    B.account_number,
  ]);
  const requestId = r.rows?.[0]?.r?.id;
  ok(
    '8W payment request fixture created',
    !r.err && !!requestId,
    r.err || JSON.stringify(r.rows?.[0]?.r)
  );
  r = await cust(
    U.A,
    `select create_scheduled_payment($1,'transfer',$2,null,null,1000,'weekly',$3,null,null,'8w-skip') r`,
    [A.id, B.id, today]
  );
  const scheduleId = r.rows?.[0]?.r?.id;
  const scheduleBefore = scheduleId
    ? (
        await su(
          `select next_run_date::text d, runs_done, status from public.scheduled_payments where id=$1`,
          [scheduleId]
        )
      )[0]
    : null;
  ok(
    '8W weekly schedule fixture created before the pause',
    !r.err && !!scheduleId && scheduleBefore?.status === 'active',
    r.err || JSON.stringify(scheduleBefore)
  );

  const activeCustomerIds = (
    await su(`select id from public.profiles where role='customer' and status='active'`)
  ).map((row) => row.id);
  const activeCustomers = activeCustomerIds.length;
  ok(
    '8W active-customer fixture includes A and B',
    activeCustomers >= 2 &&
      activeCustomerIds.includes(U.A) &&
      activeCustomerIds.includes(U.B),
    String(activeCustomers)
  );
  const beforePaused = await notificationCount(U.A, 'bank_incident');
  const beforePausedB = await notificationCount(U.B, 'bank_incident');
  const beforePausedEvents = await eventCount(U.A, 'bank_incident');
  const beforeStartAudit = await auditCount('bank_incident_started');

  // ---- start ---------------------------------------------------------------
  r = await as(
    'authenticated',
    U.ADM,
    `select public.admin_start_incident('Scheduled security check', $1) r`,
    [internalReason]
  );
  const startResult = r.rows?.[0]?.r;
  ok(
    '8W aal2 staff starts the incident and broadcasts to active customers',
    !r.err &&
      startResult?.active === true &&
      Number(startResult?.notified_customers) === activeCustomers,
    r.err || JSON.stringify(startResult)
  );
  r = await cust(U.A, `select * from public.get_bank_status() r`);
  ok(
    '8W active status exposes only active, started_at and public reason',
    !r.err &&
      r.rows?.[0]?.r?.active === true &&
      typeof r.rows?.[0]?.r?.started_at === 'string' &&
      r.rows?.[0]?.r?.reason_public === 'Scheduled security check' &&
      Object.keys(r.rows?.[0]?.r || {})
        .sort()
        .join(',') === 'active,reason_public,started_at',
    r.err || JSON.stringify(r.rows?.[0]?.r)
  );
  ok(
    '8W one pause notification per active customer with exact body',
    (await notificationCount(U.A, 'bank_incident')) - beforePaused === 1 &&
      (await notificationCount(U.B, 'bank_incident')) - beforePausedB === 1 &&
      (
        await su(
          `select count(*)::int n from public.notifications where type='bank_incident' and message=$1`,
          [pausedBody]
        )
      )[0].n === activeCustomers,
    String(await notificationCount(U.A, 'bank_incident'))
  );
  ok(
    '8W pause notification does not leak the internal reason',
    (
      await su(
        `select count(*)::int n from public.notifications where type='bank_incident' and message ilike '%CORE-INCIDENT%'`
      )
    )[0].n === 0
  );
  ok(
    '8W one pause security_event per active customer with title and body',
    (await eventCount(U.A, 'bank_incident')) - beforePausedEvents === 1 &&
      (await eventCount(U.B, 'bank_incident')) === 1 &&
      (
        await su(
          `select count(*)::int n from public.security_events where kind='bank_incident' and facts->>'title'='Transfers are paused' and facts->>'body'=$1`,
          [pausedBody]
        )
      )[0].n === activeCustomers
  );
  ok(
    '8W incident start writes one audit row with both reasons',
    (await auditCount('bank_incident_started')) - beforeStartAudit === 1 &&
      (
        await su(
          `select count(*)::int n from public.audit_logs where action='bank_incident_started' and metadata->>'reason_internal'=$1`,
          [internalReason]
        )
      )[0].n === 1
  );
  r = await as(
    'authenticated',
    U.ADM,
    `select public.admin_start_incident('Again', 'Internal')`
  );
  ok('8W duplicate start is rejected', /already active/.test(r.err || ''), r.err || '');

  // ---- every outgoing-money entry point refuses ----------------------------
  const guarded = [
    [
      'transfer',
      () =>
        cust(U.A, `select public.transfer($1,$2,100,'8w-transfer','x')`, [A.id, B.id]),
    ],
    [
      'transfer_by_account_number',
      () =>
        cust(U.A, `select public.transfer_by_account_number($1,$2,100,'8w-number','x')`, [
          A.id,
          B.account_number,
        ]),
    ],
    [
      'withdraw',
      () => cust(U.A, `select public.withdraw($1,100,'8w-withdraw','x')`, [A.id]),
    ],
    [
      'pay_bill',
      () =>
        cust(U.A, `select public.pay_bill($1,$2,'1234567890',100,'8w-bill')`, [
          A.id,
          billerId,
        ]),
    ],
    [
      'pay_payment_request',
      () =>
        cust(U.B, `select public.pay_payment_request($1,$2,'8w-request')`, [
          requestId,
          B.id,
        ]),
    ],
    [
      'pay_demo_merchant',
      () =>
        cust(U.A, `select public.pay_demo_merchant($1,$2,100,'8w-card')`, [
          merchantId,
          cardAccount,
        ]),
    ],
  ];
  for (const [name, call] of guarded) {
    const attempt = await call();
    ok(
      `8W ${name} refuses with BANK_PAUSED`,
      attempt.err === 'BANK_PAUSED',
      attempt.err || JSON.stringify(attempt.rows)
    );
  }
  r = await cust(
    U.A,
    `select public._transfer_core($1,$2,$3,100,'8w-core','x','transfer')`,
    [U.A, A.id, B.id]
  );
  ok(
    '8W customer still cannot call _transfer_core directly',
    /permission denied/i.test(r.err || ''),
    r.err || ''
  );

  // Deposits and incoming credits remain available.
  const beforeDeposit = Number(
    (
      await su(
        `select coalesce(sum(case when direction='credit' then amount else -amount end),0) b from public.ledger_entries where account_id=$1`,
        [A.id]
      )
    )[0].b
  );
  r = await cust(U.A, `select public.deposit($1,100,'8w-deposit','incoming credit')`, [
    A.id,
  ]);
  const afterDeposit = Number(
    (
      await su(
        `select coalesce(sum(case when direction='credit' then amount else -amount end),0) b from public.ledger_entries where account_id=$1`,
        [A.id]
      )
    )[0].b
  );
  ok(
    '8W deposit/incoming credit is allowed while paused',
    !r.err && afterDeposit - beforeDeposit === 100,
    r.err || ''
  );

  // Scheduled payments are skipped, not failed, and their next date advances.
  const runsBefore = await count(
    `select count(*)::int n from public.scheduled_payment_runs where schedule_id=$1`,
    [scheduleId]
  );
  r = await su(`select public.run_due_scheduled_payments() r`);
  const runnerResult = r[0]?.r;
  const scheduleAfter = (
    await su(
      `select next_run_date::text d, runs_done, status from public.scheduled_payments where id=$1`,
      [scheduleId]
    )
  )[0];
  const runsAfter = await count(
    `select count(*)::int n from public.scheduled_payment_runs where schedule_id=$1`,
    [scheduleId]
  );
  ok(
    '8W scheduled runner skips and reschedules instead of failing',
    !r.err &&
      runnerResult?.bank_paused === true &&
      Number(runnerResult?.skipped) >= 1 &&
      runnerResult?.failed === 0 &&
      scheduleAfter?.status === 'active' &&
      scheduleAfter?.runs_done === 0 &&
      runsAfter === runsBefore &&
      scheduleAfter?.d !== scheduleBefore?.d,
    JSON.stringify({ runnerResult, scheduleBefore, scheduleAfter, runsBefore, runsAfter })
  );

  // ---- end -----------------------------------------------------------------
  const beforeResolved = await notificationCount(U.A, 'bank_incident_resolved');
  const beforeResolvedEvents = await eventCount(U.A, 'bank_incident_resolved');
  const beforeEndAudit = await auditCount('bank_incident_ended');
  r = await as('authenticated', U.A, `select public.admin_end_incident('Done')`);
  ok(
    '8W customer cannot end an incident',
    /Admin privilege/.test(r.err || ''),
    r.err || ''
  );
  r = await as(
    'authenticated',
    U.ADM,
    `select public.admin_end_incident('Done')`,
    [],
    aal1Claims(U.ADM)
  );
  ok('8W aal1 staff cannot end an incident', r.err === 'STEP_UP_REQUIRED', r.err || '');
  r = await as(
    'authenticated',
    U.ADM,
    `select public.admin_end_incident(' resolved ') r`
  );
  const endResult = r.rows?.[0]?.r;
  ok(
    '8W aal2 staff ends the incident and broadcasts once per active customer',
    !r.err &&
      endResult?.active === false &&
      Number(endResult?.notified_customers) === activeCustomers,
    r.err || JSON.stringify(endResult)
  );
  r = await cust(U.A, `select * from public.get_bank_status() r`);
  ok(
    '8W ended status clears started_at and public reason',
    !r.err &&
      r.rows?.[0]?.r?.active === false &&
      r.rows?.[0]?.r?.started_at === null &&
      r.rows?.[0]?.r?.reason_public === null,
    r.err || JSON.stringify(r.rows?.[0]?.r)
  );
  ok(
    '8W one resolution notification per active customer',
    (await notificationCount(U.A, 'bank_incident_resolved')) - beforeResolved === 1 &&
      (
        await su(
          `select count(*)::int n from public.notifications where type='bank_incident_resolved' and message=$1`,
          [resolvedBody]
        )
      )[0].n === activeCustomers
  );
  ok(
    '8W one resolution security_event per active customer',
    (await eventCount(U.A, 'bank_incident_resolved')) - beforeResolvedEvents === 1 &&
      (
        await su(
          `select count(*)::int n from public.security_events where kind='bank_incident_resolved' and facts->>'title'='Transfers are back on'`,
          []
        )
      )[0].n >= activeCustomers
  );
  ok(
    '8W incident end writes one audit row with the closing note',
    (await auditCount('bank_incident_ended')) - beforeEndAudit === 1 &&
      (
        await su(
          `select count(*)::int n from public.audit_logs where action='bank_incident_ended' and metadata->>'note'='resolved'`
        )
      )[0].n === 1
  );
  r = await as('authenticated', U.ADM, `select public.admin_end_incident('Again')`);
  ok(
    '8W duplicate end is rejected',
    /No active bank incident/.test(r.err || ''),
    r.err || ''
  );

  // Money works again after the incident.
  r = await cust(U.A, `select public.transfer($1,$2,100,'8w-after','x')`, [A.id, B.id]);
  ok('8W outgoing transfer works after the incident ends', !r.err, r.err || '');

  // ---- Mid-run toggle ------------------------------------------------------
  // A trigger starts the incident on the first run-row insert, i.e. after the
  // runner's initial check but before _transfer_core executes. The first
  // schedule must be rescued from the generic failure path; the second must be
  // skipped by the per-iteration recheck. Neither may keep a failed row, send a
  // failure notification, increment runs_done or change next_run_date.
  const midRunIds = [];
  for (const note of ['8w-midrun-1', '8w-midrun-2']) {
    const made = await cust(
      U.A,
      `select create_scheduled_payment($1,'transfer',$2,null,null,100,'weekly',$3,null,null,$4) r`,
      [A.id, B.id, today, note]
    );
    const id = made.rows?.[0]?.r?.id;
    ok(
      `8W mid-run schedule ${note} fixture created`,
      !made.err && !!id,
      made.err || JSON.stringify(made.rows?.[0]?.r)
    );
    midRunIds.push(id);
  }
  const [midFirstId, midSecondId] = midRunIds;
  ok('8W mid-run fixtures are distinct schedules', !!midFirstId && !!midSecondId && midFirstId !== midSecondId);

  const scheduleState = async (id) =>
    (
      await su(
        `select next_run_date::text d, runs_done, status from public.scheduled_payments where id=$1`,
        [id]
      )
    )[0];
  const runCount = (id) =>
    count(`select count(*)::int n from public.scheduled_payment_runs where schedule_id=$1`, [id]);
  const pausedFailRows = () =>
    count(`select count(*)::int n from public.scheduled_payment_runs where failure_reason='BANK_PAUSED'`);

  const midBefore = await Promise.all(midRunIds.map(scheduleState));
  const midRunsBefore = await Promise.all(midRunIds.map(runCount));
  const failedBefore = await notificationCount(U.A, 'scheduled_payment_failed');
  const pauseBefore = await notificationCount(U.A, 'bank_incident');
  const pausedRowsBefore = await pausedFailRows();

  await su(`
    create or replace function public._8w_midrun_toggle()
    returns trigger
    language plpgsql
    security definer
    set search_path = ''
    as $midrun$
    begin
      if new.schedule_id::text = current_setting('test.midrun_schedule_id', true) then
        perform public.admin_start_incident('Mid-run security check', 'MIDRUN-INTERNAL-8W');
      end if;
      return new;
    end;
    $midrun$
  `);
  await su(`drop trigger if exists trg_8w_midrun_toggle on public.scheduled_payment_runs`);
  await su(`
    create trigger trg_8w_midrun_toggle
    after insert on public.scheduled_payment_runs
    for each row execute function public._8w_midrun_toggle()
  `);
  await su(`select set_config('test.midrun_schedule_id', $1, false)`, [midFirstId]);

  r = await as('service_role', U.ADM, `select public.run_due_scheduled_payments() r`);
  const midResult = r.rows?.[0]?.r;
  ok(
    '8W mid-run runner completes with pause skips and no failures',
    !r.err &&
      midResult?.bank_paused === true &&
      Number(midResult?.skipped) >= 2 &&
      Number(midResult?.failed) === 0,
    r.err || JSON.stringify(midResult)
  );

  r = await cust(U.A, `select * from public.get_bank_status() r`);
  ok(
    '8W mid-run toggle activated the incident',
    !r.err && r.rows?.[0]?.r?.active === true,
    r.err || JSON.stringify(r.rows?.[0]?.r)
  );
  ok(
    '8W mid-run toggle broadcast the pause notification once',
    (await notificationCount(U.A, 'bank_incident')) - pauseBefore === 1
  );

  for (let i = 0; i < midRunIds.length; i += 1) {
    const after = await scheduleState(midRunIds[i]);
    const runsNow = await runCount(midRunIds[i]);
    ok(
      `8W mid-run schedule ${i + 1} keeps no failed run row`,
      runsNow === midRunsBefore[i],
      JSON.stringify({ before: midRunsBefore[i], after: runsNow })
    );
    ok(
      `8W mid-run schedule ${i + 1} keeps runs_done and next_run_date unchanged`,
      after?.status === 'active' &&
        after?.runs_done === midBefore[i]?.runs_done &&
        after?.d === midBefore[i]?.d,
      JSON.stringify({ before: midBefore[i], after })
    );
  }
  ok(
    '8W mid-run pause sends no scheduled_payment_failed notification',
    (await notificationCount(U.A, 'scheduled_payment_failed')) === failedBefore
  );
  ok('8W mid-run pause writes no BANK_PAUSED failed run row', (await pausedFailRows()) === pausedRowsBefore);

  await su(`drop trigger if exists trg_8w_midrun_toggle on public.scheduled_payment_runs`);
  await su(`drop function if exists public._8w_midrun_toggle()`);
  await su(`select set_config('test.midrun_schedule_id', '', false)`);
  r = await as('authenticated', U.ADM, `select public.admin_end_incident('Mid-run test done') r`);
  ok(
    '8W mid-run incident ended for later checks',
    !r.err && r.rows?.[0]?.r?.active === false,
    r.err || JSON.stringify(r.rows?.[0]?.r)
  );
}
