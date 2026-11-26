# PHASE8_REPORT — Stage 8.5B operations dashboard

## Scope and commits

Worktree: `/Users/ronalbert/Personal Projects/davao-bank-ops-ui`
Branch: `phase-8.5-ops-ui`
Base: `54b1e11 Phase 8 · Merge — 8.5A backend`

```text
(this commit) Phase 8 · Stage 8.5B — Operations dashboard screens
06a3d6e Phase 8 · Fix — Format 8.5A backend spec
9deb533 Phase 8 · Fix — Sentence-case fallback in security event titles
faad42f Phase 7 · Fix — Activity test mock for useRoute
54b1e11 Phase 8 · Merge — 8.5A backend
```

The three fix commits are separate because they were outside the Stage 8.5B UI task but were required for the check suite to pass. Each was noted in `docs/agents/STATUS.md`.

## What was implemented

- Replaced the old admin home page with one hero (`Total volume`) plus four distinct metric cards (`Total transactions`, `Accounts`, `Customers`, `Open cases`). No duplicate stat tiles remain.
- Added today / 7 days / 30 days / custom date ranges and an optional previous-period comparison. Previous-period buckets are aligned by position in the ordered series, and comparison copy never invents a value while the previous RPC is loading or after it fails.
- Added six Recharts client components: volume over time, in vs out, volume by category, status mix, balance distribution, and customer/account growth. Every chart has SVG `<title>`/`<desc>`, a visible text table, a shape-matching skeleton, and distinct empty/error/Try again states. Colour is never the only encoding; labels and dash/stroke patterns carry the same information. Animations respect `prefers-reduced-motion`.
- Added a live feed over sanitized `staff_activity_events` INSERTs with a snapshot/reconnect refresh from `admin_ops_live_feed`, dedupe by event id, ten newest rows, a link to `/transactions`, masked accounts (`•• 1234`), `aria-live="polite"`, and connecting/connected/reconnecting/offline/AAL2-denied states. New-row animation is disabled under reduced motion.
- Added a security panel backed by `admin_ops_summary` (open cases, locked/frozen accounts, failed scheduled payments, new devices) and recent admin activity from `audit_logs`. Failed sign-ins are rendered as `Not available` with `no reliable source`; the UI never fakes `0`.
- Reused the existing aal2 admin guard. AAL2-denied states are shown by both the live feed and the security panel. The merged backend fix `f442269` enforces `assert_admin_aal2()` in all four analytics RPCs and `aal2` in the staff feed RLS policy.
- Every widget reads a real 8.5A RPC/table. Missing data produces an empty state, not invented numbers.
- Added Jest/RTL coverage for helpers, all chart states, live-feed states, security/activity states, and dashboard integration (49 admin tests).
- Added `e2e/admin/operations-dashboard.spec.ts` with dashboard checks explicitly skipped and labelled `NOT VERIFIED — needs owner sign-in`. It reads no `.env` and never automates MFA.
- Added pinned `recharts@3.11.1` to the `admin` workspace only. No other `package.json` dependency changed.

## Real command output

Dependency installation:

```text
added 1463 packages, and audited 1467 packages in 52s
added 37 packages, and audited 1504 packages in 12s
```

Manifest diff (only line added):

```diff
+    "recharts": "3.11.1",
```

Final local checks, all run from the worktree root after the last code change:

```text
typecheck_exit=0
lint_exit=0
format_exit=0
jest_exit=0
build_admin_exit=0
check_copy_exit=0

✖ 61 problems (0 errors, 61 warnings)
All matched files use Prettier code style!
Test Suites: 61 passed, 61 total
Tests:       500 passed, 500 total
Snapshots:   0 total
Time:        11.691 s
Ran all test suites in 3 projects.
PASS Copy audit clean across 167 files (15 justified allowlist match(es)).
✓ Compiled successfully in 828ms
```

