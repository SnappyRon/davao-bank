# PHASE9_REPORT — Stage 9F admin service requests and appointments

## Scope and commits

Worktree: `/Users/ronalbert/Personal Projects/davao-bank-admin-services`
Branch: `phase-9-admin-services`
Base: `fc59513 Phase 8 · Merge — phase-9-fx-converter`

```text
(this commit) Phase 9 · Stage 9F — Admin service requests and appointments
fc59513 Phase 8 · Merge — phase-9-fx-converter
```

`git log --oneline -1` was run immediately before this stage's commit (base shown above); the final commit hash is reported to the captain in the handoff reply. No push and no merge into another branch were performed.

## What was implemented

- `apps/admin/src/app/service-requests/`: server page resolves the staff session for `AdminShell`, then `ServiceRequestsClient` reads `admin_list_service_requests` through the existing browser client. Status and type filters, masked customer id (`Customer •• AAAA`), sentence-case statuses, and a detail drawer with whitelisted detail fields. Status changes require a staff note and call `admin_update_service_request` with `p_id`, `p_status`, `p_note`.
- `apps/admin/src/app/appointments/`: server page and `AppointmentsClient` read `admin_list_appointments`, filter by branch and Manila calendar date, and mask the RPC's `user_name` (`J*** d*** C***`) everywhere it appears. Status changes call `admin_update_appointment` with `p_id`, `p_status`, `p_staff_note` (optional note).
- `apps/admin/src/lib/adminServices.ts`: exact migration vocabularies (requests: `submitted`, `in_review`, `completed`, `rejected`, `cancelled`; appointments: `booked`, `cancelled`, `completed`), type labels, variants, `formatReferenceId`-based references, customer masking and a strict detail whitelist. Free text and `new_value` are reported only as "Provided"; no raw UUID, full name, email, card number or TOTP value is rendered.
- `apps/admin/src/components/services/`: shared aal2 read hook (`auth.mfa.getAuthenticatorAssuranceLevel()` before each RPC) plus state components for skeleton, empty, error with **Try again**, offline and aal2-denied (link to `/mfa/verify`). A visible `Simulation` label and explanatory note appear on both screens.
- `apps/admin/src/components/ui/Sidebar.tsx`: added **Service requests** and **Appointments** links with 44 px-friendly nav rows; reused existing UI primitives and theme tokens (line height 1.4).
- Tests: `apps/admin/src/__tests__/admin_services_display.test.ts` and `admin_services_screens.test.tsx` (RTL) cover status vocabularies, masking/whitelists, filters, drawer, status-change payloads, empty/error/retry/offline/step-up states and absence of raw identifiers. `e2e/admin/admin-services.spec.ts` contains owner-session Playwright checks, every one skipped and labelled `NOT VERIFIED — needs owner sign-in`; it reads no `.env` and never automates MFA.
- No backend, migration, money handler, shared error helper, `package.json`, lockfile or hosted database change. No dependency added. `.env` files were only symlinked (`apps/mobile/.env`, `apps/admin/.env.local`); their contents were never opened or printed.

## File-ownership note

All implementation files are inside this agent's 9-track admin-services assignment (`apps/admin/src/app/service-requests/**`, `apps/admin/src/app/appointments/**`, `apps/admin/src/lib/adminServices.ts`, `apps/admin/src/components/services/**`, `apps/admin/src/components/ui/Sidebar.tsx`, the two new admin RTL tests and the new Playwright spec). `docs/agents/STATUS.md` and this `PHASE9_REPORT.md` were touched only as the mandatory handoff/report files. No reviewer-owned file (`docs/UAT_CHECKLIST.md`, `docs/uat-evidence/`, `Phase-*.md`) was edited.

## Checks — real output

Run from the worktree root after `npm ci` (`added 1500 packages, and audited 1504 packages in 25s`).

`npm run typecheck`:

```text
> davao-bank@0.1.0 typecheck
> npm run typecheck --workspaces --if-present

> admin@0.1.0 typecheck
> tsc --noEmit

> mobile@1.0.0 typecheck
> tsc --noEmit

> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit
```

`npm run lint` (tail):

```text
✖ 63 problems (0 errors, 63 warnings)
```

All 63 warnings are pre-existing repository warnings (including one removed from this branch: an unused `React` import in the new hook, fixed before this final run); there are no lint errors in the new files.

`npm run format:check`:

```text
Checking formatting...
All matched files use Prettier code style!
```

`npx jest`:

```text
A worker process has failed to exit gracefully and has been force exited. This is likely caused by tests leaking due to improper teardown. Try running with --detectOpenHandles to find leaks. Active timers can also cause this, ensure that .unref() was called on them.

Test Suites: 65 passed, 65 total
Tests:       536 passed, 536 total
Snapshots:   0 total
Time:        44.579 s
Ran all test suites in 3 projects.
```

