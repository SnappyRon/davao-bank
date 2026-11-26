# OWNERSHIP — Integration coordinator snapshot (2026-11-26, Phase 9.5 crypto start)

> Read-only coordinator snapshot from `git worktree list`, per-worktree `status --short` / `log -1`, `git rev-list --left-right --count <base>...HEAD` and `git merge-tree --write-tree`. This step edits **only this file**; no worktree was reset, staged or cleaned. The earlier `c8caacf`-based snapshot is preserved in commit `164f094`; the integration base has since moved to `phase-8-integration` `0115265`.

## 1. Active work (snapshot 2026-11-26, Phase 9.5 start)

Base for all ahead/behind counts below: `phase-8-integration` **0115265** (`Phase 9 · Merge — phase-9-cards-ui (carousel fix)`). Active prompt: `Phase-9.5-Crypto-Demo-Prompt.md` (owner approved 2026-11-26).

| Agent          | Worktree                    | Branch                     | vs `0115265`   | Head     | Work on disk / planned scope                                                                                                                             | State                                  |
| -------------- | --------------------------- | -------------------------- | -------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| kilo-2         | `davao-bank-crypto-db`      | `phase-9.5-crypto-db`      | —              | —        | Planned: migration `20261201000000`, Edge Functions `crypto-worker` / `crypto-reconcile`, shared crypto types + client (per coordinator brief and prompt §9.5A–B) | **BLOCKED — directory absent**         |
| kilo-3         | `davao-bank-crypto-ui`      | `phase-9.5-crypto-ui`      | at base        | `0115265` | none yet; planned: wallet screens, `App.tsx` route behind `EXPO_PUBLIC_CRYPTO_DEMO=1`, More services tile, `scripts/crypto-devnet-setup.mjs`             | Clean — work not started (worktree locked) |
| be-opencode-3  | `davao-bank-chat-db`        | `phase-8-bantay-chat-db`   | behind 18, ahead 4 | `8886b32` | committed chat-quality fix (language, context, attribution) in `packages/shared/src/bantay/*`, chat screen and tests                                       | Unmerged — 4 commits ahead, 4 conflicts |
| fe-opencode-4  | `davao-bank-fx-polish`      | `phase-9-fx-polish`        | at base        | `0115265` | none yet; FX polish ownership moved here from `davao-bank-goals-ui`                                                                                         | Clean — work not started               |
| fe-cline       | `davao-bank-maestro`        | `phase-9-maestro`          | behind 73, ahead 1 | `9fbbbc1` | uncommitted `docs/agents/STATUS.md` + `docs/agents/notes/phase-9-maestro.md` (Maestro flows committed in `9fbbbc1`)                                     | In progress — uncommitted docs         |

**Already integrated (quiet branches, no active work):** freeze-db `99235fe`, drill `8034797`, freeze-ui `48f3769`, freeze-admin `68b53d5`, chat-ui `36221ae`, cards-db `f00ec40`, cards-ui `0b2ab7d`, goals-ui `438f674` — all are at or behind `0115265` with nothing ahead. Supporting spec/merge branches: `phase-8-drill-spec`, `phase-8-bantay-chat-design`, `phase-9-hub` `2282f35`, `phase-8-kada-float` `0925eba`.

**Handoff history:** the six Antigravity worktrees were reassigned on 2026-11-26 (chat DB → be-opencode-3, chat UI → fe-opencode-2, cards DB → be-opencode-4, cards UI → fe-opencode-3, goals UI → fe-opencode-4, Maestro → fe-cline). `kilo-2` previously held freeze-admin and now owns both 9.5A DB and 9.5B Edge; `kilo-3` (was tool-ci / fe-phase8-screens) owns 9.5C setup and 9.5D mobile. `fe-general-codex` owns 9.5E admin (no worktree observed this step).

**Blocker:** `find /Users/ronalbert -maxdepth 2 -type d -iname '*crypto*'` returns only `davao-bank-crypto-ui`; `davao-bank-crypto-db` is neither on disk nor registered in `git worktree list`. The captain must create/register that worktree from `0115265` before kilo-2 can start. The crypto-ui worktree is registered but `locked`.

## 2. Hot files — ownership and predicted conflicts