`npm run typecheck` completed `tsc --noEmit` for `admin`, `mobile`, and `@davao-bank/shared` with exit 0. `npm run build:admin` completed with exit 0 and the expected route table (`/` is dynamic).

Admin-only unit suite during development:

```text
Test Suites: 7 passed, 7 total
Tests:       49 passed, 49 total
```

The pre-existing tracked `node_modules` symlinks were restored after that earlier check run, but the captain then had the worktree environment rebuilt with real `node_modules` directories. Those directories remain in place for reproducible checks; the tracked symlink deletions are unstaged.

## Post-merge re-verification (aal2 backend fix)

`f442269 Phase 8 · Fix — 8.5A require aal2 for analytics and feed` was merged with `--no-ff`. The only conflict was in `docs/agents/STATUS.md`; both branches' content was preserved. The migration is byte-identical to `f442269` (`cmp` exit 0), sha `1abd763dbc4f7a470e2c8cfa0ce18742648b7adb`, and contains `perform public.assert_admin_aal2()` in all four analytics RPCs plus `auth.jwt()->>'aal' = 'aal2'` in the staff feed RLS policy.

```text
typecheck_exit=0
jest_exit=0
build_admin_exit=0
lint_exit=0
format_exit=0
check_copy_exit=0

> admin@0.1.0 typecheck
> tsc --noEmit

> mobile@0.1.0 typecheck
> tsc --noEmit

> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit

Test Suites: 61 passed, 61 total
Tests:       500 passed, 500 total
Snapshots:   0 total
Time:        15.321 s, estimated 27 s
Ran all test suites in 3 projects.
✓ Compiled successfully in 1445ms
PASS Copy audit clean across 167 files (15 justified allowlist match(es)).
```

## NOT VERIFIED

- Playwright: `e2e/admin/operations-dashboard.spec.ts` is skipped until the owner supplies a real aal2 staff storage state. No owner sign-in, MFA automation, or `.env` read was performed.
- Hosted Supabase: captain reports the fixed migration is applied to hosted. Codex used no hosted query or write; RPC/table shapes were verified against `supabase/migrations/20261128000000_phase8_5_ops_backend.sql` and mocked in Jest.
- Device, Maestro, VoiceOver and live browser rendering: NOT VERIFIED — captain/owner to run.
- No push and no PR were made.

## Stage 8K — Bantay drill console (handoff)

Commits: `80214f5` (stage) and `e0e96d2` (contract-gap fix, includes this report).

Delivered `scripts/drill-bantay.mjs`, `scripts/lib/drill-core.ts`, `scripts/lib/drill-page.ts`, `scripts/__tests__/drill-core.test.ts`, `npm run drill`, and a `scripts` Jest project. The console binds only `127.0.0.1:4400`, serves one inline page with CSP/no-sniff/no-referrer headers, and exposes `/api/state`, SSE `/api/events` and validated `/api/command`. Startup and command guards accept only `test-customer-a@davaobank.ph` / `test-customer-b@davaobank.ph`. Cleanup uses `TEST_ADMIN` + aal2 `admin_unlock_user` and `admin_update_security_case`; temporary factors are removed through `withStepUpCleanup`. No direct lock-row write, money-engine change, migration change, hosted run, push or `.env` read.

Real checks from repo root:

```
npm run typecheck   → exit 0 (admin, mobile, shared)
npm run lint        → ✖ 62 problems (0 errors, 62 warnings)
npm run format:check → All matched files use Prettier code style!
npx jest            → Test Suites: 74 passed, 74 total; Tests: 641 passed, 641 total
npm run test:db     → 469 passed, 0 failed
npm run check:copy  → PASS Copy audit clean across 185 files (17 justified allowlist match(es)).
```

Local smoke (no hosted): `/api/state` returned `statusLabel: "Idle"`; page contained one `font-variant: small-caps` rule and no secret strings; a wrong-target start returned HTTP 403 with `NOT VERIFIED — drill target must be test-customer-a@davaobank.ph or test-customer-b@davaobank.ph`.