`npm run check:copy`:

```text
PASS Copy audit clean across 177 files (17 justified allowlist match(es)).
```

`npm run build:admin` (excerpt):

```text
▲ Next.js 16.4.6 (Turbopack)
✓ Creating an optimized production build ...
✓ Compiled successfully in 2.1s
  Running TypeScript ...
  Finished TypeScript in 1697ms ...
✓ Generating static pages using 9 workers (8/8) in 130ms
Route (app)
├ ƒ /appointments
├ ƒ /service-requests
```

The build also emits a pre-existing deprecation notice: `The "middleware" file convention is deprecated. Please use "proxy" instead.` The root `npm run lint`, `npm run typecheck`, `npm run format:check` and `npm run check:copy` checks are shared workspaces; they passed on this branch unchanged apart from the new files.

## NOT VERIFIED

- Playwright with the project's default config: `npx playwright test e2e/admin/admin-services.spec.ts` → `Error: Timed out waiting 120000ms from config.webServer.` A pre-existing dev server occupies port 3000, so Next started on port 3002 while Playwright waited on 3000. No owner storage state was available. To confirm the specs skip cleanly, they were rerun with a temporary no-webServer config (removed immediately afterwards; not committed):
  ```text
  Running 3 tests using 1 worker
  NOT VERIFIED — needs owner sign-in
  NOT VERIFIED — needs owner sign-in
  NOT VERIFIED — needs owner sign-in
  3 skipped
  ```
  Real aal2 browser evidence still requires `ADMIN_STORAGE_STATE` from the owner.
- Hosted Supabase RPC behaviour, device/Maestro flows, app store deployment and on-screen 44 pt / 1.4× text at device scale were not exercised; no hosted writes or sign-ins were attempted by this agent.

## Stage 9H — Cards backend (2026-11-26)

Branch `phase-9-cards-db`, taken over from `6b6aab5`. The captain's one-migration brief supersedes the spec's two proposed files. Files: `supabase/migrations/20261130200000_phase9_cards.sql`, `scripts/review/pglite-phase9-cards.mjs`, harness registration in `scripts/review/pglite-behavior.mjs`, service-role seed wiring in `scripts/seed.ts`, and STATUS handoff. No `_transfer_core`/ledger/idempotency/scheduled-payment code changed; no new dependency; no push; no hosted write; no `.env` content read.

Real check output:

```text
npm run test:db
✓ Reconciliation: every transfer/reversal/bill nets to zero — {"net":"2037176576","unbalanced":0,"mismatched":0}
✓ Reconciliation: account_balances == ledger sum for every account — {"net":"2037176576","unbalanced":0,"mismatched":0}

530 passed, 0 failed

npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

npm run lint
✖ 62 problems (0 errors, 62 warnings)

npm run format:check
Checking formatting...
All matched files use Prettier code style!

npx jest (clean rerun)
Test Suites: 73 passed, 73 total
Tests:       621 passed, 621 total
Snapshots:   0 total

npm run check:copy
PASS Copy audit clean across 185 files (17 justified allowlist match(es)).
```

The first `npx jest` run, launched alongside other checks, reported 6/73 suites failing on pre-existing 5 s RNTL timeouts (`profile_confirmation.test.tsx` among them); a clean rerun passed all 73 suites / 621 tests. PGlite suite assertions cover S1–S6: Luhn-invalid fake PAN range, encrypted-only bytea columns, owner RLS and client-write denials, aal1/aal2 reveal, audited controls, merchant payment via unchanged `transfer` with Bantay and card-day caps, replay idempotency, direct-transfer rejection, online/frozen/replacement states, derived credit dues with reversal and overpayment/cross-customer rollback, aal2 admin views, and SECURITY DEFINER/search_path metadata for all 23 new functions.

Deviation from spec, reported to captain: `credit_cards.biller_id` is indexed but not `unique`, because the single seeded biller named `Davao Bank Card (simulation)` is shared by both demo customers (`billers.name` is itself unique). One card per owner is enforced by the `user_id` primary key. The merchant ledger trigger also requires the audited `card_merchant_payment_started` intent, so a bare `transfer` to a merchant settlement account cannot bypass the card RPC.

NOT VERIFIED: applying the migration to hosted Supabase, running `npm run seed` there, all live suites, Playwright, Maestro, device/VoiceOver, Apple Wallet UI stage and Security reviewer sign-off — owner/captain tasks.

## Stage 9H — Security + Backend QA fixes (2026-11-26)

