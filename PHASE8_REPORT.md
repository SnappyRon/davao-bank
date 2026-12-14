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

## Phase 8 · Fix — Bantay chat layout

Commit: `8b6adc0 Phase 8 · Fix — Bantay chat layout` (standalone, before 8Q).

Owner screenshot finding: the composer's text input was squeezed to a tiny sliver on the left with a full-width Send pill overlapping it. The fix gives the input `flex: 1`, caps multiline at four lines (96 pt), and puts a 44 pt icon-only Send control on the right with explicit `accessibilityState.disabled`. The safety line appears once in the footer, quick replies use a horizontal scroller with a visible indicator and symmetric edge padding, and a failed send shows only one inline failure + Retry state with no second fallback bubble. The Expo dev gear is unrelated and was ignored.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 71 problems (0 errors, 71 warnings)
npm run format:check -> All matched files use Prettier code style!
npx jest           -> Test Suites: 84 passed, 84 total
                      Tests:       736 passed, 736 total
                      Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 193 files (18 justified allowlist match(es)).
```

## Phase 8 · Stage 8Q — Bantay chat progress indicator

Commit: `a708bd1 Phase 8 · Stage 8Q — Bantay chat progress indicator`.

The shared client gained `sendStreaming` with incremental SSE parsing, allow-listed step ids only and `Accept: text/event-stream`; old JSON/invoke responses keep working with no steps. The app transport uses authenticated `fetch` with decoded reader chunks. The chat screen shows one activity row under the in-flight user message with a Reanimated Kada pulse (static dot under Reduce Motion), app-owned captions, polite announce-once per distinct step, a `Writing an answer…` fallback, and a hideable `Checked: security alerts · guide` note built only from checks that ran. Unknown step ids are ignored in both client and screen; no prompt text, event data, amounts, account numbers, model name or KB content reaches the app callback.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 71 problems (0 errors, 71 warnings)
npm run format:check -> All matched files use Prettier code style!
npx jest           -> Test Suites: 84 passed, 84 total
                      Tests:       742 passed, 742 total
                      Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 193 files (18 justified allowlist match(es)).
```

## Phase 8 · Stage 8S — Bantay chat account cards (app side)

Commit: `Phase 8 · Stage 8S — Bantay chat account cards` (this commit).

The shared chat contract now types and strictly normalizes server-built `cards` for `balance`, `recent_activity`, `monthly_spending` and `daily_limit`; malformed fields and unknown card types are dropped. The four account-lookup step ids were added to the allow-list and mapped to their exact captions. A new non-interactive `BantayChatCards` component renders cards under the assistant reply using existing Card/AmountText styling, TransactionRow-style activity lines, a spending breakdown and a daily-limit meter. Every amount is masked when `hideBalance` is on; no card adds a money action, link, cap or kill-switch change.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 71 problems (0 errors, 71 warnings)
npm run format:check -> All matched files use Prettier code style!
npx jest           -> Test Suites: 84 passed, 84 total
                      Tests:       748 passed, 748 total
                      Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 194 files (18 justified allowlist match(es)).
```

## Phase 8 · Stage 8U — Bantay chat polish

Commit: `Phase 8 · Stage 8U — Bantay chat polish` (this commit).

Implemented the authoritative polish spec from `git show phase-8-chat-polish:docs/design/phase-8-bantay-chat-polish.md` on top of merge `829254a` (`Phase 9 · Merge — phase-8-protective-freeze-admin`).

- Welcome empty state: decorative 32 pt Kada, `Hi, I'm Bantay.`, purpose line, four curated questions and `About this chat`; exact info-sheet body, no greeting disclaimer.
- Assistant cell fixed order: decorative 24 pt avatar, answer-first lead, one source tag (rendered cards → `Your account data`; guide → `Answer from Bantay's guide`; real alert check → `Checked: your security alerts`; otherwise none), non-interactive cards, ≤2 actions, `Show more`/detail, time caption. The duplicate checked note and its hide control are removed; progress is transient.
- Shared `BantayChatResponse` now carries optional `detail`, strictly normalized (safe text only, capped); the app hides it behind `Show more`/`Show less` and includes disclosure state in the combined accessibility label.
- Composer: no visible `Message` label, placeholder `Ask Bantay about your account security…`, a11y name `Message Bantay`, 52 pt four-line input with 500-char counter above 450, 44 pt icon-only Send with explicit disabled state in exactly the specified conditions.
- One pinned footer trust line; one quick-reply rail directly above the composer after the first message; Asia/Manila day separators and per-exchange time captions; polite announcements for steps, answers and errors; Reduce Motion static dot.
- Exact copy for send failure, offline, daily/minute limit, fallback, clear failure, no-guide and out-of-scope, each with at most one retry path; draft and history preserved on failure.
- Shared `Card`, `Chip`, `Button` and `AmountText` gained opt-in labelled focus stops / 1.4× text caps for the non-interactive cards; no new dependencies.
- Rollout guard: the merged Edge Function still has no 8R cards or `detail`, so the data chip `What's my daily limit?` is replaced by `Is my account locked?` in the welcome card and hidden from the composer rail (`BANTAY_CARDS_SHIPPED = false`). No band prose or card-incoming claim is rendered.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 71 problems (0 errors, 71 warnings)  [all pre-existing; none in changed files]
npm run format:check -> All matched files use Prettier code style!
npx jest           -> Test Suites: 85 passed, 85 total
                      Tests:       781 passed, 781 total
                      Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 194 files (18 justified allowlist match(es)).
```

## Phase 8 · Fix — Bantay chat footer overlaps latest message

Commit: `Phase 8 · Fix — Bantay chat footer overlaps latest message` (this commit).

After `git merge phase-8-integration` fast-forwarded `2fe90d1` → `f08f942`, the owner's screenshot showed the newest assistant answer and its action hidden behind the sticky footer. `FeatureScreen` now exposes host scroll/test hooks and measures the sticky footer with `onLayout`; the chat body reserves `measured footer height + safe-area inset`, so a four-line composer or a growing footer cannot cover the newest answer. The existing `KeyboardAvoidingView` plus keyboard show/hide listeners keep the bottom in view across keyboard transitions. Replies, step changes and footer-layout changes auto-scroll only when the customer is already at the bottom; otherwise a small `New message ↓` pill is shown and dismisses on tap. The single disclaimer moved out of the footer to the first item of the conversation; suggestion chips no longer reappear after chat starts, keeping the footer to the input row plus conditional offline/limit/pill feedback. Assistant actions now live inside the assistant bubble so `See activity` is aligned with its answer instead of floating.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 71 problems (0 errors, 71 warnings)  [all pre-existing; none in changed files]
npm run format:check -> All matched files use Prettier code style!
npx jest           -> Test Suites: 85 passed, 85 total
                      Tests:       783 passed, 783 total
                      Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 194 files (18 justified allowlist match(es)).
```

## Phase 8 · Fix — Bantay chat polish review findings

Commit: `Phase 8 · Fix — Bantay chat polish review findings` (this commit).

Applied all five `ux-reviewer` REJECT findings:

1. **Minute limit** — the footer now shows a live seconds countdown and the Send button re-enables automatically at the end of the 60-second window with one polite `You can send again.` announcement. A fake-timer RNTL test advances the clock to 30 s and to the full window, checks the countdown, the re-enabled Send and a successful follow-up message.
2. **Legitimate questions are not blocked** — per the owner's decision, no client guard is added. The `What's my daily limit?` welcome chip is restored, cards render only when the server supplies them, and the shared `daily-limit` guide now explains how limits work without claiming chat can show the exact limit or change it. Articles are matched before the server-side pre-refusal, so approved questions are still answered.
3. **One timestamp per exchange** — time is computed once from the exchange's user message and rendered on the assistant answer (or on a failed/unanswered user cell), never twice on a normal exchange.
4. **Lead ≤25 words** — the visible lead is the first sentence capped at 25 words; the remaining sentences move behind `Show more` instead of a second always-visible paragraph.
5. **One About control** — the header About button is hidden while the welcome card is visible, so the welcome state has exactly one `About this chat` control.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 71 problems (0 errors, 71 warnings)  [all pre-existing; none in changed files]
npm run format:check -> All matched files use Prettier code style!
npx jest --runInBand -> Test Suites: 85 passed, 85 total
                        Tests:       787 passed, 787 total
                        Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 194 files (18 justified allowlist match(es)).
```

