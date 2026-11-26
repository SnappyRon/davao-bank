import fs from 'node:fs';

// Phase 9 · Card labels without simulation wording.
// The migration is re-executed against the seeded PGlite biller so the rename
// statement itself is exercised, not just the new hardcoded function labels.

const LABEL = 'Card payment · Davao Bank Card';
const NAMES = [
  'get_my_card_statement',
  'get_my_card_transactions',
  'admin_get_card_activity',
];

export async function runPhase9CardsLabelTests({ db, su, cust, as, ok, U }) {
  const migrationPath = new URL(
    '../../supabase/migrations/20261130500000_phase9_cards_labels.sql',
    import.meta.url,
  );
  await db.exec(fs.readFileSync(migrationPath, 'utf8'));

  const billerNames = await su(
    `select name from public.billers where name like 'Davao Bank Card%' order by name`,
  );
  ok(
    '9L biller: seeded card biller display name loses the simulation suffix',
    billerNames.length === 1 &&
      billerNames[0].name === 'Davao Bank Card' &&
      !billerNames[0].name.includes('(simulation)'),
    JSON.stringify(billerNames),
  );

  const defs = await su(
    `select p.proname, p.prosrc
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = any($1::text[])
      order by p.proname`,
    [NAMES],
  );
  ok(
    '9L source: all three card read functions contain only the clean label',
    defs.length === 3 &&
      defs.every(
        (d) =>
          d.prosrc.includes(LABEL) &&
          !d.prosrc.includes('(simulation)') &&
          !d.prosrc.includes('Davao Bank Card (simulation)'),
      ),
    JSON.stringify(
      defs.map((d) => ({
        name: d.proname,
        clean: d.prosrc.includes(LABEL),
        stale: d.prosrc.includes('(simulation)'),
      })),
    ),
  );

  const statement = (
    await su(
      `select id from public.credit_card_statements where user_id=$1 order by period_start limit 1`,
      [U.A],
    )
  )[0];
  const stmtView = await cust(
    U.A,
    `select public.get_my_card_statement($1) as r`,
    [statement.id],
  );
  const payments = stmtView.rows?.[0]?.r?.payments || [];
  ok(
    '9L statement: payment labels have no simulation wording',
    !stmtView.err &&
      payments.length > 0 &&
      payments.every(
        (p) => p.label === LABEL && !p.label.includes('(simulation)'),
      ),
    stmtView.err || JSON.stringify(payments.map((p) => p.label)),
  );

  const activity = await cust(U.A, `select public.get_my_card_transactions(50) as r`);
  const cardPayments = (activity.rows?.[0]?.r || []).filter(
    (item) => item.type === 'card_payment',
  );
  ok(
    '9L activity: customer card-payment labels have no simulation wording',
    !activity.err &&
      cardPayments.length > 0 &&
      cardPayments.every(
        (item) => !item.label.includes('(simulation)') && item.label === LABEL,
      ),
    activity.err || JSON.stringify(cardPayments.map((item) => item.label)),
  );

  const adminActivity = await as(
    'authenticated',
    U.ADM,
    `select public.admin_get_card_activity($1) as r`,
    [U.A],
  );
  const adminCardPayments = (adminActivity.rows?.[0]?.r || []).filter(
    (item) => item.type === 'card_payment',
  );
  ok(
    '9L admin: staff card-payment labels have no simulation wording',
    !adminActivity.err &&
      adminCardPayments.length > 0 &&
      adminCardPayments.every(
        (item) => !item.label.includes('(simulation)') && item.label === LABEL,
      ),
    adminActivity.err ||
      JSON.stringify(adminCardPayments.map((item) => item.label)),
  );
}