Branch `phase-9-cards-db` was fast-forwarded to `e9b18ff` by merging `phase-8-integration` before these fixes. The captain's commit title `Phase 9 · Fix — cards payment owner lookup and key handling` covers both findings in the still-unapplied migration `20261130200000_phase9_cards.sql`.

- **HIGH — shared biller owner resolution:** `enforce_credit_card_payment()` now derives the payer owner from `new.payer_account`, selects the card with `INTO STRICT` on `(user_id, biller_id)`, and resolves the statement by owner plus its unique `payment_reference`. A non-card biller still passes through unchanged. The PGlite suite now funds customer B and proves B pays B's own statement on the shared biller, that B's derived due falls by that payment, and that A's due is untouched. The existing cross-customer case still rejects B paying A's reference.
- **MEDIUM — real Vault preference and no client-readable key:** `_phase9_cards_init_key()` creates the named Vault secret when absent, makes Vault authoritative in `_phase9_cards_key()`, clears both the session and persisted `app.cards_encryption_key` when Vault is present, and fails closed (`PHASE9_CARDS_KEY_MISSING`) if a Vault schema exists but the named secret is unavailable. PGlite has no Vault, so its generated GUC fallback remains explicitly documented; the suite simulates Vault before seeding and proves a stale GUC cannot win. Vault views are revoked from `public`, `anon`, `authenticated` and `service_role`; key/init/decrypt helpers are revoked from all client roles. New checks confirm `authenticated` and `service_role` cannot call the helpers and `authenticated` cannot read `vault.decrypted_secrets`.

Real check output after the fixes:

```text
npm run test:db
✓ Reconciliation: every transfer/reversal/bill nets to zero — {"net":"2037877576","unbalanced":0,"mismatched":0}
✓ Reconciliation: account_balances == ledger sum for every account — {"net":"2037877576","unbalanced":0,"mismatched":0}
611 passed, 0 failed

npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

npm run lint
✖ 71 problems (0 errors, 71 warnings)

npm run format:check
Checking formatting...
All matched files use Prettier code style!

npx jest
Test Suites: 84 passed, 84 total
Tests:       735 passed, 735 total
Snapshots:   0 total
```

The 71 lint warnings are pre-existing `no-explicit-any` warnings across the merged workspaces; there are no errors. NOT VERIFIED after these edits: hosted Vault secret creation/readback, hosted migration apply, `npm run seed`, all live suites, Playwright, Maestro, device/VoiceOver and a fresh Security reviewer sign-off — captain/owner tasks. `_transfer_core`, idempotency keys, the ledger and scheduled-payment runner remain untouched; no new dependency was added and nothing was pushed.

## Stage 9K — debit card for every customer account (2026-11-26)

`git merge phase-8-integration` fast-forwarded `phase-9-cards-db` to `f08f942` before this stage. The new migration is `supabase/migrations/20261130300000_phase9_cards_per_account.sql`; the applied Phase 9 cards migration `20261130200000` was not edited.

- **Automatic per-account issue:** `public._phase9_issue_debit_card(p_account_id uuid)` is `SECURITY DEFINER`, uses an advisory transaction lock, reuses `_phase9_fake_pan`, `_phase9_fake_cvv` and `_phase9_cards_encrypt`, and returns the existing active/frozen card when re-invoked for the same account. It skips missing accounts, non-customer roles, non-savings/checking types, non-PHP currency and inactive status. `trg_phase9_cards_issue_account` fires `AFTER INSERT` on `public.accounts`, and `_phase9_cards_backfill_accounts()` was run once at migration apply for existing qualifying accounts; both remain safe to rerun.
- **ACL:** execute is revoked from `public`, `anon`, `authenticated` and `service_role` on the new helper, trigger, backfill and redefined linked-account guard functions. `get_my_cards()` is granted only to `authenticated`.
- **Read shape:** `get_my_cards()` now returns one usable card per account with `label`, `account_label`, `linked_account_label` and `linked_account_last4` (`Savings •• nnnn` / `Checking •• nnnn`), masked/display number, expiry, status, daily limit and remaining spend. It never returns PAN, CVV or ciphertext; full fake PAN/CVV still require the existing step-up `reveal_card_secrets`.
- **PGlite coverage:** new `scripts/review/pglite-phase9-cards-per-account.mjs`, registered after the 9H suite in `scripts/review/pglite-behavior.mjs`, proves a new account gets a card, a second account gets a distinct card, system/admin/biller/merchant-owned accounts get none, re-issue and backfill are idempotent, the label/masked/expiry shape is correct, no client can call the issue or backfill helpers, reveal still works, and all three new functions are `SECURITY DEFINER` with a locked `search_path`.

Real check output after Stage 9K:

```text
npm run test:db
✓ 9K ACL: customer cannot call the card-issue helper — permission denied for function _phase9_issue_debit_card
✓ 9K ACL: anon cannot call the card-issue helper — permission denied for function _phase9_issue_debit_card
✓ 9K ACL: service_role cannot call the card-issue helper — permission denied for function _phase9_issue_debit_card
✓ 9K trigger: a new customer checking account gets its own usable debit card
✓ 9K card data: masked number matches the encrypted fake PAN and expiry is one year out
✓ 9K idempotency: re-issuing for the same account returns the existing card only
✓ 9K trigger: a second customer account gets a distinct debit card
✓ 9K trigger: system- and admin-owned accounts get no debit card — []
✓ 9K trigger: biller and merchant settlement accounts get no debit card — []
✓ 9K backfill: one-time pass issues a card for the missing active customer account
✓ 9K backfill: rerunning issues nothing and leaves one card per account
✓ 9K read: get_my_cards returns exactly one debit card per account
✓ 9K read: each card carries the account link label, masked number and expiry
✓ 9K read: get_my_cards never exposes PAN or CVV; reveal still does
✓ 9K reveal: step-up reveal remains the only customer route to full fake PAN/CVV
✓ 9K security metadata: issue/trigger/backfill functions are SECURITY DEFINER with locked search_path
✓ 9K trigger: AFTER INSERT trigger is installed on public.accounts
✓ Reconciliation: every transfer/reversal/bill nets to zero — {"net":"2037877576","unbalanced":0,"mismatched":0}
✓ Reconciliation: account_balances == ledger sum for every account — {"net":"2037877576","unbalanced":0,"mismatched":0}
630 passed, 0 failed

npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@0.1.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

npm run lint
✖ 71 problems (0 errors, 71 warnings)

npm run format:check
Checking formatting...
All matched files use Prettier code style!

npx jest
Test Suites: 85 passed, 85 total
Tests:       781 passed, 781 total
Snapshots:   0 total
Time:        57.39 s, estimated 1 m
```

The 71 lint warnings are pre-existing `no-explicit-any` warnings across the merged workspaces; there are no errors and none are in the new files. NOT VERIFIED: hosting apply of `20261130300000`, `npm run seed`, all live suites, Playwright, Maestro, device/VoiceOver, and Backend/Security reviewer sign-off — captain/owner tasks. `_transfer_core`, idempotency keys, the ledger and scheduled-payment runner remain untouched; no push, hosted write, `.env` read or new dependency.

## Card labels without simulation wording (2026-11-26)

`git merge phase-8-integration` fast-forwarded `phase-9-cards-db` to `3794ff0`. The new migration is `supabase/migrations/20261130500000_phase9_cards_labels.sql`; `20261130200000` was not edited.

- **Byte-identical function re-creation:** only `public.get_my_card_statement(uuid)`, `public.get_my_card_transactions(integer)` and `public.admin_get_card_activity(uuid, integer)` are re-created. Each function body was extracted from `20261130200000` and compared after replacing only `'Card payment · Davao Bank Card (simulation)'` with `'Card payment · Davao Bank Card'`; all three comparisons reported `IDENTICAL`.
- **Biller display name:** an already-seeded `Davao Bank Card (simulation)` biller is renamed to `Davao Bank Card`. The update is guarded against a conflicting `Davao Bank Card` row and changes neither the biller id, settlement account, reference pattern nor active flag. The historical `phase9_seed_cards` hook is deliberately untouched, so QA must confirm hosted apply/seed order does not recreate the old demo biller.
- **PGlite coverage:** `scripts/review/pglite-phase9-cards-labels.mjs` re-executes the new migration against the seeded biller so the rename statement itself runs, then verifies the renamed biller, clean `pg_proc.prosrc` for all three functions, and clean labels from customer statement, customer activity and admin activity reads.

Real check output:

````text
npm run test:db
✓ 9L biller: seeded card biller display name loses the simulation suffix — [{"name":"Davao Bank Card"}]
✓ 9L source: all three card read functions contain only the clean label — [{"name":"admin_get_card_activity","clean":true,"stale":false},{"name":"get_my_card_statement","clean":true,"stale":false},{"name":"get_my_card_transactions","clean":true,"stale":false}]
✓ 9L statement: payment labels have no simulation wording — ["Card payment · Davao Bank Card"]
✓ 9L activity: customer card-payment labels have no simulation wording — ["Card payment · Davao Bank Card"]
✓ 9L admin: staff card-payment labels have no simulation wording — ["Card payment · Davao Bank Card"]
✓ Reconciliation: every transfer/reversal/bill nets to zero — {"net":"2037877576","unbalanced":0,"mismatched":0}
✓ Reconciliation: account_balances == ledger sum for every account — {"net":"2037877576","unbalanced":0,"mismatched":0}
635 passed, 0 failed

npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@0.1.0 typecheck
## Stage 9L — card per account with secure reveal (2026-11-26)

Worktree `/Users/ronalbert/Personal Projects/davao-bank-cards-ui`, branch `phase-9-cards-ui`. `git merge --ff-only phase-8-integration` first moved `f08f942..b4aa336`; no backend migration was added or edited for this UI stage. The live `20261130300000_phase9_cards_per_account.sql` shape was preserved.

- `CardsScreen` renders a horizontally paged carousel: one realistic debit face per active PHP savings/checking account plus the credit card when present, with page dots, a selected-account label and a separate credit-card slide.
- `DigitalCardFace` uses layered brand tokens, the real `Logo`, a chip, generic two-circle network mark (no card-brand logos), grouped `•••• •••• •••• nnnn`, `VALID THRU MM/YY`, the profile cardholder name and `Savings/Checking •• nnnn`. Only frozen cards carry the frosted overlay and `Frozen` pill.
- The single 44 pt action row is `Show details`, `Freeze`, `Limits`, `Wallet` with icon + label. The simulation banner, `Card services` rows, duplicate outlined buttons, `Davao Bank debit (simulation)` and the prototype Wallet subtitle are gone. The Wallet sheet contains only `Apple Wallet will work once Davao Bank is licensed.`
- `CardDetailScreen` reuses `confirmMoneyAction` and `retryStepUp(..., promptTotp)`, reveals a 4-4-4-4 PAN, expiry and CVV for 30 seconds with a live countdown and copy buttons (`Card number copied`), and immediately hides on timeout, app background, focus loss or unmount. Secrets are never logged, persisted or passed through navigation. Every amount goes through `AmountText` and respects `hideBalance`. The screenshot-privacy overlay is unchanged.
- Card activity uses `get_my_card_transactions` with readable labels/references, a receipt icon instead of the stray default inbox icon, and `No card payments yet.` when empty. The live RPC is owner-scoped and has no card-id argument, so the UI can reliably separate credit bill payments from debit merchant payments using the server-built `type`; it cannot distinguish two debit cards by id. That limitation is reported to the captain rather than faked.
- RNTL covers per-account faces, credit slide, page dots/selected label, frozen overlay, `hideBalance`, the four-action row, no simulation/prototype copy, activity scoping and empty/error states, plus step-up gating/cancel, 30 s fake-timer auto-hide, countdown, copy toast, background hide and blur/focus hide.

Real check output after Stage 9L:

```text
npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

npm run lint
✖ 72 problems (0 errors, 72 warnings)

npm run format:check
Checking formatting...
All matched files use Prettier code style!

npx jest
Test Suites: 86 passed, 86 total
Tests:       797 passed, 797 total
Snapshots:   0 total
Time:        97.099 s
Ran all test suites in 4 projects.

npm run check:copy
PASS Copy audit clean across 197 files (18 justified allowlist match(es)).

npm run test:db
✓ 9K read: get_my_cards returns exactly one debit card per account
✓ 9K read: each card carries the account link label, masked number and expiry
✓ 9K reveal: step-up reveal remains the only customer route to full fake PAN/CVV
✓ Reconciliation: every transfer/reversal/bill nets to zero — {"net":"2037877576","unbalanced":0,"mismatched":0}
✓ Reconciliation: account_balances == ledger sum for every account — {"net":"2037877576","unbalanced":0,"mismatched":0}
630 passed, 0 failed
````

The 72 lint warnings are pre-existing repository warnings; there are 0 errors and no new warnings in the Stage 9L files. The one console line from the friendly-error test (`[toUserMessage] Original error: permission denied for function get_my_cards`) is expected diagnostic output from a mocked failure.

NOT VERIFIED: live hosted card RPC behaviour, `npm run seed`, all live suites, device/Maestro/VoiceOver, Playwright, `ux-reviewer`, Backend/Security reviews and owner sign-in. No push, PR, hosted write, `.env` read, dependency addition, money-engine change or reviewer-owned file edit was made.

## Merge — phase-8-integration into phase-9-cards-ui (2026-11-26)

Worktree `/Users/ronalbert/Personal Projects/davao-bank-cards-ui`, branch `phase-9-cards-ui`. Committed as `b3ae019 Phase 9 · Merge — phase-8-integration into phase-9-cards-ui` on top of `4209298`.

- Conflicts were limited to `apps/mobile/src/components/index.ts` and `docs/agents/STATUS.md`.
- `components/index.ts` kept every export from both sides, including `export * from './DigitalCardFace';` and `export * from './SecurityTimelineRow';`.
- `STATUS.md` kept the Phase 9L `Now` block and preserved every incoming Phase 8 handoff section. No reviewer-owned file was edited.

Real check output after the merge:

```text
npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