The first parallel `npx jest` run hit 5 s timeouts in the unrelated `fx_rates_screen.test.tsx` and `profile_confirmation.test.tsx` suites under worker contention (`2 failed, 83 passed, 85 total`). Both suites pass in isolation (`Test Suites: 2 passed, 2 total` / `Tests: 3 passed, 3 total`) and the serial full run above is clean.

## Phase 8 · Fix — Show more placement

Commit: `Phase 8 · Fix — Show more placement` (this commit).

After `git merge phase-8-integration --no-edit` fast-forwarded `7b2725a` → `3794ff0`, the owner's screenshot showed `Show more` rendered outside and below the assistant bubble, under the action button, and appearing for answers with no detail. Fixed as follows:

- `Show more` is gated strictly on a normalized non-empty `message.detail`. Multi-sentence replies with no `detail`, and whitespace-only `detail`, render no control and no detail block.
- The toggle and the revealed detail block now live **inside** the bubble, in the order: answer text (lead + remaining sentences) → `Show more`/`Show less` → expanded detail → source tag/cards → action buttons at the bubble bottom. The old outside-bubble siblings were removed.
- The toggle keeps `accessibilityState={{ expanded }}`, swaps its accessible label between `Show more` and `Show less`, and the bubble's combined accessibility label reports `Show more, collapsed` / `Show less, expanded`.
- Remaining sentences of a long reply are rendered as visible body text so no answer content is lost when `detail` is absent.
- RNTL tests assert the toggle and detail parent is `bantay-chat-answer`, the child order inside the bubble, the collapsed → expanded → collapsed transition with a11y state, and the two no-control cases.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 71 problems (0 errors, 71 warnings)  [all pre-existing; none in changed files]
npm run format:check -> All matched files use Prettier code style!
npx jest --runInBand -> Test Suites: 87 passed, 87 total
                        Tests:       798 passed, 798 total
                        Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 199 files (18 justified allowlist match(es)).
```

## NOT VERIFIED — chat follow-ups

- NOT VERIFIED — live `bantay-chat` streaming, SSE step timing, server-built account cards and the optional `detail` field: no hosted call or write was made; tests mock the app client/transport. The rollout guard is active until backend 8R ships.
- NOT VERIFIED — server-side fixed classifier, caller-only read-only lookups, rounded model facts, untrusted `account_facts` boundary, notes/nickname masking and model-supplied `cards` rejection: unchanged backend work.
- NOT VERIFIED — device, VoiceOver, Dynamic Type at 360/402/440 pt, Maestro and Playwright rendering, including the welcome card, composer, card focus stops and announcement timing.
- NOT VERIFIED — no push and no PR. Owner/captain reviews and merges; route this commit to `ux-reviewer`.

## Phase 9 · Merge — phase-8-integration into phase-8-bantay-chat-db (current merge)

Merged `phase-8-integration` (`0115265`) into `8886b32 Phase 8 · Fix — Bantay chat quality (language, context, attribution)` with `--no-edit`. Both branches' behaviour was kept. The incoming Show more/footer/chat-polish fixes, minute-limit countdown, compact security timeline and Phase 9 card carousel/labels work are preserved alongside the quality fix's truthful fixed answers, language handling, six-turn history, strict model contract, server-derived actions, source/`used_steps` attribution and Q1–Q30 evals.

Conflict resolutions:

- `apps/mobile/src/__tests__/bantay_chat_screen.test.tsx`: kept the incoming fake-timer minute-limit countdown case and the quality fix's retry-only fallback test. The fallback still has exactly one control (retry) and no injected action; the integration branch's obsolete two-action fallback expectation was dropped because it contradicts the committed quality contract. The composer import keeps only `size` because the incoming layout removed the `spacing.xs` padding assertion.
- `packages/shared/src/bantay/chatHelp.ts`: kept the card-aware daily-limit leads and all quality details from the current branch, and folded the incoming no-card wording into `textWithoutCard`/`taglishWithoutCard` as short, 25-word-capped leads that say chat cannot show the exact limit here. The exact Filipino no-card timing answer required by Q12 was left unchanged.
- `docs/agents/STATUS.md` and `PHASE8_REPORT.md`: kept both branches' Now sections and handoff notes.
- `supabase/functions/_shared/bantay.ts`: the incoming 8V `validateExplainCopy` barrel export was reverted so every file under `supabase/functions` remains byte-identical to deployed `8886b32`. The shared `validateExplainCopy` implementation from the incoming branch is still present in `packages/shared`; it is simply not exposed to deployed functions by this merge.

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
Test Suites: 89 passed, 89 total
Tests:       898 passed, 898 total
Snapshots:   0 total
Time:        15.579 s
Ran all test suites in 4 projects.
EXIT=0

> npm run test:db
635 passed, 0 failed
EXIT=0

> npm run check:copy
PASS Copy audit clean across 200 files (18 justified allowlist match(es)).
EXIT=0

> git diff 8886b32 -- supabase/functions | wc -c
       0
```

The 71 lint warnings are pre-existing (0 errors). The first `npm run test:db` run had one failure in `✗ 9H seed: service-role hook creates one debit/credit card per customer` because both customers randomly drew credit-card last4 `0011`; the seed assertion requires distinct last4 values. No test or code was weakened, and the immediate rerun printed `635 passed, 0 failed`.

## Phase 9 · Merge — phase-8-integration into phase-8-bantay-chat-db (previous merge)

Conflict resolution: `packages/shared/src/bantay/chat.ts` was rebuilt from the app's client (SSE parser, step ids, local card types, `detail`, nested error classification) with the chat-db side's `hide_balance` request field restored in `chatBody`. Card validation rejects negative centavos and drops any card the server marked `hidden`; both the app's `credit`/`debit`/`incoming`/`outgoing` and the deployed server's `in`/`out` directions are accepted, and the mobile card renderer maps `in` to incoming. `packages/shared/src/index.ts` explicitly names the app-facing `BantayChatCard` so both this and the server-built `chatLookups.ts` contract stay exported. `PHASE8_REPORT.md` and `docs/agents/STATUS.md` keep both branches' handoffs.

The deployed function was unchanged at that merge: `git diff 0e93c81 -- supabase/functions` was empty. For the current merge the comparison target is `8886b32`. No migration, money engine, quota or prompt file was edited by this merge resolution.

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
✖ 72 problems (0 errors, 72 warnings)
EXIT=0

> npm run format:check
Checking formatting...
All matched files use Prettier code style!
EXIT=0

> npx jest
Test Suites: 88 passed, 88 total
Tests:       815 passed, 815 total
Snapshots:   0 total
Time:        16.372 s
Ran all test suites in 4 projects.
EXIT=0
```

The 72 lint warnings are pre-existing (0 errors, none introduced by the conflict resolution). Stage 8V is not part of this merge; its WIP is stashed as `8V WIP before Phase 9 integration merge` and was intentionally not applied (captain reassigned it).

## Phase 8 · Fix — Bantay chat quality (language, context, attribution)

Worktree `/Users/ronalbert/Personal Projects/davao-bank-chat-db`, branch `phase-8-bantay-chat-db`, on top of `22d3d5f Phase 9 · Merge — phase-8-integration into phase-8-bantay-chat-db`. Commit title: `Phase 8 · Fix — Bantay chat quality (language, context, attribution)`.

Implemented the merged quality spec (including the A1/A2/A6 addendum and Q1–Q28) plus the owner's later bug-list item 15. No prompt file, migration, quota SQL, money code or deployed function was edited. `git diff 0e93c81 -- supabase/functions` is empty; the 8V stash remains untouched.

### What changed

- `chatConfig.ts`: 20 topics, three languages, exact fixed identity/model/greeting/abuse/no-match/refusal/fallback copy, six-turn history constant, server-owned action map including `open_change_password`, and a new curated privacy answer in all three languages with the real 24 h chat retention.
- `chatRedact.ts`: weighted language hints that keep English questions English even when they contain loan words such as `model`; explicit Filipino/Cebuano identity, greeting and privacy-question detection; narrowed guards that never refuse `how do I …` help; sanitised six-turn history.
- `chatValidator.ts`: strict `{topic,language,reply,refused}` JSON only; no model actions, cards or detail; language/topic/refusal/identity/model checks reject lies and mixed-language output without weakening PII, amount or claimed-action guards.
- `chatService.ts`: identity, model transparency, privacy and greeting/abuse answers are fixed server-side before any lookup or provider call; history is included as untrusted context; the model decides topic/language only; the server derives one relevant action; `used_steps` records real work and `source` follows the actual producer; no-match is a last resort after a model attempt.
- `chatHelp.ts`: approved password/limit/lock guides gained proper Filipino and Cebuano leads/details; new approved freeze-card and update-details guides; card-paired answers keep exact figures in the card only.
- `chat.ts` and `BantayChatScreen.tsx`: allow-listed client contract with `language`, `used_steps`, `topic` and `detail`; `ChangePassword` deep link; captions derived only from `source`; retry shown only on fallback and never together with an action.
- Tests: Q1–Q30 mocked evals (Q29/Q30 cover item 15), plus helper, service, client/stream, lookup and UI assertions. Every provider answer in these tests is mocked; no key, hosted data or live model call was used.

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
✖ 72 problems (0 errors, 72 warnings)
EXIT=0

> npm run format:check
Checking formatting...
All matched files use Prettier code style!
EXIT=0

> npx jest
Test Suites: 88 passed, 88 total
Tests:       858 passed, 858 total
Snapshots:   0 total
Time:        14.155 s
Ran all test suites in 4 projects.
EXIT=0
```