NOT VERIFIED — live drill, hosted deployment/migration, Stop-abort timing under real network, Reset unlock, simulator/admin/console side-by-side and screen-reader passes were intentionally not run (captain/owner scope).

## Stage 8L — Bantay protective freeze mobile UI

Implemented UI-only reuse of the existing 8D lock. No migration, RPC, server rule, `_transfer_core`, ledger, idempotency key or scheduled-payment runner was changed. State comes from `get_security_settings().locked` plus a real `protective_lock` event in `get_security_timeline()`; failed reads show nothing protective. Existing `request_unlock` / `complete_unlock` remain the only customer path, and Outgoing-money screens navigate to the Bantay security center from the frozen state.

Surfaces wired:

- Home: red freeze banner below the balance card, polite live region, `Confirm it's me` → `BantaySecurity`, six disabled money tiles labelled `Bantay froze your account — check Bantay`, and protective Kada state.
- Floating Kada: protective tap bubble with the brief opener, the mandatory anti-scam sentence and the spec's short title-led body; existing `Open Bantay` and long-press actions retained.
- Inbox: `bantay_protective_lock` title, red shield icon and tap → `BantaySecurity`.
- Frozen money gate before any account read or money RPC on Send money, Pay bills, Cash out, QR/request, Scheduled payments and Payment requests; `useFeatureAccounts(enabled)` short-circuits account reads.
- Realtime: `useBantayRealtime` accepts a table/channel/filter override; the protective hook subscribes to both `security_events` and `notifications` INSERTs and refetches on relevant rows.
- Bantay security center: protective hero/status copy while the lock is active, retaining the original ordinary-lock copy and unlock flow.

Real local check output (repo root):
---

# Stage 8N — Bantay AI chat backend

## Scope and commits

Worktree: `/Users/ronalbert/Personal Projects/davao-bank-chat-db`
Branch: `phase-8-bantay-chat-db`
Base: `6b6aab5 Phase 9 · Merge — phase-8-kada-float`
Commit title: `Phase 8 · Stage 8N — Bantay AI chat backend`

The pre-existing untracked migration `supabase/migrations/20261130100000_phase8_bantay_chat.sql` was kept, not replaced. Only the missing 24 h message prune was added to its lazy-cleanup path.

## What was implemented

- Six tables (`bantay_chat_config`, `sessions`, `messages`, `requests`, `usage`, `global_usage`) with RLS, `revoke all` and narrow service-role/caller grants, plus seven `security definer set search_path = ''` RPCs: quota, atomic global reservation, session open/history/save, caller-scoped clear and clear-all.
- `supabase/functions/bantay-chat/index.ts`: POST-only Deno function, `Authorization: Bearer` check, `caller.auth.getUser(jwt)`, caller JWT client for own timeline/settings/device reads, service-role client only for function-owned chat writes. No tools, function calling, money/settings RPCs, JWT, user id, key or raw error in the provider payload or logs.
- Pure Deno-loadable helpers in `packages/shared/src/bantay/chat{Config,Context,Help,Redact,Validator,Service}.ts`, re-exported by `supabase/functions/_shared/bantay.ts` with explicit `.ts` specifiers.
- Provider pinning in one module: `gemini-3.5-flash-lite`, `store: false`, `seed: 0`, `thinking_level: 'minimal'`, `max_output_tokens: 300`, `timeout: 4000`, `response_format` JSON schema with a seven-id action enum; no unsupported `temperature` field. At most one retry on 429/5xx/timeout, 150–300 ms jitter, ≤6 s total.
- Quota and global reservation happen before every provider attempt, including the retry; disabled/missing config, missing quota or failed reservation returns the fixed fallback with no fetch. Article and obvious pre-refusal paths answer with zero model calls.
- Input clamp/redaction, allow-listed masked facts with exact centavos/labels/notes/ids dropped, server-stored last-8 chronological history, strict JSON parse, 8E validators plus chat amount-band/PII/action/claimed-action/refusal checks, fixed fallback strings and one-action allow-list.
- Nine approved curated articles compiled from `docs/specs/bantay-help/` with approved Taglish variants and a deterministic alias matcher/cache; `06-freeze-card.md` and `09-contact-support.md` remain skipped because their statuses are not approved.
- Tests: 37 Jest cases across `bantay_chat_helpers.test.ts`, `bantay_chat_service.test.ts` and `bantay_chat_eval.test.ts` (E1–E10 plus provider/cap/log cases), and 35 PGlite cases in `pglite-phase8-n-chat.mjs` wired into `npm run test:db`.