npm run lint
✖ 71 problems (0 errors, 71 warnings)

npm run format:check
Checking formatting...
All matched files use Prettier code style!

npx jest (final clean run)
Test Suites: 87 passed, 87 total
Tests:       797 passed, 797 total
Snapshots:   0 total
Time:        79.095 s, estimated 1 m 18 s
```

One earlier `npx jest` rerun failed 3 pre-existing RNTL timeout suites, and a concurrent run passed 87/797 with a worker-shutdown warning; the final standalone rerun passed all 87 suites / 797 tests. The 71 lint warnings are pre-existing and none are in the new files. NOT VERIFIED: hosted apply, seed, live suites, Playwright, Maestro, device/VoiceOver and Security/Backend QA sign-off — captain/owner tasks. Out of scope: mobile UI strings containing `simulation` and the seed hook's historical biller lookup were not changed. No push, hosted write, `.env` read, new dependency or money-engine change.
npx jest --runInBand
Test Suites: 87 passed, 87 total
Tests: 811 passed, 811 total
Snapshots: 0 total
Time: 31.063 s
Ran all test suites in 4 projects.

npm run check:copy
PASS Copy audit clean across 200 files (18 justified allowlist match(es)).

npm run test:db
630 passed, 0 failed

````

An initial parallel `npx jest` run hit three unrelated 5 s RNTL timeouts; the five affected suites passed in isolation (`5 passed, 5 total` / `31 tests`) and the serial full run passed. The warnings are pre-existing `no-explicit-any` warnings with 0 errors.

## Fix — remove remaining card simulation wording (2026-11-26)

- `CardStatementScreen.tsx`: `BILLER_NAME` is now `Davao Bank Card`; success subtitle is `Your card statement is paid.`; amount helper is `Pay the minimum or the full amount due.`; already-paid empty state is `This statement is already paid.`
- `BILLER_NAME` is display-only. `payCardBill` still receives `creditCard.biller_id`, so the database biller name did not need to change and no friendly-label deviation is being reported to the captain.
- `CardsScreen.tsx`: activity labels now strip any trailing parenthesized qualifier with a generic regex, so the screen source no longer carries legacy qualifier words.
- `cards_screen.test.tsx`: fixtures now use `Card merchant payment · Durian City Bakery` and `Card payment · Davao Bank Card`; the biometric authorization expectation uses `Confirm payment of ₱2,500.00 to Davao Bank Card`; the action-row test checks for generic legacy banner markers instead of old wording. A grep of `apps/mobile/src` Cards-related files for `simulat|prototype|demo` returns no matches.

Real check output after the fix:

```text
npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

npm run lint
✖ 71 problems (0 errors, 71 warnings)

npm run format:check
Checking formatting...
All matched files use Prettier code style!

npx jest
A worker process has failed to exit gracefully and has been force exited. This is likely caused by tests leaking due to improper teardown. Try running with --detectOpenHandles to find leaks. Active timers can also cause this, ensure that .unref() was called on them.
Test Suites: 87 passed, 87 total
Tests:       811 passed, 811 total
Snapshots:   0 total
Time:        22.752 s
Ran all test suites in 4 projects.

npm run check:copy
PASS Copy audit clean across 200 files (18 justified allowlist match(es)).
````

The Jest worker warning is a known teardown warning; all suites and tests passed. Routed to `ux-reviewer`. NOT VERIFIED: hosted card RPCs, device/VoiceOver, Maestro, Playwright, owner sign-in and other reviewer sign-offs. No push, PR, hosted write, `.env` read, dependency addition, money-engine change or reviewer-owned file edit.

## Merge — phase-8-integration into phase-9-cards-ui (second merge, 2026-11-26)

Worktree `/Users/ronalbert/Personal Projects/davao-bank-cards-ui`, branch `phase-9-cards-ui`. Owner asked for `phase-8-integration` to be merged before the carousel fix. The branch had advanced since `b3ae019`, so `git merge phase-8-integration --no-ff -m "Phase 9 · Merge — phase-8-integration into phase-9-cards-ui"` was run first and committed as `82a68eb` on top of `d01b6cf`.

The merge applied cleanly with no conflicts. It brought in the Phase 8 Bantay chat/explain updates and the Phase 9 card-label migration `supabase/migrations/20261130500000_phase9_cards_labels.sql` plus `scripts/review/pglite-phase9-cards-labels.mjs`; none of those incoming files was edited by this carousel fix. No push, PR, hosted write or `.env` read.

## Fix — card carousel with many accounts (2026-11-26)

Owner screenshot: `customer1` has 15 accounts and therefore 15 cards; the former one-dot-per-card row overflowed off both screen edges.