One earlier parallel `npx jest` run was interrupted by an unrelated Jest worker SIGSEGV in `apps/mobile/src/__tests__/cards_screen.test.tsx`; the rerun above passed with no test skipped or guard weakened. All 72 lint warnings are pre-existing.

### NOT VERIFIED — Bantay chat quality fix

- NOT VERIFIED — hosted deployment, real Gemini behaviour, RLS proof, live SSE progress, real cards and hosted message sources. No `.env` read, hosted query/write, push or PR.
- NOT VERIFIED — device, Maestro, VoiceOver, Dynamic Type and the visual `Show more` state.
- NOT VERIFIED — AI/Security/UI reviewer sign-off. The quality fix changes source and shared contracts; captain must redeploy the function after review so the server and app agree.
- The quota-refund fix was stashed for this merge and restored afterwards; the follow-up section below records it.

## Phase 8 · Fix — compact Bantay security timeline

Commit: `Phase 8 · Fix — compact Bantay security timeline` (this commit), on top of merge `f08f942` (`Phase 8 · Merge — phase-8-bantay-chat-ui (chat polish)`).

`git merge phase-8-integration --no-edit` was completed before editing. The security center now uses one compact, reusable row: one leading icon (no per-row Kada avatar), a `bodyStrong` title and one-line summary truncated at 1.4× text, time on the right, and a `Needs action` pill only when the event needs attention. Tapping a row expands exactly one inline detail with the full explanation, `Explained by Bantay AI` when applicable, and the existing `This was me` / `Not me — lock account` actions. The repeated disclaimer was removed from the center.

Events are grouped newest-first when consecutive events have the same kind and local calendar day; the title gains `×N` and the accessibility label includes the group count. `Needs your attention` appears first, then `Earlier` collapsed by default. The center shows at most five groups plus `See all activity`.

New `SecurityActivity` screen uses a `FlatList`, 20 rows per page through `onEndReached`, pull-to-refresh, `All / Needs attention / Sign-ins / Payments / Account` chips, one top-level disclaimer, skeleton loading and an empty state. `fetchSecurityTimeline` accepts `{ limit, offset }` while numeric callers still work; because the deployed RPC only accepts `p_limit` (capped at 200) and no migration is allowed, paging asks for `offset + limit` and slices locally. Group actions target the newest open event; resolving it shrinks the group and exposes the next one. No database, ledger, idempotency or money-engine code changed.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 70 problems (0 errors, 70 warnings)  [all pre-existing; none in changed files]
npm run format:check -> All matched files use Prettier code style!
npx jest           -> Test Suites: 86 passed, 86 total
                      Tests:       789 passed, 789 total
                      Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 197 files (18 justified allowlist match(es)).
```

### NOT VERIFIED — compact Bantay security timeline

- NOT VERIFIED — device, VoiceOver expanded state, Dynamic Type at 360/402/440 pt and Maestro rendering: no simulator or device run was made.
- NOT VERIFIED — hosted paging with more than 200 timeline events: the RPC caps `p_limit` at 200 and has no `p_offset`; reaching older rows would need a migration, which is out of scope.
- NOT VERIFIED — Playwright, live confirm/lock RPCs and real Bantay AI explanations: tests mock the app data layer only; no hosted call or write was made.
- NOT VERIFIED — no push and no PR. Owner/captain reviews and merges; route to `ux-reviewer` if required.

## Merge — phase-8-integration (bank incident backend) into Stage 8X UI

Merge commit: `Phase 8 · Merge — phase-8-integration (bank incident backend)`. Parents: `0b35916` (Stage 8X trust screen + incident-mode UI) and `23ae91e` (`Phase 8 · Merge — bank incident mode backend`). Owner reports migration `20261202000000_bank_incident_mode.sql` is LIVE on hosted; no hosted write was made in this worktree and no shared simulator was used.

Four files conflicted. `packages/shared/src/supabase/bankIncident.ts` keeps the backend's `BankStatus`, `BankIncidentToggleResult`, `getBankStatus()`, `adminStartIncident({ reasonPublic, reasonInternal })`, `adminEndIncident(note)` and the `BANK_INCIDENT_NOTIFICATIONS` shape; the Stage 8X comment and error handling style were retained where compatible. `packages/shared/src/utils/errors.ts` keeps the Stage 8X error-`code` detection and exact frozen §2.1 copy, and now also recognises the backend's `transfers are paused` text. To avoid two competing messages, `BANK_PAUSED_MESSAGE` is exported once from `errors.ts`; `BANK_INCIDENT_PAUSE_BODY`, the mobile `BANK_INCIDENT_NOTICE.en` and the integration-side tests all reference that single string. `docs/agents/STATUS.md` and `PHASE8_REPORT.md` preserve both parents' handoffs and add this note.

The live migration's stored notification body still uses the backend's shorter wording; this client uses the frozen trust-spec copy for all customer-facing `BANK_PAUSED` and incident UI strings, as directed. No migration was edited.

The real post-merge check output is appended to the Log in `docs/agents/STATUS.md` and repeated in the final handoff. Both parents' full reports are preserved verbatim below.

## Phase 8 · Fix — security timeline attention and truncation

Commit: `Phase 8 · Fix — security timeline attention and truncation` (this commit). `git merge phase-8-integration --no-edit` fast-forwarded HEAD to `0115265` (`Phase 9 · Merge — phase-9-cards-ui (carousel fix)`) before editing.

The owner screenshot showed three problems: the `Needs action` pill competed with the title and clipped it, the one-line summary reused the stored long AI text (`multi-factor authentication…`), and resolved or stale events remained actionable. `SecurityTimelineRow` now wraps the title to two lines and places status below the right-hand time as a small coloured dot plus `Action needed`. The summary always comes from `eventSummary()`, which calls the shared kind template; the stored AI text is shown only in the expanded detail.

`isEventActionable()` in `securityTimeline.ts` now requires an unresolved `open` event. Lock and protective-lock events resolved by a later unlock are history. Two-step, device, password and limit events older than 24 hours go to `Earlier`; everything resolved or expired stays in `Earlier`. Consecutive same-kind same-day events are grouped in both sections, so the attention area can show `Two-step verification updated ×2`. Group actions still target the newest open event and use the existing `confirmed_me` / `reported_not_me` RPCs.

`Mark all as reviewed` is a text button under the attention section. It opens the existing confirm sheet and, on confirmation, calls the existing per-event `confirmed_me` path for every actionable event; no backend was added. The plain `Have a question? Ask Bantay.` caption became a grouped tappable row with the Kada avatar, chevron and `Ask Bantay, Questions about your security` accessibility label, navigating to `BantayChat`.

New `securityTimeline.test.ts` covers template-only summaries, actionable vs resolved events, 24-hour expiry, later-unlock resolution and attention grouping. RNTL suites cover the new status label, grouped counts, one-row-at-a-time expansion and bulk review. 44 pt targets, `accessibilityState={{ expanded }}` and `maxFontSizeMultiplier={1.4}` remain in place.

```text
npm run typecheck  -> exit 0
npm run lint       -> ✖ 71 problems (0 errors, 71 warnings)  [3 in touched files are pre-existing]
npm run format:check -> All matched files use Prettier code style!
npx jest           -> Test Suites: 88 passed, 88 total
                      Tests:       829 passed, 829 total
                      Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 200 files (18 justified allowlist match(es)).