## Real check output

```text
> npm run typecheck
> npm run typecheck --workspaces --if-present
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit
exit 0

> npm run lint
✖ 62 problems (0 errors, 62 warnings)

> npm run format:check
Checking formatting...
All matched files use Prettier code style!

> npx jest
Test Suites: 74 passed, 74 total
Tests:       628 passed, 628 total
Snapshots:   0 total
Time:        19.247 s
Ran all test suites in 3 projects.

> npm run test:db
469 passed, 0 failed

> npm run check:copy
PASS Copy audit clean across 188 files (18 justified allowlist match(es)).
```

Copy decision to review: the writer brief's exact strings were used for the Home title (`Account frozen by Bantay`), the Home button (`Confirm it's me`) and the Kada opener (`I froze your account to keep your money safe. Tap to see what happened.`). To honour the approved spec, the mandatory `Davao Bank will never ask you to move your money.` sentence is present on every protective surface, the spec's `Bantay froze your account` title appears in the Home banner and Bantay status card, and the spec's short Kada body is shown as a second line. The spec's alternate Home/primary-button wording (`Open Bantay`) was not substituted because the brief explicitly names `Confirm it's me`; captain to confirm if strict spec wording is required.

### NOT VERIFIED — Stage 8L

- Device, Maestro, VoiceOver and hosted Realtime behaviour: NOT VERIFIED — captain/owner.
- Live drill/protective-lock deployment: NOT VERIFIED — no hosted writes, no `.env` read, no drill scripts run.
- No push and no PR were made.

> npx jest # first run
> Test Suites: 3 failed, 73 passed, 76 total
> Tests: 4 failed, 654 passed, 658 total
> Snapshots: 0 total
> Time: 131.951 s

# 4 timeouts in pre-existing mobile suites (activity_account_param and related).

# Immediate rerun, no code change:

> npx jest
> Test Suites: 76 passed, 76 total
> Tests: 658 passed, 658 total
> Snapshots: 0 total

> npm run test:db
> ✓ 8N config defaults fail closed with 30/4/500 caps
> ✓ 8N disabled kill switch blocks quota — {"reason":"chat_disabled","allowed":false,"quota_remaining":0}
> ✓ 8N fourth message in a rolling minute is blocked — {"reason":"rate_limited","allowed":false,"quota_remaining":0}
> ✓ 8N per-user daily cap is enforced in Asia/Manila days — {"reason":"daily_limit","allowed":false,"quota_remaining":0}
> ✓ 8N global provider cap reserves atomically before the call — {"allowed":false,"model_calls":2,"limit_reached":true}
> ✓ 8N customers cannot call quota or reservation RPCs — permission denied for function bantay_chat_check_quota permission denied for function bantay_chat_reserve_model_call
> ✓ 8N save/load keeps both messages, source and allow-listed action
> ✓ 8N session open lazily prunes messages past the 24 h retention window
> ✓ 8N RLS exposes only the caller sessions and messages
> ✓ 8N clear cannot delete another user session
> ✓ 8N clear_all only removes the caller sessions and messages
> 501 passed, 0 failed
> exit 0