| # | Path / area | Current owner (evidence) | Other claimants | Predicted conflict / risk | Rule / order |
| - | ----------- | ------------------------ | --------------- | ------------------------- | ------------ |
| 1 | `apps/mobile/App.tsx` routes and `RootStackParamList` | kilo-3 adds a wallet route gated by `EXPO_PUBLIC_CRYPTO_DEMO=1`; hub route `MoreServices` already in base | fe-opencode-4 FX polish may touch FX route/screen imports; fe-cline Maestro asserts navigation | Four shared edit sites: import block, param-list union, flag guard, `RootStack.Screen` registration (base `:69`, `:123`, `:530`, `:599`) | One writer at a time. Route must be unreachable when flag is unset. Captain owns final merge |
| 2 | `apps/mobile/src/screens/MoreServicesScreen.tsx` (hub tiles) | kilo-3 owns the new crypto tile per brief | fe-opencode-4 FX polish (FX converter tile), fe-cline Maestro (`more-services-flow.yaml`) | Five shared edit sites: `ServiceId` union (`:35`), `SERVICES_ENABLED` (`:44`), `ServiceRouteTarget` union (`:61`), `MORE_SERVICE_SECTIONS` (`:93`), `navigateToTarget` switch (`:196`) | Single writer; captain sequences kilo-3 and FX polish. Feature agents do not edit each other's tile entries |
| 3 | `packages/shared/src/index.ts` | 19 additive exports already accumulated, incl. `./bantay/chat*` and `./savingsGoals` | kilo-2 adds crypto types/client; any later shared helper | Concurrent EOF appends conflict; uncommitted work is invisible to `merge-tree` | Additive export at EOF only; one writer at a time; no barrel rewrites |
| 4 | `packages/shared/src/bantay/*` | be-opencode-3 owns chat quality (`8886b32` touched 12 bantay files) | crypto work must not enter this package | `merge-tree` reports `chatHelp.ts` conflict vs base; `chat.ts` and other bantay files merge clean | be-opencode-3 resolves its own conflicts; crypto code lives in a separate `crypto/` module |
| 5 | `supabase/migrations/20261201000000_*.sql` | kilo-2 reserves this slot for 9.5A | none | Base's last migration is `20261130500000_phase9_cards_labels.sql`; no filename collision, but order matters | New file only; never edit an applied migration; captain/reviewer applies to hosted after Security review |
| 6 | `supabase/functions/crypto-worker`, `crypto-reconcile`, Vault key access | kilo-2 (9.5B) | none | Cron duplication, double-send, fresh blockhash before expiry, key logging | Duplicate tick must not double-send; retry uses same signature; key never logged; reconciler never auto-moves money |
| 7 | `scripts/crypto-devnet-setup.mjs` | kilo-3 (9.5C) | none | Idempotency after devnet reset; secret leakage in logs/repo | Re-runnable; no secret printed; no `.env` read by coordinator; runbook in `docs/` |
| 8 | Root `package.json` / lockfile | captain only | kilo-2 (`@solana/web3.js` D16 exact pin, script entries), kilo-3 (setup script), fe-opencode-4, fe-cline | Shared `scripts` block; dependency additions must stay within D16 | Only D16's exact-pinned dependency is approved; no other new deps; captain adds all script entries |
| 9 | Notification type lists / `InboxScreen.TYPE_TITLES` | base has the 8J `bantay_protective_lock` contract | kilo-2 may add crypto conversion / mismatch notification types | A concurrent map edit can drop the exact Bantay title/body or duplicate notifications | Additive only; never change `Bantay froze your account` or its exact body |
| 10 | `docs/agents/STATUS.md` | shared captain log | be-opencode-3 (conflict), fe-cline (uncommitted), every agent after each step | `merge-tree` conflict for chat-db; maestro has uncommitted copy | Coordinator did not touch it; captain resolves chat-db conflict when merging |

## 3. Merge predictions (real output)

Against current base `0115265`:

```
git merge-tree --write-tree 0115265 phase-8-bantay-chat-db   rc=1
  CONFLICT (content): PHASE8_REPORT.md
  CONFLICT (content): apps/mobile/src/__tests__/bantay_chat_screen.test.tsx
  CONFLICT (content): docs/agents/STATUS.md
  CONFLICT (content): packages/shared/src/bantay/chatHelp.ts
git merge-tree --write-tree 0115265 phase-9-maestro          rc=0
```

Crypto branches have no commits yet, so their merges are NOT VERIFIED; rows 1–9 above are predicted from current file layout, not from `merge-tree`. All other active branches are at or behind the base (`ahead=0`) and need no merge. Older `c8caacf`-era `merge-tree` results are archived in commit `164f094` and superseded by the list above.

## 4. Risks to captain