```

The first full Jest pass after the fixture edit showed one timing-dependent grouping failure; the device fixture was moved to a deterministic 10-minute-old timestamp and the rerun above passed.

### NOT VERIFIED — security timeline attention and truncation

- NOT VERIFIED — device, VoiceOver, Dynamic Type at 360/402/440 pt and Maestro rendering: no simulator or device run was made.
- NOT VERIFIED — hosted confirm/lock RPCs and live Bantay AI explanations: tests mock the app data layer only; no hosted call or write was made.
- NOT VERIFIED — `Mark all as reviewed` with a partially failing batch: the existing per-event path is reused; no new atomic bulk RPC exists.
- NOT VERIFIED — no push and no PR. Owner/captain reviews and merges; route to `ux-reviewer`.

## Phase 8 · Stage 8X — trust screen and incident mode UI

Commit: `Phase 8 · Stage 8X — trust screen and incident mode UI` (this commit), on top of `cfda479` (`Phase 8 · Fix — security timeline attention and truncation`). `phase-8-integration` (`0115265`) was already an ancestor; no merge was needed.

Source copy is the frozen `phase-8-bantay-chat-design` spec read with `git show ...:docs/specs/phase-8-bantay-trust-content.md`. The incident backend is **not landed in this repo**: this stage codes client-side against `get_bank_status()`, `admin_start_incident`, `admin_end_incident` and `BANK_PAUSED` using the contract from `../davao-bank-incident`, with mocks in tests. No hosted call or write was made.

### What was implemented

- `BantayProtectScreen` renders the exact intro, six sections and footer. Section bodies are ≤40 words, headings are plain, and the capstone/no-deposit-insurance footer is always visible without scrolling past the sections. No guarantees, thresholds, internal event kinds, ETAs or invented timing appear in the copy.
- New `BantayProtect` route is registered in `App.tsx`; entry rows were added to the Bantay security center and the Bantay chat info sheet, both with `getByRole`-friendly labels.
- `packages/shared/src/supabase/bankIncident.ts` adds typed read-only status and admin toggle wrappers with the RPC argument names from the backend contract; exported from the barrel. `toUserMessage()` now inspects an error `code` as well as its message and maps `BANK_PAUSED` to the exact frozen §2.1 notice.
- `apps/mobile/src/utils/incidentCopy.ts` is the single app-owned source for §1 and §2 strings. It supports both spec notification types (`bantay_bank_incident_start` / `bantay_bank_incident_end`) and backend types (`bank_incident` / `bank_incident_resolved`). The mandatory anti-scam sentence appears once per incident message, with Filipino and Cebuano forms supplied.
- One `BankIncidentProvider` reads status on mount, refreshes on focus and refreshes on caller-scoped notification INSERTs. A failing or unavailable RPC resolves to inactive, so an unverified incident notice is never shown.
- Precedence is bank incident → personal protective freeze → ordinary lock → idle. Home shows a separate `bank-incident-banner` alert with the fixed title/body/`What this means` action and disables all six tiles; Kada shows the incident bubble with `Dismiss` and `Ask Bantay` only; Inbox shows new start/end rows that route to `BantayChat` and never overwrite `bantay_protective_lock` history.
- Transfer, Pay bills, Cash out, Scheduled payments, Payment requests, QR hub and Add money all render the bank-incident money gate before any account read or money RPC. The gate has `testID="bank-incident-money-gate"`, `accessibilityRole="alert"`, `accessibilityLiveRegion="polite"`, no primary action and `Read the notice` → `BantayChat`. Add money now also has the personal-freeze gate it previously lacked.
- 44 pt touch targets, VoiceOver labels, `accessibilityState={{ expanded }}` where already used and `maxFontSizeMultiplier={1.4}` are preserved.

### Real command output

Final local checks, run from the worktree root:

```text
npm run typecheck -> exit 0
npm run lint      -> ✖ 71 problems (0 errors, 71 warnings)
npm run format:check -> All matched files use Prettier code style!
npx jest --runInBand -> Test Suites: 89 passed, 89 total
                        Tests:       840 passed, 840 total
                        Snapshots:   0 total
npm run check:copy -> PASS Copy audit clean across 204 files (18 justified allowlist match(es)).
```

A non-serial `npx jest` pass before the final rerun hit worker-contention timeouts (13 failures in 8 unrelated suites, including `fx_rates_screen`, `profile_confirmation`, `bantay_security_screen` and `bantay_chat_screen`). The same suites pass in the serial full run above and target suites also pass in isolation; no test guard was weakened.

New/updated RNTL coverage: six-section content and forbidden-phrase audit, fixed money-gate copy with no unlock action, one anti-scam sentence per incident message, `BANK_PAUSED` mapping, incident Inbox titles, no account/money RPC while the incident is active, focus refresh, Realtime notice refresh, and both new guide entry links.

### NOT VERIFIED — Stage 8X

- NOT VERIFIED — live incident mode: `get_bank_status()`, `admin_start_incident`, `admin_end_incident` and `BANK_PAUSED` are mocked until be-opencode lands the backend. No hosted call or write was made.
- NOT VERIFIED — device, VoiceOver, Dynamic Type at 360/402/440 pt, Maestro and Playwright rendering; no simulator or device run was made.
- NOT VERIFIED — §2.7 admin confirm dialogs and §3 eight curated KB answers: not in this build brief and not implemented.
- NOT VERIFIED — Filipino and Cebuano incident strings by a native speaker; owner/captain review requested before release.
- NOT VERIFIED — no push and no PR. Owner/captain reviews and merges; route to UI/UX + Security reviewers.

## Phase 8 · Fix — chat quota counts only AI answers

Worktree `/Users/ronalbert/Personal Projects/davao-bank-chat-db`, branch `phase-8-bantay-chat-db`, on top of `32ebf63 Phase 9 · Merge — phase-8-integration into phase-8-bantay-chat-db`. Commit title: `Phase 8 · Fix — chat quota counts only AI answers`.

### What changed

- Added `supabase/migrations/20261130400000_phase8_chat_quota_refund.sql` (new migration; no applied migration was edited). It sets both the singleton config values and the column defaults to `per_user_daily_cap = 200`, `per_minute_cap = 10`, `daily_global_cap = 2000`.
- Replaced `bantay_chat_check_quota(uuid)` with a kill-switch/read-only check. It no longer inserts a request row or increments daily/global counters. Disabled or missing config still fails closed.
- Replaced `bantay_chat_reserve_model_call(uuid)` with one atomic check-and-reserve for the Asia/Manila daily cap, rolling-minute cap and global daily cap. It locks the config row, returns `reservation_id`, and consumes all three counters only when a provider attempt is actually allowed. Denied reservations consume nothing.
- Added service-role-only `bantay_chat_refund_model_call(uuid, uuid)`. It is atomic, idempotent by reservation id and caller-scoped; it derives the day from the reservation timestamp, so a Manila midnight does not refund against the wrong day. Repeated and cross-user refunds return `refunded: false` without changing counters.
- Expanded `bantay_chat_messages.source` to accept the quality fix's `curated` and `card` values. This constraint was required by the already committed `8886b32` and is explicitly included here so the stored answers do not fail.
- `chatService.ts` now skips reservations entirely for fixed, guide, article and refusal answers. A model-backed caller-only lookup still reserves before reading account data. Every provider attempt is preceded by a reservation; failed HTTP/parse/timeout attempts are refunded before a permitted retry. A successful text response keeps the slot only until validation; validation failure, no-match, model refusal, missing API key and any other non-delivered-AI outcome refund it. The remaining quota in the response reflects the refund.
- Updated the service, eval and lookups Jest mocks plus PGlite checks for the new RPC contract, non-consuming checks, all three caps, atomic refund, idempotency, ACLs and the expanded source constraint.

The deployed Edge Function remains byte-identical: `git diff 32ebf63 -- supabase/functions` produced zero bytes (the merge itself was also verified against `8886b32`). No prompt file, money code, applied migration, hosted write, push, PR or `.env` read was made. The 8V stash remains untouched.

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

> npx jest --runInBand
Test Suites: 89 passed, 89 total
Tests:       902 passed, 902 total
Snapshots:   0 total
Time:        28.039 s
Ran all test suites in 4 projects.
EXIT=0

> npm run check:copy
PASS Copy audit clean across 200 files (18 justified allowlist match(es)).
EXIT=0
```