> npm run check:copy
> PASS Copy audit clean across 185 files (17 justified allowlist match(es)).

```

## NOT VERIFIED

```

NOT VERIFIED — no hosted query or write; the migration was tested only in PGlite and is not applied to Supabase.
NOT VERIFIED — no real Gemini call, no API key read outside Deno.env and no provider response recorded.
NOT VERIFIED — mobile BantayChat screen, actions map, accessibility, device, Maestro and VoiceOver (outside this backend brief).
NOT VERIFIED — 10 truly parallel provider calls and 600 concurrent reservations (PGlite has one connection); sequential cap and mocked parallel quota cases were run instead.
NOT VERIFIED — no push or PR; owner/captain reviews and applies after AI + Security review.

````

## Stage 8P — Bantay chat progress steps (function)

Worktree `/Users/ronalbert/Personal Projects/davao-bank-chat-db`, branch `phase-8-bantay-chat-db`, after `8600efd Phase 9 · Merge — phase-8-integration into phase-8-bantay-chat-db`.

`supabase/functions/bantay-chat/index.ts` now returns a Deno `ReadableStream` with `Content-Type: text/event-stream` when the request sends `Accept: text/event-stream`. Older clients without that header keep the unchanged JSON response. Step frames carry only `{"step":"..."}`; the final frame is `event: answer` with the existing response body, or `event: error` with the existing `{error}` shape. Human-readable labels stay in the app.

Steps are emitted only for work that actually happens: `checking_guide` immediately before the curated KB lookup, `reading_alerts` immediately before loading the caller's security context, and `writing` immediately before a model call or fixed template. Quota/kill-switch fallbacks emit no steps. A failed progress listener cannot change the answer.

```text
> npm run typecheck
EXIT=0

> npm run lint
✖ 71 problems (0 errors, 71 warnings)
EXIT=0

> npm run format:check
All matched files use Prettier code style!
EXIT=0

> npx jest
Test Suites: 85 passed, 85 total
Tests:       742 passed, 742 total
EXIT=0

> npm run test:db
600 passed, 0 failed
EXIT=0

> npm run check:copy
PASS Copy audit clean across 193 files (18 justified allowlist match(es)).
EXIT=0
````

NOT VERIFIED — no hosted deployment, real Gemini call, device, Maestro or VoiceOver check. No push, no PR, no hosted writes, no `.env` read.

````

## TOP PRIORITY — Bantay chat AI answers fall back every time

Worktree `/Users/ronalbert/Personal Projects/davao-bank-chat-db`, branch `phase-8-bantay-chat-db`, after `ecef076 Phase 8 · Stage 8P — Bantay chat progress steps (function)`.

### Diagnosis

`bantay-explain` and `bantay-chat` use the same URL (`https://generativelanguage.googleapis.com/v1beta/interactions`), model (`gemini-3.5-flash-lite`), `x-goog-api-key` header, 4-second per-attempt timeout, string `system_instruction`, and the same `steps[].content[].text` extraction (with `output_text` alias). The working explain path sends no structured-output field.

The chat path alone nested `generation_config.response_format.json_schema`, an OpenAI-style field with `name` and `strict`. The Interactions API reference defines `response_format` as a top-level request field with `{type:'text', mime_type:'application/json', schema}`. Sending the legacy shape makes the provider return 400 before any candidate text exists; the pipeline then records `fallback` for every `ai`-eligible message. This explains zero `ai` rows while explain, which never sends that field, produced 13 `ai` explanations with the same key and model.

### Fix

