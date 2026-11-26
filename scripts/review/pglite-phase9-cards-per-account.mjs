// Phase 9 · Stage 9K — one simulated debit card per customer account.
// Local PGlite only: no hosted DB and no .env access.

export async function runPhase9CardsPerAccountTests({ as, su, cust, ok, U }) {
  const insertAccount = async (userId, type) => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const accountNumber = `12${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`;
      const existing = await su(`select 1 from public.accounts where account_number=$1`, [accountNumber]);
      if (existing.length > 0) continue;
      const rows = await su(`insert into public.accounts (user_id, account_number, type, currency, status)
        values ($1, $2, $3, 'PHP', 'active') returning id, account_number`, [userId, accountNumber, type]);
      return rows[0];
    }
    throw new Error('Could not allocate a unique test account number');
  };

  const usableCards = async (accountId) => su(`select id, user_id, linked_account_id, masked_last4,
      expiry_month, expiry_year, status, pan_ciphertext, cvv_ciphertext
    from public.digital_debit_cards
    where linked_account_id=$1 and status in ('active','frozen') order by created_at`, [accountId]);

  const secretsFor = async (cardId) => (await su(`select
      public._phase9_cards_decrypt(pan_ciphertext) as pan,
      public._phase9_cards_decrypt(cvv_ciphertext) as cvv
    from public.digital_debit_cards where id=$1`, [cardId]))[0];

  // The harness promotes SYS after signup, so its original account was created
  // while the profile still had the default customer role. Remove that fixture
  // artifact before asserting the non-customer skip on real system-owned rows.
  await su(`delete from public.digital_debit_cards where user_id in ($1,$2)`, [U.SYS, U.ADM]);

  const helperDenied = await cust(U.A, `select public._phase9_issue_debit_card($1) as r`, ['11111111-1111-1111-1111-111111111111']);
  ok('9K ACL: customer cannot call the card-issue helper', /permission denied/.test(helperDenied.err || ''), helperDenied.err);
  const anonDenied = await as('anon', null, `select public._phase9_issue_debit_card($1) as r`, ['11111111-1111-1111-1111-111111111111']);
  ok('9K ACL: anon cannot call the card-issue helper', /permission denied/.test(anonDenied.err || ''), anonDenied.err);
  const serviceDenied = await as('service_role', null, `select public._phase9_issue_debit_card($1) as r`, ['11111111-1111-1111-1111-111111111111']);
  ok('9K ACL: service_role cannot call the card-issue helper', /permission denied/.test(serviceDenied.err || ''), serviceDenied.err);
  const backfillDenied = await cust(U.A, `select public._phase9_cards_backfill_accounts() as r`);
  ok('9K ACL: customer cannot call the backfill helper', /permission denied/.test(backfillDenied.err || ''), backfillDenied.err);

  // New customer account → automatic card, with a deterministic idempotent helper.
  const checking = await insertAccount(U.A, 'checking');
  let cards = await usableCards(checking.id);
  ok('9K trigger: a new customer checking account gets its own usable debit card',
    cards.length === 1 && cards[0].user_id === U.A && cards[0].status === 'active',
    JSON.stringify(cards));
  const checkingCard = cards[0];
  const secrets = await secretsFor(checkingCard.id);
  ok('9K card data: masked number matches the encrypted fake PAN and expiry is one year out',
    secrets?.pan === `99000000000000${secrets.pan.slice(-2)}` &&
    secrets.pan.endsWith(checkingCard.masked_last4) &&
    /^[0-9]{3}$/.test(secrets.cvv || '') &&
    checkingCard.expiry_month >= 1 && checkingCard.expiry_month <= 12 &&
    checkingCard.expiry_year >= 2026,
    JSON.stringify({ pan: secrets?.pan, cvv: secrets?.cvv, card: checkingCard }));

  const issueAgain = await su(`select public._phase9_issue_debit_card($1) as id`, [checking.id]);
  cards = await usableCards(checking.id);
  ok('9K idempotency: re-issuing for the same account returns the existing card only',
    issueAgain[0]?.id === checkingCard.id && cards.length === 1,
    JSON.stringify({ issueAgain, cards: cards.length }));

  // A second account must receive a distinct card, not reuse the first one.
  const savings = await insertAccount(U.A, 'savings');
  cards = await usableCards(savings.id);
  ok('9K trigger: a second customer account gets a distinct debit card',
    cards.length === 1 && cards[0].id !== checkingCard.id && cards[0].linked_account_id === savings.id,
    JSON.stringify(cards));
  const savingsCard = cards[0];

  // Non-customer-owned accounts are skipped by the trigger predicate.
  const sysAccount = await insertAccount(U.SYS, 'checking');
  const adminAccount = await insertAccount(U.ADM, 'checking');
  const skipped = await su(`select a.id from public.accounts a
    where a.id = any($1::uuid[]) and exists (
      select 1 from public.digital_debit_cards d where d.linked_account_id = a.id and d.status in ('active','frozen')
    )`, [[sysAccount.id, adminAccount.id]]);
  ok('9K trigger: system- and admin-owned accounts get no debit card', skipped.length === 0, JSON.stringify(skipped));

  const nonCustomerSettlement = await su(`select a.id from public.accounts a
    where (exists (select 1 from public.billers b where b.account_id = a.id)
        or exists (select 1 from public.demo_merchants m where m.settlement_account_id = a.id))
      and exists (select 1 from public.digital_debit_cards d where d.linked_account_id = a.id and d.status in ('active','frozen'))`);
  ok('9K trigger: biller and merchant settlement accounts get no debit card',
    nonCustomerSettlement.length === 0, JSON.stringify(nonCustomerSettlement));

  // Backfill covers accounts inserted with the trigger disabled and is repeatable.
  await su(`alter table public.accounts disable trigger trg_phase9_cards_issue_account`);
  const backfilled = await insertAccount(U.B, 'savings');
  await su(`alter table public.accounts enable trigger trg_phase9_cards_issue_account`);
  ok('9K backfill fixture: account inserted with the trigger disabled has no card',
    (await usableCards(backfilled.id)).length === 0);

  const firstRun = await su(`select public._phase9_cards_backfill_accounts() as n`);
  const afterFirst = await usableCards(backfilled.id);
  ok('9K backfill: one-time pass issues a card for the missing active customer account',
    Number(firstRun[0]?.n) >= 1 && afterFirst.length === 1, JSON.stringify({ firstRun, afterFirst }));
  const secondRun = await su(`select public._phase9_cards_backfill_accounts() as n`);
  ok('9K backfill: rerunning issues nothing and leaves one card per account',
    Number(secondRun[0]?.n) === 0 && (await usableCards(backfilled.id)).length === 1 &&
    (await usableCards(checking.id)).length === 1 && (await usableCards(savings.id)).length === 1,
    JSON.stringify({ secondRun, checking: (await usableCards(checking.id)).length }));

  // Customer read shape: one masked card per account with an account label.
  const r = await cust(U.A, `select public.get_my_cards() as r`);
  const debits = r.rows?.[0]?.r?.debit_cards || [];
  const byAccount = (account) => debits.filter((d) => d.linked_account_id === account.id);
  const checkingView = byAccount(checking)[0];
  const savingsView = byAccount(savings)[0];
  ok('9K read: get_my_cards returns exactly one debit card per account',
    !r.err && checkingView && savingsView && byAccount(checking).length === 1 && byAccount(savings).length === 1,
    r.err || JSON.stringify(debits.map((d) => ({ account: d.linked_account_id, label: d.label }))));
  ok('9K read: each card carries the account link label, masked number and expiry',
    checkingView?.label === `Checking •• ${checking.account_number.slice(-4)}` &&
    savingsView?.label === `Savings •• ${savings.account_number.slice(-4)}` &&
    checkingView?.linked_account_label === checkingView?.label &&
    savingsView?.account_label === savingsView?.label &&
    checkingView?.masked_last4 === checkingCard.masked_last4 &&
    checkingView?.display_number === `•••• ${checkingCard.masked_last4}` &&
    checkingView?.expiry_month === checkingCard.expiry_month &&
    checkingView?.expiry_year === checkingCard.expiry_year &&
    savingsView?.masked_last4 === savingsCard.masked_last4,
    JSON.stringify({ checkingView, savingsView }));

  const checkingSecrets = await secretsFor(checkingCard.id);
  ok('9K read: get_my_cards never exposes PAN or CVV; reveal still does',
    !JSON.stringify(debits).includes(checkingSecrets.pan) &&
    !JSON.stringify(debits).includes(checkingSecrets.cvv) &&
    !JSON.stringify(debits).includes('9900') &&
    !/cvv|pan_ciphertext/i.test(JSON.stringify(debits)),
    JSON.stringify(debits));
  const revealed = await cust(U.A, `select public.reveal_card_secrets($1) as r`, [checkingCard.id]);
  ok('9K reveal: step-up reveal remains the only customer route to full fake PAN/CVV',
    !revealed.err && revealed.rows?.[0]?.r?.pan === checkingSecrets.pan &&
    revealed.rows?.[0]?.r?.cvv === checkingSecrets.cvv,
    revealed.err || JSON.stringify(revealed.rows));

  const metadata = await su(`select p.proname, p.prosecdef, coalesce(array_to_string(p.proconfig, ','), '') as cfg
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in (
      '_phase9_issue_debit_card','_phase9_cards_issue_on_account_insert','_phase9_cards_backfill_accounts'
    ) order by p.proname`);
  ok('9K security metadata: issue/trigger/backfill functions are SECURITY DEFINER with locked search_path',
    metadata.length === 3 && metadata.every((f) => f.prosecdef === true && /search_path=public, extensions/.test(f.cfg)),
    JSON.stringify(metadata));
  const trigger = await su(`select tgname from pg_trigger where tgrelid='public.accounts'::regclass and tgname='trg_phase9_cards_issue_account'`);
  ok('9K trigger: AFTER INSERT trigger is installed on public.accounts', trigger.length === 1, JSON.stringify(trigger));
}