The 71 lint warnings are pre-existing (0 errors, none introduced by this fix). One parallel Jest run on the merged tree hit an unrelated `receipt_screen.test.tsx` timing failure; the clean serial run above passed with no test skipped or weakened.

Local database behaviour (`npm run test:db`, EXIT=0):

```text
✓ 8N config defaults fail closed with 200/10/2000 caps
✓ 8N quota check reports the full daily allowance without consuming it — {"reason":null,"allowed":true,"day_count":0,"minute_count":0,"quota_remaining":200}
✓ 8N curated/fallback checks never consume daily, minute or global counters — {"requests":0,"daily":0,"global":0}
✓ 8N model reservations enforce the rolling-minute cap atomically
✓ 8N each allowed reservation consumes all three counters — {"requests":2,"daily":2,"global":2}
✓ 8N refund returns the minute, daily and global slots — {"refunded":{"refunded":true,"model_calls":1,"quota_remaining":199},"counters":{"requests":1,"daily":1,"global":1}}
✓ 8N a repeated refund is a no-op
✓ 8N refund cannot undo another user reservation
✓ 8N per-user daily cap is enforced in Asia/Manila days
✓ 8N global provider cap reserves atomically before the call
✓ 8N a rejected global reservation does not increment the counter
✓ 8N refund frees a global slot for a later AI answer
✓ 8N customers cannot call quota, reservation or refund RPCs — permission denied for function bantay_chat_check_quota permission denied for function bantay_chat_reserve_model_call permission denied for function bantay_chat_refund_model_call
✓ 8N curated and card answer sources are storable — ["card","curated",null]

640 passed, 0 failed
```

An earlier PGlite run failed one check because `SELECT INTO` nulled `coalesce()` when no usage row existed; the migration now uses scalar subqueries for those counters. On the merged tree, several PGlite runs hit pre-existing 9H assertions that require freshly generated card last4 values to differ from earlier ones; random collisions caused those failures. The clean run above passed all checks with no test weakened or skipped.

### NOT VERIFIED — chat quota fix

- NOT VERIFIED — hosted migration apply, live RPC behaviour and redeploy. The live `bantay-chat` function must be deployed with this shared service version before it can call `bantay_chat_refund_model_call`.
- NOT VERIFIED — real Gemini calls, real provider failures, hosted counters, RLS proof, live SSE and live cards. All model calls in this work were mocked; no hosted query/write or `.env` read was made.
- NOT VERIFIED — device, Maestro, VoiceOver, Dynamic Type, `Show more` UI and security/AI/UI reviewer sign-off.
- NOT VERIFIED — earlier fallback-fix redeploy/log proof remains owed by captain. No push and no PR were made.

## Phase 8 · Stage 8Z — Bantay trust answers

Worktree `/Users/ronalbert/Personal Projects/davao-bank-chat-db`, branch `phase-8-bantay-chat-db`, on top of `17d4022 Phase 8 · Fix — chat quota counts only AI answers`. Commit: this commit, `Phase 8 · Stage 8Z — Bantay trust answers`. Source copy: `git show phase-8-bantay-chat-design:docs/specs/phase-8-bantay-trust-content.md` (`fd49388`).

### What changed

- Added the eight approved trust article specs `12-bank-hacked.md` through `19-play-money.md` under `docs/specs/bantay-help/`, then compiled them into `BANTAY_CHAT_ARTICLES`. Every article is version 1, has intents in English, Filipino and Cebuano, has no card, and keeps the exact approved lead/detail strings. `open_bantay` is attached only to `never-move-money` and `protective-freeze`; the other six use `[]`.
- Added `packages/shared/src/bantay/chatNotice.ts`: frozen `notice: { title, body, language }` copy from spec §2.1 for all three languages, with a strict normalizer that drops any changed or invented notice.
- `chatService.ts` now calls the caller-scoped, read-only `get_bank_status()` RPC once, lazily, from `finish()`. That is after message validation, auth, session, quota/kill-switch and any reservation gate. Error, missing/non-object data, thrown RPCs and `active !== true` all fail closed: no notice. `active === true` adds the server-owned notice in the final answer language, never appends it to `reply`, and never changes `source`, `used_steps`, `actions`, `detail`, cards or quota.
- `chat.ts` carries the optional `notice` through client normalization; `normalizeBantayChatNotice` canonicalises it to the frozen strings, so spoofed or partial notice data is dropped. The strict model parser still rejects a model-supplied `notice` key into the fixed fallback, and the frozen provider prompt contains no incident instructions.
- `BantayChatScreen.tsx` renders the notice above the answer with `accessibilityRole="alert"`, `accessibilityLiveRegion="polite"`, a `bantay-chat-incident-notice` test id, and announces the notice before the answer. Daily-limit answers keep the notice too, with the notice announced before the limit copy.
- Added `bantay_chat_trust.test.ts` for all three-language word ceilings, anti-scam copy, article actions, auth gating, caller-scoped/no-parameter status read, active/inactive/error/unavailable notice states, unchanged KB answers for the four incident topics, no incident copy in the provider payload, strict model rejection and client canonicalisation. Updated the eval helper so the status RPC is logged once and its three no-lookup cases expect exactly that read. Added two RNTL cases for notice order/announcement and for notice above a daily-limit answer.
- No migration, dependency, prompt file, money-engine code, applied migration or `supabase/functions` file was changed. `git diff 8886b32 -- supabase/functions | wc -c` produced `0`.

### Real command output

```text
npm run typecheck          EXIT=0
npm run lint               EXIT=0  ✖ 71 problems (0 errors, 71 warnings)
npm run format:check       EXIT=0  All matched files use Prettier code style!
npx jest --runInBand       EXIT=0  Test Suites: 90 passed, 90 total
                                   Tests:       917 passed, 917 total
npm run test:db            EXIT=0  640 passed, 0 failed
npm run check:copy         EXIT=0  PASS Copy audit clean across 200 files (18 justified allowlist match(es)).
git diff 8886b32 -- supabase/functions | wc -c = 0
```

Focused rerun during development:

```text
Test Suites: 6 passed, 6 total
Tests:       157 passed, 157 total
Snapshots:   0 total
Ran all test suites matching packages/shared/src/__tests__/bantay_chat_trust.test.ts|packages/shared/src/__tests__/bantay_chat_eval.test.ts|packages/shared/src/__tests__/bantay_chat_service.test.ts|packages/shared/src/__tests__/bantay_chat_helpers.test.ts|packages/shared/src/__tests__/bantay_chat_client.test.ts|apps/mobile/src/__tests__/bantay_chat_screen.test.tsx in 2 projects.
```

The 71 lint warnings are pre-existing (0 errors, none introduced by this stage). The earlier targeted run caught two test-harness issues: the eval wrapper double-logged the new status RPC, and the mobile assertion looked at the first announcement (the writing step) instead of the answer-time announcement. Both were fixed in tests; no product guard or skip was weakened.

### NOT VERIFIED — Stage 8Z

- NOT VERIFIED — no hosted query, write, config change, deploy or `.env` read. The live `get_bank_status()` RPC, admin incident control and real bank-wide money-pause enforcement are a separate captain-approved backend change; this stage only codes against that contract with mocks.
- NOT VERIFIED — real Gemini behaviour, live SSE/cards, hosted quota, RLS proof and incident notice against a hosted active status. All model and status calls were mocked.
- NOT VERIFIED — device, Maestro, VoiceOver, Dynamic Type, `Show more` UI and the incident alert rendering on a real device.
- NOT VERIFIED — security, AI and UX reviewer sign-off. No push and no PR were made.

## Phase 8 · Stage 8W — bank-wide emergency freeze (backend)