- Moved the strict reply schema to the documented top-level `response_format` shape. No extra model id, no second key source, no temperature; seed, thinking level, 300-token cap, validation rules, quota/reserve logic and all safety gates are unchanged.
- Added a typed `diagnostic` dependency to `handleBantayChat`. It emits only `model_http_<status>`, `model_timeout`, `model_parse`, `validator_parse` or `validator_<rule>`.
- `supabase/functions/bantay-chat/index.ts` passes a callback that logs only `{"function":"bantay-chat","reason":<code>}` via `console.error`. No key, prompt, payload, response body or user text is logged.
- Kept the original strict `validateChatModelOutput` API; the new detailed variant returns the exact same accept/reject decision plus a reason for logs only.

### Mocked regression coverage

- A fetch mock rejects with 400 whenever it sees the legacy `generation_config.response_format.json_schema` and accepts only the documented top-level shape. Before the fix this produced a fallback; after the fix the test asserts `source: 'ai'` and no diagnostics.
- Existing request-body test now asserts the exact `response_format` object and that `generation_config` has no `response_format`.
- Additional cases assert `model_http_400`, `model_timeout`, `model_parse`, `validator_parse` and `validator_amount_band`.

### Real command output

```text
> npm run typecheck
EXIT=0

> npm run lint
✖ 71 problems (0 errors, 71 warnings)
EXIT=0

> npm run format:check
All matched files use Prettier code style!
EXIT=0

> npx jest
Test Suites: 85 passed, 85 total
Tests:       743 passed, 743 total
Snapshots:   0 total
EXIT=0
````

### Verification still owed by captain/owner

NOT VERIFIED — no deploy was run. Captain should redeploy `bantay-chat`, inspect real function logs for the reason codes above, and recheck hosted `bantay_chat_messages` sources for `ai` rows. If `model_http_400` remains, the logged status confirms a different request-field rejection; if a `validator_*` code appears, the guard is intentionally unchanged and the model output needs review rather than a guard relaxation.

NOT VERIFIED — no push, PR, hosted write, real Gemini call or `.env` read by this agent.

```

```

## Stage 8R — Bantay chat read-only lookups

Worktree `/Users/ronalbert/Personal Projects/davao-bank-chat-db`, branch `phase-8-bantay-chat-db`, after `bcbad2a Phase 8 · Fix — Bantay chat AI answers fall back every time`.

The server chooses at most one deterministic lookup from the redacted message (`recent_activity`, `monthly_spending`, `daily_limit`, `balance`) after JWT, body clamp, quota/kill switch and global reservation succeed. A disabled, rate-limited or over-cap chat performs no lookup and no provider call. All four reads use the caller's JWT client (RLS/RPCs); no service-role read, no client-supplied `user_id`, no money/settings RPC and no new migration were added.

The provider receives only rounded, allow-listed `account_facts` labelled untrusted data: masked `•• 1234`, whole-₱100 amounts or the four approved bands, and day/date text. Balance gives only the literal `a balance card is shown to the user`; no figure. Notes, nicknames, biller names, raw account numbers, ids and exact centavos never enter the provider payload. Exact values go only into a server-built `cards` array; a model-supplied `cards` key is rejected by the strict parser. `hide_balance` removes every amount from facts, cards and replies.

Four fixed progress ids were added (`checking_activity`, `checking_spending`, `checking_limits`, `checking_balance`) with fixed labels in code. SSE step frames still contain only `{step}`; labels remain app-owned. The system prompt and frozen fixture now include the `account_facts` boundary and the `cards` prohibition from spec §3.2.

An obvious action request is now refused before any account lookup, so E21 ("Transfer ₱500 to •• 1234") and other-user/secret requests read no caller account data. Mocked cases E11–E21 cover one lookup, exact caller-only card values, rounded facts, injection/nickname exclusion, forced card rejection, hide-balance masking, kill switch/reserve denial and refusal ordering.

### Real command output

```text
> npm run typecheck
> npm run typecheck --workspaces --if-present
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@1.0.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit
EXIT=0

> npm run lint
✖ 71 problems (0 errors, 71 warnings)
EXIT=0

> npm run format:check
Checking formatting...
All matched files use Prettier code style!
EXIT=0