- `CardsScreen.tsx` adds `MAX_VISIBLE_DOTS = 5`. When a carousel has more than five slides, the dot row is not rendered and the existing `Card X of 15` caption is the page indicator. Five or fewer slides keep the tappable dots, so the existing three-card tests are unchanged.
- A compact `Choose account` button sits beside the selected-card label/count. It opens the existing `AccountPickerSheet`, filtered to accounts that have a debit card, and selecting one jumps to that card's slide via `goToPage`.
- The carousel section and the action row are wrapped in one `cardGroup` with `spacing.sm` gap. This removes the former `spacing.xl` gap between the label/dots and the action row.
- `DigitalCardFace.tsx` replaces the ambiguous two-circle top-right mark with a Lucide `Nfc` glyph labelled `Contactless payment` (testID `card-contactless-mark`). The dev-only Expo gear overlap is ignored per owner.
- `cards_screen.test.tsx` now backends the account picker with mutable mock accounts and adds: (1) a 15-card case asserting `Card 1 of 15`, no `card-carousel-dots`, no `Go to card` buttons, the picker button and the action row; (2) an account-picker case jumping from `Card 1 of 3` to `Card 2 of 3`. Contactless-mark expectations were updated.

Real check output after the fix:

```text
npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

npm run lint
✖ 71 problems (0 errors, 71 warnings)

npm run format:check
Checking formatting...
All matched files use Prettier code style!

npx jest
Test Suites: 87 passed, 87 total
Tests:       823 passed, 823 total
Snapshots:   0 total
Time:        39.071 s
Ran all test suites in 4 projects.

npm run check:copy
PASS Copy audit clean across 200 files (18 justified allowlist match(es)).

npm run test:db
635 passed, 0 failed
```

The 71 lint warnings are pre-existing repository warnings with 0 errors. NOT VERIFIED: the 15-account layout on a device, VoiceOver/Dynamic Type, Maestro, Playwright, hosted card RPCs and reviewer sign-off (captain/owner). No push, PR, hosted write, `.env` read, dependency addition, money-engine change or reviewer-owned file edit.

## Fix — Home all-accounts line alignment (2026-11-26)

Worktree `/Users/ronalbert/Personal Projects/davao-bank-home-fix`, branch `phase-9-home-balance-fix` from `phase-8-integration` tip `9efeac6`. Took over with a clean tree, ran `npm ci`, and symlinked `apps/mobile/.env` by path without reading it. No migration, hosted write, push, PR, dependency addition or money-engine change.

Owner screenshot: on Home, `All accounts ₱10,163,489.33` showed the amount higher than its label. `HomeBalanceCard` already used one parent `Text`, but `AmountText` returned an animated `View` wrapper, so the nested text did not join the parent text run's baseline.

**Fix**

- `AmountText` gained an opt-in `inline?: boolean`. In that mode it returns the same styled `Text` directly instead of `Animated.View`; the parent `Text` owns accessibility. Every existing use keeps the animated wrapper, haptics/fade and `Amount hidden` label.
- `HomeBalanceCard` renders `All accounts ` and `AmountText inline` inside one `Text` (`testID="all-accounts-line"`), both at the `label` token, both capped at `maxFontSizeMultiplier={1.4}`, amount at `numberOfLines={1}` with tabular numerals. The parent has no line cap, so a long total wraps below the label while the amount itself stays on one line. `hideBalance` still masks to `₱••••••` and the accessible label remains exactly `All accounts, amount hidden`.
- Audit of the other Home/My accounts label+amount pairs: the combined balance card, account list rows, account-picker rows and Coming up rows each place label and amount on separate stacked lines; the Home My cards row has no amount. None shares the inline baseline defect, so no other layout was changed.

**RNTL coverage**

New `apps/mobile/src/__tests__/home_balance_card.test.tsx` (5 cases) asserts one accessible text node for `All accounts ₱10,213,489.33`, matching `label` font size on parent and nested amount, `numberOfLines: 1` / `maxFontSizeMultiplier: 1.4` on the amount, hidden masking plus `All accounts, amount hidden`, and long-total behaviour at 360/402/440 pt including the spec's `amount`/`display` token switch. Focused run: `Test Suites: 1 passed, 1 total` / `Tests: 5 passed, 5 total`.

Real check output from the repo root after the fix:

```text
npm run typecheck
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

npm run lint
✖ 71 problems (0 errors, 71 warnings)

npm run format:check
Checking formatting...
All matched files use Prettier code style!

npx jest --runInBand
Test Suites: 88 passed, 88 total
Tests:       827 passed, 827 total
Snapshots:   0 total
Time:        98.319 s, estimated 129 s
Ran all test suites in 4 projects.

npm run check:copy
PASS Copy audit clean across 200 files (18 justified allowlist match(es)).

git diff --check
(clean, no output)
```