Commit: `Phase 8 · Stage 8W — bank-wide emergency freeze (backend)` (this commit), on worktree `/Users/ronalbert/Personal Projects/davao-bank-incident`, branch `phase-8-incident-mode` from `0115265`. `npm ci` was run; no `.env` read, no push, no PR, no hosted write, no deploy and no new dependency.

Implemented migration `supabase/migrations/20261202000000_bank_incident_mode.sql`:

- `public.bank_incident_state` is a true singleton (`singleton boolean primary key default true check (singleton)`) holding `active`, `started_at`, `started_by`, `reason_public` and `reason_internal`. RLS and column grants let authenticated users SELECT only `active`, `started_at` and `reason_public`; direct INSERT/UPDATE/DELETE and the internal column are denied.
- `public.assert_bank_not_paused()` raises exactly `BANK_PAUSED`. Its EXECUTE privilege is revoked from `public`, `anon`, `authenticated` and `service_role`, so clients cannot call it directly.
- `public.get_bank_status()` returns `{active, started_at, reason_public}` to any signed-in user and is revoked from anon/service_role.
- `public.admin_start_incident(p_reason_public, p_reason_internal)` and `public.admin_end_incident(p_note)` both call `public.assert_admin_aal2()`, require `auth.uid()` and `public.is_admin()`, reject empty/overlong reasons, are idempotence-guarded (duplicate start/end rejected), write one `write_audit` row, and broadcast once per active customer.
- Each toggle inserts one `security_events` row and one `notifications` row per active customer. Titles are stored in `security_events.facts` (`title`, `body`) because `notifications` has only `type` and `message`; the same titles/bodies are exported as shared constants. Start type/body are exact: `bank_incident` / `Transfers are paused` / `We've paused all transfers while we check a security issue. Your balance is safe and visible. Davao Bank will never ask you to move your money.` Resolve uses `bank_incident_resolved` / `Transfers are back on` / `Transfers are back on. You can send money again.` — the brief fixed the resolve type/title but not its body, so this minimal calm body was chosen and flagged. Internal reasons never enter customer rows.
- `security_events_kind_check` was extended with `bank_incident` and `bank_incident_resolved` (and retains the existing `protective_lock` kind).
- Guard added to `_transfer_core`, `transfer`, `transfer_by_account_number`, `withdraw`, `pay_bill`, `pay_payment_request` and `pay_demo_merchant`, before step-up or idempotent replay. Deposits/incoming credits have no guard. No crypto buy/sell RPC exists in `supabase/migrations` (only `pgcrypto` for UUIDs), so there was no crypto function to guard. Schedule-creation RPCs are intentionally not guarded because they move no money; the runner is the payment boundary.
- `run_due_scheduled_payments` checks the singleton before the loop and again at the top of every iteration. While paused it advances `next_run_date` with the existing weekly/monthly/daily rule, returns `{processed:0, succeeded:0, failed:0, skipped:N, bank_paused:true, execution_date}`, and does not write `scheduled_payment_runs` or `scheduled_payment_failed`. A `BANK_PAUSED` raised between the per-iteration check and `_transfer_core` is rescued from the failure path as described in the fix section below. Normal runs expose the real `skipped` count and `bank_paused` flag.

Shared clients: `packages/shared/src/supabase/bankIncident.ts` exports `getBankStatus`, `adminStartIncident`, `adminEndIncident`, `BankStatus`, `BankIncidentToggleResult` and the broadcast constants; it is re-exported from `packages/shared/src/index.ts`. `packages/shared/src/utils/errors.ts` maps `BANK_PAUSED` (and paused-transfer text) to `Transfers are paused while we check a security issue. Your money is safe.`

Local tests: `scripts/review/pglite-phase8-bank-incident.mjs` is imported by `scripts/review/pglite-behavior.mjs`. It checks public/private column RLS and no direct writes; customer vs aal1 staff vs aal2 staff gates; exact status projection; one pause/resolve notification, security_event and audit row per active customer; no internal-reason leak; all six customer money entry points refusing with `BANK_PAUSED` while core remains non-callable; deposits still working; runner skip/reschedule with no failed rows; duplicate start/end rejection; and a successful transfer after resolution. `packages/shared/src/__tests__/bank_incident.test.ts` and the added `errors_and_labels` case cover RPC argument names, shared constants and error mapping.

```text
npm run typecheck -> exit 0
npm run lint      -> ✖ 71 problems (0 errors, 71 warnings)  [all pre-existing; none in changed files]
npm run format:check -> All matched files use Prettier code style!
npx jest --runInBand -> Test Suites: 88 passed, 88 total
                        Tests:       829 passed, 829 total
                        Snapshots:   0 total
                        Time:        48.414 s
npm run test:db   -> 674 passed, 0 failed
```

Final `npm run test:db` tail:

```text
✓ 8W incident end writes one audit row with the closing note
✓ 8W duplicate end is rejected — No active bank incident
✓ 8W outgoing transfer works after the incident ends
✓ Reconciliation: every transfer/reversal/bill nets to zero — {"net":"2037877676","unbalanced":0,"mismatched":0}
✓ Reconciliation: account_balances == ledger sum for every account — {"net":"2037877676","unbalanced":0,"mismatched":0}

674 passed, 0 failed
```

Two intermediate `npm run test:db` runs after the final code state failed in unrelated random Phase 9 card fixtures, not in any 8W check:

```text
✗ 9K read: get_my_cards never exposes PAN or CVV; reveal still does
  [random 3-digit CVV happened to appear in the fixture JSON; 673 passed, 1 failed]
✗ 9H control: replacement issues a fresh masked card at aal2
  [random replacement last4 equalled the old last4; 673 passed, 1 failed]
```

The final run above is clean and every 8W check passed in all runs. These pre-existing card-fixture flakes were not changed.

Money-engine preservation audit (temporary PGlite script, removed after use) compared effective `pg_get_functiondef` output with and without only the new migration:

```text
_transfer_core: ONLY GUARD LINE ADDED
transfer: ONLY GUARD LINE ADDED
transfer_by_account_number: ONLY GUARD LINE ADDED
withdraw: ONLY GUARD LINE ADDED
pay_bill: ONLY GUARD LINE ADDED
pay_payment_request: ONLY GUARD LINE ADDED
pay_demo_merchant: ONLY GUARD LINE ADDED
run_due_scheduled_payments: ONLY SKIP BRANCH ADDED
```

That audit describes base commit `993c80c`. At that point the only runner diff was the `v_skipped_count` declaration, the incident skip/reschedule branch, and `'skipped', 0` / `'bank_paused', false` in the normal return. The later fix section documents the additional per-loop recheck and `BANK_PAUSED` rescue; no money-engine function other than the runner was changed by that fix.

### NOT VERIFIED — Stage 8W

- NOT VERIFIED — hosted application of `20261202000000_bank_incident_mode.sql`, live RLS, live money suites, Playwright, Maestro, device/VoiceOver and real aal2 staff toggle sessions: no hosted write or live run was made.
- NOT VERIFIED — mobile/admin UI for the incident banner, staff toggle screens, Inbox titles and Realtime reaction: this stage is backend/shared clients only. Pending fe-opencode item remains `apps/mobile/src/screens/InboxScreen.tsx` mapping `bantay_protective_lock → Bantay froze your account`; add the two new incident types when the UI stage is assigned.
- NOT VERIFIED — no push and no PR. Owner/captain reviews and merges; route this commit to Security + Backend QA.

## Phase 8 · Fix — incident mode mid-run scheduled payments

Commit: `Phase 8 · Fix — incident mode mid-run scheduled payments` (this commit), on worktree `/Users/ronalbert/Personal Projects/davao-bank-incident`, branch `phase-8-incident-mode`, on top of Stage 8W `993c80c`. The migration is still unapplied and keeps filename `20261202000000_bank_incident_mode.sql`. No `.env` read, no push, no PR, no hosted write, no deploy and no new dependency.

Backend QA High: the runner checked `bank_incident_state` only once before the loop. An incident committed mid-run let `_transfer_core` raise `BANK_PAUSED`, which the generic `when others` handler turned into a failed `scheduled_payment_runs` row, a `scheduled_payment_failed` notification and an advanced `next_run_date`.

Fix applied:

- Table creation is `create table if not exists`, and singleton seeding is `insert ... on conflict (singleton) do nothing`, so the unapplied migration is re-runnable.
- The runner re-checks `public.bank_incident_state` at the top of every loop iteration, before `v_processed_count`, the run-row insert and the idempotency key. A paused schedule is skipped with `continue`; `runs_done` and `next_run_date` remain untouched.
- The execution exception block special-cases `sqlerrm = 'BANK_PAUSED'`: it deletes the provisional `scheduled_payment_runs` row, decrements `processed`, increments `skipped`, and continues before the failure update, `scheduled_payment_failed` insert and date-advance code. Other errors retain the original failed-run behavior.
- Normal completion returns `'skipped', v_skipped_count` and `'bank_paused', v_skipped_count > 0`; the initial paused-return branch is unchanged.
- A temporary PGlite trigger fires after the first run-row insert and calls `admin_start_incident`. It verifies both the in-flight schedule (rescued by the `BANK_PAUSED` branch) and the next schedule (skipped by the loop recheck). The trigger, function and GUC are dropped and the incident is ended before reconciliation.

Final local checks, all run from the worktree root after the last code change:

```text
npm run typecheck -> exit 0
npm run lint      -> ✖ 71 problems (0 errors, 71 warnings)  [all pre-existing; none in changed files]
npm run format:check -> All matched files use Prettier code style!
npx jest --runInBand -> Test Suites: 88 passed, 88 total
                         Tests:       829 passed, 829 total
                         Snapshots:   0 total
                         Time:        154.238 s
                         Ran all test suites in 4 projects.
npm run test:db   -> 687 passed, 0 failed
```

Final `npm run test:db` tail:

```text
✓ 8W mid-run runner completes with pause skips and no failures — {"failed":0,"skipped":2,"processed":1,"succeeded":1,"bank_paused":true,"execution_date":"2026-11-26"}
✓ 8W mid-run toggle activated the incident — {"active":true,"started_at":"2026-11-26T07:01:02.162+00:00","reason_public":"Mid-run security check"}
✓ 8W mid-run toggle broadcast the pause notification once
✓ 8W mid-run schedule 1 keeps no failed run row — {"before":0,"after":0}
✓ 8W mid-run schedule 1 keeps runs_done and next_run_date unchanged — {"before":{"d":"2026-11-26","runs_done":0,"status":"active"},"after":{"d":"2026-11-26","runs_done":0,"status":"active"}}
✓ 8W mid-run schedule 2 keeps no failed run row — {"before":0,"after":0}
✓ 8W mid-run schedule 2 keeps runs_done and next_run_date unchanged — {"before":{"d":"2026-11-26","runs_done":0,"status":"active"},"after":{"d":"2026-11-26","runs_done":0,"status":"active"}}
✓ 8W mid-run pause sends no scheduled_payment_failed notification
✓ 8W mid-run pause writes no BANK_PAUSED failed run row
✓ 8W mid-run incident ended for later checks — {"active":false,"started_at":null,"reason_public":null,"notified_customers":21}
✓ Reconciliation: every transfer/reversal/bill nets to zero — {"net":"2037877676","unbalanced":0,"mismatched":0}
✓ Reconciliation: account_balances == ledger sum for every account — {"net":"2037877676","unbalanced":0,"mismatched":0}

687 passed, 0 failed
```

The `processed:1, succeeded:1` values come from another due schedule earlier in the fixture set, not from either mid-run schedule; both targeted schedules kept `runs_done: 0` and `next_run_date: 2026-11-26`.

One intermediate run of the first test draft reported `684 passed, 3 failed`: an unrelated random `9K ... never exposes PAN or CVV` card-fixture collision and two test-harness assertion issues (an over-strict `succeeded === 0` assertion, and a missing result alias on the `admin_end_incident` SELECT). The harness assertions were corrected; the final run above is clean.

### NOT VERIFIED — Phase 8 mid-run fix

- NOT VERIFIED — hosted application of the amended migration, live RLS, live money suites, Playwright, Maestro, device/VoiceOver and real aal2 staff toggle sessions: no hosted write or live run was made.
- NOT VERIFIED — mobile/admin UI for the incident banner, staff toggle screens, Inbox titles and Realtime reaction: this fix is backend migration plus its PGlite test.
- NOT VERIFIED — no push and no PR. Owner/captain reviews and merges; route this commit back to Backend QA.

## Phase 8 · Fix — chat composer above the keyboard

Commit: `Phase 8 · Fix — chat composer above the keyboard` (this commit).

Branch `phase-8-chat-keyboard` in `/Users/ronalbert/Personal Projects/davao-bank-chat-keyboard`, from `phase-8-integration` tip `9efeac6`. `npm ci` was run; `apps/mobile/.env` is a symlink to the main checkout and was never read. No new dependency was added.

### Approach and reasoning

- Chose the existing `react-native-reanimated` `useAnimatedKeyboard` path. `FeatureScreen` no longer uses `KeyboardAvoidingView`: the native stack has `headerShown: false` and the custom header lives inside the RN root, so a measured `keyboardVerticalOffset` would pad around a header the keyboard never covers.
- The sticky footer is `position: absolute; bottom: 0`; an `Animated.View` translates it by `-keyboard.height.value`, so it sits flush above the keyboard. A JS mirror of the final keyboard height lets the `ScrollView` reserve `measured footer height + keyboard height`, keeping the newest bubble visible at one and four composer lines.
- `onLayout` measures the real footer height, including the 52 pt four-line input. While the keyboard is visible, footer `paddingBottom` is `0`, eliminating the double home-indicator inset; when hidden it restores `Math.max(insets.bottom, spacing.base)`.
- The body uses `keyboardDismissMode="interactive"` and `keyboardShouldPersistTaps="handled"`. `BantayChatScreen` re-scrolls on keyboard show/hide, keyboard-height change and footer-height change, but only if the customer was already at the bottom.
- **A-08 (High, Bantay chat)** was folded into this round: the assistant bubble is now `accessible={false}` and only a visual container. Answer text, source tag, card labels, Show more/details, actions and time are separate ordered screen-reader stops. `BantayChatCards` recent-activity labels now include direction, counterparty and time, so card content is no longer omitted by a combined bubble label.

### Audit

Every `FeatureScreen` with a footer inherits the fix. Bottom-input screens: `AddMoneyScreen`, `BantayChatScreen`, `BookAppointmentScreen`, `CashOutScreen`, `ChangePasswordScreen`, `NewServiceRequestScreen`. Button-only footers using the same body/footer contract: `BranchAppointmentsScreen`, `InstallmentCalculatorScreen`, `PayBillsScreen`, `PaymentRequestsScreen`, `ReceiptScreen`, `SavingsGoalsScreen`, `ServiceRequestsScreen`, `TransferScreen`, `TwoStepSetupScreen`.

### Files

`apps/mobile/src/components/FeatureScreen.tsx`, `apps/mobile/src/screens/BantayChatScreen.tsx`, `apps/mobile/src/components/BantayChatCards.tsx`, `apps/mobile/src/__tests__/bantay_chat_screen.test.tsx`, `apps/mobile/src/__tests__/feature_screen_guard.test.tsx`, `tests/setup/mobile-setup.ts`, `docs/agents/STATUS.md`, `PHASE8_REPORT.md`.

### Real check output

```text
npm run typecheck -> exit 0 (admin, mobile, shared)
npm run format:check -> Checking formatting... All matched files use Prettier code style!
npm run lint -> ✖ 71 problems (0 errors, 71 warnings)  [all pre-existing; none in changed files]
npm run test:unit -- --runInBand ->
  Test Suites: 87 passed, 87 total
  Tests:       825 passed, 825 total
  Snapshots:   0 total
  Time:        32.03 s
npx jest --runInBand apps/mobile/src/__tests__/bantay_chat_screen.test.tsx apps/mobile/src/__tests__/feature_screen_guard.test.tsx ->
  Test Suites: 2 passed, 2 total
  Tests:       39 passed, 39 total
npm run check:copy -> PASS Copy audit clean across 200 files (18 justified allowlist match(es)).
```

An earlier parallel `npm run test:unit`, run while `npm run check:copy` was also active, had one unrelated 5 s timeout in `payee_lookup_review.test.tsx` (`1 failed, 823 passed, 824 total`). The same suite passes in isolation (`3 suites / 40 tests`) and in the serial full run above; no test or guard was weakened to make it pass.