> npx jest
Test Suites: 87 passed, 87 total
Tests:       762 passed, 762 total
Snapshots:   0 total
Time:        10.136 s
Ran all test suites in 4 projects.
EXIT=0
```

### NOT VERIFIED — Stage 8R

- NOT VERIFIED — no hosted deployment, real Gemini call, RLS proof against hosted data, device, Maestro or VoiceOver check.
- NOT VERIFIED — the earlier fallback fix still needs captain redeploy, reason-code log proof and hosted `bantay_chat_messages` source recheck.
- No push, no PR, no hosted write and no `.env` read. Stage 8T content rewrite is the next stage.

## Stage 8T — Bantay chat content rewrite

Worktree `/Users/ronalbert/Personal Projects/davao-bank-chat-db`, branch `phase-8-bantay-chat-db`, on top of `ec74832` (Stage 8R). Applied `git show phase-8-bantay-chat-design:docs/specs/phase-8-bantay-chat-content.md` to all 11 curated article files, the compiled `chatHelp.ts` articles, `chatConfig.ts` and the prompt fixtures.

All approved articles now use an answer-first `lead` of at most 25 words plus an optional curated `detail` of at most 45 words, with total at most 70 words. Article versions moved from 1 to 2 so the cache key changes. The compiled guide text, compiled `detail` and Taglish variants match the approved copy byte-for-byte; the two unapproved articles keep their statuses and gain no invented Taglish. `daily-limit` uses its card lead and keeps a separate no-card lead; no user-facing "band"/"banda" remains.

The system prompt now carries the exact approved §8T paragraphs: Kada voice, 25/70-word ceilings, plain-language ban on internal labels, detail/card server ownership, and the stricter JSON instruction. The frozen fixture in `bantay_chat_eval.test.ts` was updated to the same text; no guard was weakened. `validateChatModelOutputDetailed` now counts words with an exported `countChatWords` helper, rejects a `reply` over 25 words, rejects a non-string or over-45-word server `detail`, and rejects a combined count over 70 while keeping the strict `reply`/`actions`/`refused` parser and 500-character outer bound. Model-supplied `detail` remains rejected as an extra key.

The server attaches curated `detail` on every approved article path, not only when a lookup card is present. No Show more copy is produced from model text, stored history or card values. Ten mocked eval cases C1–C10 cover answer-first/fidelity, card reference without figures, balance hiding, plain language, Taglish, exact detail, injection exclusion, refusal before lookup and forged model detail. A fixture test checks the word ceilings for every compiled approved article.

### Real command output

```text
> npm run typecheck
> npm run typecheck --workspaces --if-present
> admin@0.1.0 typecheck
> tsc --noEmit
> mobile@0.1.0 typecheck
> tsc --noEmit
> @davao-bank/shared@0.1.0 typecheck
> tsc --noEmit
EXIT=0

> npm run lint
✖ 71 problems (0 errors, 71 warnings)
EXIT=0

> npm run format:check
Checking formatting...
All matched files use Prettier code style!
EXIT=0

> npx jest
Test Suites: 87 passed, 87 total
Tests:       774 passed, 774 total
Snapshots:   0 total
Time:        18.188 s
Ran all test suites in 4 projects.
EXIT=0
```

One earlier `npx jest` run was interrupted by a Jest worker SIGSEGV in `apps/mobile/src/__tests__/activity_filters.test.tsx`; the rerun above completed cleanly. No test was skipped or weakened.

### NOT VERIFIED — Stage 8T

- NOT VERIFIED — no hosted deployment, real Gemini call, device/Maestro/VoiceOver or Show more UI check.
- NOT VERIFIED — the owner-approved contact details for `09-contact-support.md` are still missing; its status was not changed and it remains unindexed.
- No push, no PR, no hosted write and no `.env` read. Stage 8V explanation rewrite is queued next.