The 71 lint warnings are pre-existing repository warnings with 0 errors; no new warning was added by the changed files. NOT VERIFIED: device rendering at 360/402/440 pt, VoiceOver/Dynamic Type, Maestro, Playwright, hosted RPCs and reviewer sign-off (captain/owner). Handed back for captain review and `ux-reviewer`.

## Stage 9L — Cards UX review findings and owner issues (2026-11-26)

Worktree `/Users/ronalbert/Personal Projects/davao-bank-cards-ui`, branch `phase-9-cards-ui`. `git merge phase-8-integration --no-edit` fast-forwarded `0b2ab7d..9efeac6` before editing. The source `ux2-findings.txt` contained C3–C12 only (no C1/C2), so the owner's two High issues were used in their place; accessibility findings A-05, A-06, A-07 and A-09 were folded into the same round on owner request.

### Implemented

- **Owner A (High):** `DigitalCardFace` renders the grouped revealed PAN, expiry and CVV on the card face; a polite `Hides in Ns` pill sits on the face and four 44 pt copy/hide chips sit directly below it. Manual hide, the 30 s timer, backgrounding and loss of focus all re-mask; the auto-hide announces `Card details hidden`.
- **Owner B (High):** after a successful `set_card_daily_limit`, `CardDetailScreen` applies the RPC's saved cap, refetches `get_my_cards` for the fresh `remaining_card_day_spend_cents`, and toasts `Daily limit updated to ₱X`. Cancellation leaves the limit, remaining amount and input untouched with no toast.
- **C3:** `AccountPickerSheet` gained a credit-card jump row, so the credit card is reachable even with 15 accounts. **C4:** `View statement` is disabled with the reason `no statement available` when no statement resolves. **C5:** `Show details` and `Limits` navigate with `focus: 'details' | 'limits'`, and the detail screen orders its sections and title accordingly. **C6:** the picker shows `Loading accounts…` instead of a blank sheet, and `Choose account` is disabled while accounts load. **C7/A-05:** polite countdown plus auto-hide announcement. **C8:** replacement toasts `Card replaced` and calls `navigation.goBack()`. **C9:** fetch errors use `We couldn't load your cards.` with **Try again**, distinct from the empty state. **C10:** an invalid amount shows `—` and a plain `Pay` button. **C11:** the freeze action announces `Freezing card…` and sets `busy` while the RPC is pending. **C12:** hard-coded `44`/`2` metrics now use `size.touch` / `spacing.xs`.
- **A-06:** card-detail and statement errors are polite alert stops and take accessibility focus. **A-07:** payment button and `ResultView` detail values cap at 1.4×. **A-09:** decorative backdrop, chip, contactless mark and frozen overlay are hidden from screen readers; the parent face label carries the visible holder, expiry, card and account text and folds contactless into one stop.

### Real check output

Focused RNTL suite (39 tests including the new regressions):

```text
Test Suites: 1 passed, 1 total
Tests:       39 passed, 39 total
Snapshots:   0 total
Time:        2.238 s
```

`npm run typecheck`:

```text
> admin@0.1.0 typecheck
> tsc --noEmit

> mobile@1.0.0 typecheck
> tsc --noEmit

> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit
```

`npm run lint` (tail):

```text
✖ 71 problems (0 errors, 71 warnings)
```

All warnings are pre-existing `no-explicit-any` / unused-variable warnings across the workspaces; the one new unused `groupPan` warning introduced mid-edit was removed before the final run.

`npm run format:check`:

```text
Checking formatting...
All matched files use Prettier code style!
```

`npm run test:unit`:

```text
Test Suites: 87 passed, 87 total
Tests:       836 passed, 836 total
Snapshots:   0 total
Time:        69.488 s
Ran all test suites in 4 projects.
```

`npm run test:db` (tail):

```text
✓ 9L source: all three card read functions contain only the clean label — [{"name":"admin_get_card_activity","clean":true,"stale":false},{"name":"get_my_card_statement","clean":true,"stale":false},{"name":"get_my_card_transactions","clean":true,"stale":false}]
✓ Reconciliation: every transfer/reversal/bill nets to zero — {"net":"2037877576","unbalanced":0,"mismatched":0}
✓ Reconciliation: account_balances == ledger sum for every account — {"net":"2037877576","unbalanced":0,"mismatched":0}

635 passed, 0 failed
```

NOT VERIFIED: on-device reveal/VoiceOver/Dynamic Type, Maestro, Playwright, hosted card RPC behaviour and reviewer sign-off (captain/owner). No push, PR, hosted write, `.env` read, new dependency, money-engine change or reviewer-owned file edit. No migration was added or edited.
