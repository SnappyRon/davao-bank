# Changelog

Development happens in phases. Each phase was reviewed (security, UI/UX, code quality) before merging. Detailed reports are in the `PHASE*_REPORT.md` files at the repository root.

## Unreleased

- Phase 9.5 crypto wallet demo on Solana devnet (test network, no real value), in review on its own branch.
- Release checks (Phase 10).

## Phase 9 — More services

- More services hub, FX converter with reference rates, service requests, branch appointments, installment calculator.
- Savings goals and a time-deposit planner.
- Digital debit card for every account, with a 30-second secure reveal of the card details, freeze, limits and card activity; Apple Wallet button with a licensing notice.
- Staff pages for service requests and appointments.
- Accessibility pass on the new screens; user, admin and security guides.

## Phase 8.5 — Operations dashboard

- Live staff dashboard with totals, charts and recent activity, backed by read-only analytics functions.

## Phase 8 — Bantay security

- Rules-based risk engine for sign-ins and payments; risky payments held until the customer confirms.
- Security timeline, Inbox alerts, "Lock my account" and staff security cases.
- Automatic protective freeze when several high-risk signals appear together.
- Bank-wide incident mode that pauses all outgoing money, with a staff switch.
- AI explanations of security events and Bantay chat (English, Filipino, Cebuano), server-side with masked data and usage limits.
- Interactive Kada mascot and a drill console for testing Bantay against test accounts.

## Phase 7 — UI/UX refinement

- New navigation with a floating tab bar and full-screen flows; redesigned Home, lists, Profile and receipts.
- One sequence for every money flow (input, review, authorize, processing, result).
- Accessibility, responsive layouts, motion, consistent wording and a copy audit in CI.
- My accounts overview and Activity filters; staff console polish.

## Phase 6.5 — Strong authentication

- Authenticator (TOTP) step-up on every outgoing payment, enforced on the server.
- Face ID or Touch ID app lock; two-step sign-in for staff.

## Phase 6 — Testing and security hardening

- Live test suites for security rules, money, staff actions, schedules, QR and FX.
- Device fixes, privacy screen and offline handling.

## Phases 1–5 — Foundations

- Monorepo setup, database schema with row-level security, email sign-in.
- Accounts, transfers and transaction history with a double-entry ledger.
- Staff console: customers, accounts, transactions, reversals, audit log.
- Bill payments, QR payments and requests, FX rates, scheduled payments, saved recipients.