RNTL coverage includes the interactive/handled scroll props, a 336 pt keyboard adding 336 pt to list clearance with footer safe-area padding `0`, and the A-08 ordered stops with card content exposed.

### NOT VERIFIED

- NOT VERIFIED — iPhone/Expo Go software-keyboard check (`Cmd+K`), composer position at one and four lines, Send with the keyboard open, newest-message clearance and home-indicator spacing: the owner directed that the shared simulator and Metro stay free for the owner's 8082 build. No simulator or Metro was used for verification; our 8081 process was stopped and the captain will do the device check after merge.
- NOT VERIFIED — device VoiceOver ordering and Dynamic Type for the A-08 change; static RNTL assertions only.
- NOT VERIFIED — hosted writes, live Bantay chat, push/PR and reviewer sign-off. No migration, money-engine change, dependency change, reviewer-owned file edit or `.env` content read.

### Real post-merge checks

```text
npm run typecheck  -> exit 0 (admin, mobile, shared)
npm run lint       -> ✖ 74 problems (0 errors, 74 warnings)
npm run format:check -> initially 3 unformatted files; npx prettier --write on those files, then
                        All matched files use Prettier code style!
npx jest --runInBand -> Test Suites: 94 passed, 94 total
                        Tests:       944 passed, 944 total
                        Snapshots:   0 total
npm run test:db    -> 692 passed, 0 failed
npm run check:copy -> PASS Copy audit clean across 204 files (18 justified allowlist match(es)).
```

The 74 lint warnings are the repository's pre-existing `@typescript-eslint/no-explicit-any` / unused-variable warnings; there are no errors. No test guard, migration, money rule or security check was weakened. The live-hosted migration and RPCs were not touched from this worktree.

### NOT VERIFIED — merge

- NOT VERIFIED — live incident start/end, admin aal2 toggle, hosted `BANK_PAUSED` enforcement and Realtime notifications.
- NOT VERIFIED — device, VoiceOver, Dynamic Type at 360/402/440 pt, Maestro and Playwright.
- NOT VERIFIED — native-speaker review of Filipino/Cebuano copy; UI/UX + Security reviewer sign-off.

## Phase 8 · Fix — chat a11y grouping test

Commit: `Phase 8 · Fix — chat a11y grouping test` (this commit).

### Merge and decision

- `git merge phase-8-integration --no-edit` on `phase-8-chat-keyboard` reported `Already up to date` (local integration tip `9efeac6`). The later integrated chat state is on `phase-9-a11y` (`863960a`), which already includes our keyboard merge (`168eaa1`) and the trust/incident merge (`6a163b8`). The failing test was reproduced on that later state in a temporary detached worktree.
- Per the polish spec, the original design used one combined `Bantay says: …` label. ux-reviewer-2 **A-08 (High)** supersedes that: the combined group nests buttons/cards and omits card content, so the correct behaviour is ordered, separately focusable stops. Production a11y code stays as implemented in `6b528e4` — no a11y was weakened.
- The failure was a stale test expectation: it hard-coded `CHAT_CARD_SOURCE_TAG` (`Your account data`) while the reply used `source: 'article'` with cards. After the later chat changes, `formatBantayChatSourceTag` derives the caption from `source` (card → `Your account data`, article → guide caption), so the rendered stop had a different label.
- Fix: the A-08 test now asserts the source tag is an accessible text stop whose label matches its visible text, leaving caption wording to the dedicated `formatBantayChatSourceTag` tests. All A-08 assertions for the visual-only bubble, answer text, card labels, action button and time are unchanged.

### Verification

- Targeted test passes on this branch and on `phase-9-a11y` (`863960a`) with the revised test file copied into a temporary detached worktree; that worktree was removed.
- No simulator or Metro was used.

### Real check output

```text
npx jest --runInBand ->
  Test Suites: 87 passed, 87 total
  Tests:       825 passed, 825 total
  Snapshots:   0 total
  Time:        27.864 s
npm run typecheck -> exit 0 (admin, mobile, shared)
npm run format:check -> Checking formatting... All matched files use Prettier code style!
npm run lint -> ✖ 71 problems (0 errors, 71 warnings)  [all pre-existing]
```

Files: `apps/mobile/src/__tests__/bantay_chat_screen.test.tsx`, `docs/agents/STATUS.md`, `PHASE8_REPORT.md`.

### NOT VERIFIED

- NOT VERIFIED — device VoiceOver ordering and Dynamic Type; static RNTL assertions only.
- NOT VERIFIED — no push and no PR. Owner/captain reviews and merges.

## Phase 8 · Fix — timeline and trust UI review findings

ux-reviewer rejected `cfda479`/`0b35916` on the merged worktree. This fix addresses all four findings without touching reviewer-owned files, migrations, the money engine, hosted state or the shared simulator.

### Changes

1. **HIGH — no amount bands or thresholds in UI copy.** `apps/mobile/src/utils/bantayTemplates.ts` no longer has `amountBandLabel()` or `₱` band strings. Every generated template is neutral (e.g. `A payment to •• 1234 needed extra confirmation. No money was sent until you confirmed it.`). `stripAmountBands()` removes any already-stored `under/about/over ₱…` text before it reaches the collapsed `eventSummary()` or an expanded explanation in `apps/mobile/src/utils/securityTimeline.ts`.
2. **MEDIUM — English-only app UI incident copy.** `apps/mobile/src/utils/incidentCopy.ts` now exports plain strings rather than `en/fil/ceb` objects. Callers in `BantayProtectScreen.tsx`, `HomeScreen.tsx`, `FloatingKada.tsx`, `FrozenMoneyGate.tsx` and `InboxScreen.tsx` were updated. Chat keeps language-aware copy in its own frozen service strings.
3. **MEDIUM — one bulk review action.** `BantaySecurityScreen.tsx` uses `markEventRpc()` directly for the bulk path: one `markingAllReviewed` busy state, sequential calls, no per-item toast or reload, one `load()` and one aggregate toast (`Marked N as reviewed.` or `Marked N as reviewed. M could not be marked.`). A ref prevents a second submission while busy.
4. **LOW — one accessibility string.** `SecurityTimelineRow.tsx` exports `ACTION_NEEDED_LABEL = 'Action needed'` and reuses it for the visible pill and the row's accessibility label.

### Tests

- `apps/mobile/src/__tests__/securityTimeline.test.ts`: collapsed summary with an `amount_band` fact contains no `₱`/band words; every `BANTAY_TEMPLATES` entry is band-free; stored AI explanation bands are stripped.
- `apps/mobile/src/__tests__/bantay_security_screen.test.tsx`: one reload and one toast for success; one aggregate partial-failure toast; one busy state held across sequential calls; updated `Action needed` a11y label and neutral payment copy.
- `apps/mobile/src/__tests__/security_activity_screen.test.tsx`: updated `Action needed` a11y label.
- `apps/mobile/src/__tests__/bank_incident_ui.test.tsx`: asserts app UI incident copy has no `en/fil/ceb` variants.

### Real post-fix checks

```text
npm run typecheck  -> exit 0 (admin, mobile, shared)
npm run lint       -> ✖ 74 problems (0 errors, 74 warnings)
npm run format:check -> initially 4 changed files flagged; npx prettier --write on those files, then
                        All matched files use Prettier code style!
npx jest --runInBand -> Test Suites: 94 passed, 94 total
                        Tests:       950 passed, 950 total
                        Snapshots:   0 total
npm run test:db    -> 692 passed, 0 failed
npm run check:copy -> PASS Copy audit clean across 204 files (18 justified allowlist match(es)).
```

The 74 lint warnings are unchanged, pre-existing style warnings; there are no errors. No test guard, migration, money rule or security check was weakened.

### NOT VERIFIED — fix

- NOT VERIFIED — `ux-reviewer` re-review/sign-off.
- NOT VERIFIED — device, VoiceOver, Dynamic Type at 360/402/440 pt, Maestro and Playwright.
- NOT VERIFIED — live incident start/end, admin aal2 toggle, hosted `BANK_PAUSED` enforcement and Realtime notifications.
- NOT VERIFIED — no push and no PR. Owner/captain reviews and merges.