- **C1 — crypto-db worktree missing.** No directory and no worktree registration for `davao-bank-crypto-db`. kilo-2 cannot start until it is created from `0115265`; prompt assigns both DB (9.5A) and Edge Functions (9.5B) to the same agent/worktree.
- **C2 — route/tile contention.** kilo-3 (`App.tsx`, `MoreServicesScreen.tsx`) overlaps fe-opencode-4's FX polish and fe-cline's Maestro assertions. One writer per file; flag must gate route, tile and every code path.
- **C3 — shared package collisions.** kilo-2's barrel export and be-opencode-3's unmerged bantay work touch adjacent areas; `chatHelp.ts` already conflicts with base. Resolve chat-db before adding crypto exports.
- **C4 — money and hosted boundaries.** `_transfer_core`, ledger and idempotency keys stay unchanged; source of truth is the ledger, chain is a mirror. No hosted migration, Vault secret, Edge deploy or cron change by an agent; Security review and owner apply first. No mainnet, no real token, no keys on device or in repo.
- **C5 — flag/copy contract.** With `EXPO_PUBLIC_CRYPTO_DEMO` unset: no wallet route, tile or reachable code path. Every wallet screen shows `Test network — no real value`; fixed rate ₱1.00 = 1 DVO test; never described as purchasable.
- **C6 — dependency scope.** Only D16's exact-pinned `@solana/web3.js` is approved; no other dependency or lockfile churn.
- **C7 — chat-db unmerged.** Four commits ahead with four conflicts (§3); chat-quality fixes are not in the base yet.
- **C8 — maestro uncommitted docs.** `STATUS.md` and `notes/phase-9-maestro.md` are uncommitted; hub-tile copy changes require a Maestro update after the UI lands.
- **C9 — doc-rule contradiction (still open).** The original brief said "update `docs/agents/OWNERSHIP.md` (only that file)" while its rule list said don't edit `OWNERSHIP.md`; the specific task was treated as controlling. No `STATUS.md`, `ROADMAP.md` or `Phase-*.md` was edited by this coordinator.
- **C10 — check baseline only.** Checks ran in the clean `davao-bank-p8-integration` worktree at `0115265`, not against any unmerged or unstarted Phase 9.5 work. The main checkout's dependency tree is still broken for `eslint`/`prettier`/Expo tsconfig. NOT VERIFIED: crypto code, device demo, hosted behaviour, live money flows, reviewer sign-off, Playwright/Maestro.

## 5. Integration order proposal

1. Resolve and merge be-opencode-3's four chat-db commits (conflicts in §3) into `0115265`; rerun `test:db` and copy audit.
2. Create/register `davao-bank-crypto-db` from `0115265`; land 9.5A migration and 9.5B Edge Functions + shared crypto exports; Security review before any hosted apply/deploy.
3. Sequence the two UI writers on `App.tsx` / `MoreServicesScreen.tsx`: fe-opencode-4 FX polish and kilo-3 wallet tile, one at a time, captain merging between them.
4. Add `scripts/crypto-devnet-setup.mjs` and runbook; CI/CD review; no secret in logs.
5. Update Maestro flows last; rerun copy audit, Jest and `test:db` on the final integrated tree. 9.5E admin screen (`fe-general-codex`) follows after the conversion RPCs are settled.

## 6. Standing rules and retained decisions

- Stage files by name; never push or open PRs; never write to hosted Supabase; read-only hosted queries only; never read `.env`.
- No `npm install` / `ci` / `update` in worktrees with symlinked `node_modules`; no dependencies beyond D16's exact pin.
- Money moves only through server functions; `_transfer_core`, ledger, idempotency keys and `run_due_scheduled_payments` are unchanged.
- New migration only, `YYYYMMDDhhmmss_description.sql`; never edit an applied one.
- Protective-freeze contract retained: existing Bantay `_lock_account(...,'bantay')`, existing unlock paths, one notification with the exact title/body, no "move money" copy.
- Phase 9.5 additions: demo-only devnet wallet, flag-gated, "Test network — no real value" on every wallet screen, ledger as source of truth, custodial keys in Vault, reconciler never auto-moves money.

## 7. Check output (real, clean `davao-bank-p8-integration` at `0115265`)

```
npm run typecheck    -> exit 0 (admin, mobile, shared: tsc --noEmit clean)
npm run lint         -> ✖ 71 problems (0 errors, 71 warnings), all pre-existing
npm run format:check -> All matched files use Prettier code style!
npx jest --runInBand -> Test Suites: 87 passed, 87 total; Tests: 823 passed, 823 total
npm run test:db      -> 635 passed, 0 failed (exit 0 on clean re-run)
npm run check:copy   -> PASS Copy audit clean across 200 files (18 justified allowlist match(es)).
```

The first `npm run test:db` invocation returned exit 1 with its streamed output truncated before a failure line; a clean re-run redirected to a log returned exit 0 with `635 passed, 0 failed`. No failure was reproduced. Checks do not cover chat-db's unmerged commits or any Phase 9.5 work.

## 8. Notes for captain

- This is a snapshot, not a frozen state; re-run `git status --short` and `rev-list` in each worktree before merging.
- `kilo-2` has two assignments spanning DB/Edge in one worktree that does not exist yet (C1); `kilo-3` has setup script + mobile UI in a locked worktree.
- `fe-opencode-4` moved from goals UI (merged at `438f674`) to FX polish; goals UI has no active owner now.
- Do not mark UAT rows or reviewer-owned files; route C4/C5 to Security/UI/UX and C6 to CI/CD as the prompt's gate requires.
