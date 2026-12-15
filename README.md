# Davao Bank

A mobile banking app and staff console, with **Bantay**, an AI-assisted security layer that watches for account takeover and fraud.

Davao Bank is an academic capstone project. It runs on play money (₱) and does not connect to any real bank or payment network.

![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)
![React Native 0.88](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)

---

## Contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Testing and quality checks](#testing-and-quality-checks)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)
- [Security](#security)
- [Limitations](#limitations)
- [Documentation](#documentation)
- [Author and licence](#author-and-licence)

---

## Overview

**What it is.** A customer mobile app (iOS and Android, built with Expo) and a web staff console (Next.js), both backed by Supabase. Customers hold accounts, send money, pay bills, use QR payments, manage digital cards and plan savings. Staff monitor operations, handle security cases and support requests.

**Inspiration.** The project is themed on Davao City: the brand mark is Mount Apo, the colours and patterns draw on Kadayawan, and the security assistant's mascot, Kada, is a Philippine eagle.

**Vision.** Show that a small team can build a banking app that is safe by design: every peso moves through audited server functions, and suspicious activity is caught before money leaves an account.

**Mission.**

- Keep money logic on the server: balances can never be changed from the app.
- Ask for a second factor on every outgoing payment.
- Detect risky behaviour early, explain it in plain language, and freeze accounts automatically when several warning signs appear together.
- Use AI to help people understand their security, never to move money or change an account.

---

## Screenshots

Screenshots are being collected in [`docs/screenshots/`](docs/screenshots/). Planned shots (to be added by the owner):

- Mobile: sign-in, Home, transfer review/result, Bantay security center, Bantay chat, digital card
- Staff console: dashboard, security cases, incident mode, service requests

Earlier development screenshots are in the [capstone documentation](docs/system-documentation/).

---

## Features

### Mobile app (customers)

| Area                   | What customers can do                                                                                                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts               | Savings and checking accounts, a balance card that hides amounts on request, and a "My accounts" overview                                                                                                             |
| Money movement         | Transfers between Davao Bank accounts, bill payments, cash in and cash out, scheduled and recurring payments, payment requests, QR pay and request                                                                    |
| Activity               | Searchable history with filters, receipts with reference numbers, statement export, monthly summary                                                                                                                   |
| Cards                  | A digital debit card for every account; card number, expiry and CVV shown for 30 seconds after password and authenticator confirmation; freeze, limits, card activity; Apple Wallet button (shows a licensing notice) |
| More services          | FX converter with reference rates, service requests, branch appointments, installment calculator, savings goals and a time-deposit planner                                                                            |
| Sign-in and protection | Email and password sign-in, authenticator app (TOTP) on every outgoing payment, Face ID or Touch ID app lock, privacy screen in the app switcher                                                                      |
| Bantay security center | Security timeline, alerts in the Inbox, "Lock my account", "This was me" confirmations, "How Bantay protects you"                                                                                                     |
| Bantay chat            | AI assistant that answers in English, Filipino or Cebuano, can show the customer's own balance, recent activity, spending and daily limit, and always says it is an AI                                                |

### Staff console

| Area                   | What staff can do                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Operations dashboard   | Live totals, transaction volume charts and recent activity                                   |
| Customers and accounts | Search customers, open accounts, suspend or reactivate, balance adjustments with audit       |
| Transactions           | Monitoring, filters, reversals, CSV export                                                   |
| Security cases         | Cases opened by Bantay, event timelines, notes and status, unlocking a customer              |
| Incident mode          | Pause all outgoing transfers across the bank during an incident, with a message to customers |
| Services               | Service requests and branch appointments                                                     |
| Audit log              | Every staff and system action                                                                |

Staff sign-in requires an authenticator code.

### Bantay (security)

| Layer               | How it works                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Risk engine         | Rules in the database score sign-ins and payments (new device, new payee, unusual amount, repeated failed codes)               |
| Risky-payment check | A risky payment is held until the customer confirms with password and authenticator code                                       |
| Protective freeze   | When several high-risk signals appear close together, Bantay freezes the account, notifies the customer and opens a staff case |
| Bank-wide pause     | Staff can pause all outgoing money during an incident; incoming money and balances stay available                              |
| AI explanations     | Short, plain-language explanations of each security event, generated server-side from masked facts                             |

---

## Technology stack

| Layer         | Technology                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile app    | Expo SDK 58, React Native 0.88, React 19, TypeScript, React Navigation 7, Reanimated 4, expo-local-authentication                              |
| Staff console | Next.js 16 (App Router), React 19, TypeScript, Recharts                                                                                        |
| Shared code   | `@davao-bank/shared`: types, Supabase client wrappers, formatting, user-facing error messages                                                  |
| Backend       | Supabase: Postgres with row-level security, SQL functions for all money movement, Auth with TOTP, Realtime, pg_cron, Edge Functions (Deno)     |
| AI            | Google Gemini, called only from Supabase Edge Functions (`bantay-explain`, `bantay-chat`)                                                      |
| Testing       | Jest and React Native Testing Library, PGlite database tests, live suites against Supabase, Playwright (staff console), Maestro (mobile flows) |
| Tooling       | npm workspaces, ESLint, Prettier, GitHub Actions                                                                                               |

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        M["Mobile app<br/>Expo / React Native"]
        A["Staff console<br/>Next.js"]
    end
    subgraph Supabase
        AUTH["Auth<br/>password + TOTP"]
        DB[("Postgres<br/>RLS, SQL functions,<br/>ledger, audit")]
        RT["Realtime"]
        EF["Edge Functions<br/>bantay-explain, bantay-chat,<br/>signin-signal, fx-sync"]
        CRON["pg_cron<br/>scheduled payments"]
    end
    G["Google Gemini"]
    FX["ECB reference rates"]

    M --> AUTH
    A --> AUTH
    M -- "RPC calls only for money" --> DB
    A -- "staff RPCs (aal2)" --> DB
    DB --> RT --> M
    RT --> A
    M --> EF
    EF --> DB
    EF -- "masked facts" --> G
    EF --> FX
    CRON --> DB
```

- **Money moves only through SQL functions.** Each transfer runs in one database transaction that checks the session, the authenticator step-up, the daily limit, Bantay's risk rules and the bank-wide pause, then writes double-entry ledger rows with an idempotency key.
- **Row-level security** limits every customer to their own rows; staff functions require an authenticator-verified (aal2) session.
- **AI stays on the server.** The app never holds an AI key. Edge Functions send only masked facts (for example "•• 1234", rounded amounts) and return display text; the model cannot call tools or move money.
- **Realtime** pushes security events and notifications to the app and live activity to the staff dashboard.

---

## Getting started

### Prerequisites

- Node.js 24 (the version pinned in `.nvmrc`; run `nvm use` if you use nvm). CI uses the same version.
- npm 10 or later
- A Supabase project (hosted, or local with the Supabase CLI)
- For the mobile app: the Expo Go app on a phone, or Xcode with an iOS Simulator
- Optional: Maestro for mobile flows, Playwright browsers for staff console tests

### 1. Install

```bash
git clone https://github.com/SnappyRon/davao-bank.git
cd davao-bank
npm ci
```

### 2. Configure environment

Copy the templates and fill in your own Supabase project values. Never commit real keys.

```bash
cp .env.example .env                          # scripts and tests (server-side)
cp apps/mobile/.env.example apps/mobile/.env  # mobile app (EXPO_PUBLIC_* values only)
cp apps/admin/.env.example apps/admin/.env.local  # staff console (NEXT_PUBLIC_* values only)
```

The root `.env.example` documents every variable (including server-only secrets used by scripts). The per-app templates list only the variables each app reads.

| Variable                                                             | Used by                                                            |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`          | Mobile app                                                         |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`          | Staff console                                                      |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`     | Seed script, live test suites and drill console (server-side only) |
| `SEED_PASSWORD`, `E2E_PASSWORD`                                      | Password for demo and test accounts created by the seed script     |
| `TEST_CUSTOMER_A_EMAIL`, `TEST_CUSTOMER_B_EMAIL`, `TEST_ADMIN_EMAIL` | Optional overrides for the dedicated test accounts                 |
| `ADMIN_URL`, `ADMIN_STORAGE_STATE`                                   | Optional, Playwright staff console tests                           |

Edge Function secrets (`GEMINI_API_KEY`, `FX_SYNC_SECRET`) are set on the Supabase project with `npx supabase secrets set`, not in any `.env` file. `.env.example` documents every variable and marks server-only secrets.

### 3. Set up the database

Apply the migrations in `supabase/migrations` to your project, deploy the Edge Functions in `supabase/functions`, then seed demo data:

```bash
npx supabase db push            # apply migrations to the linked project
npx supabase functions deploy   # deploy Edge Functions
npm run seed                    # demo customers, staff account, billers, cards
```

### 4. Run

```bash
npm run dev:mobile    # Expo dev server; open in Expo Go or press i for iOS Simulator
npm run dev:admin     # staff console at http://localhost:3000
```

---

## Testing and quality checks

| Command                                                                                                              | What it checks                                                        |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `npm run typecheck`                                                                                                  | TypeScript across all workspaces                                      |
| `npm run lint` / `npm run format:check`                                                                              | ESLint and Prettier                                                   |
| `npm run test:unit`                                                                                                  | Jest unit and component tests (mobile, staff console, shared)         |
| `npm run test:db`                                                                                                    | Database behaviour on an in-memory Postgres (PGlite), no network      |
| `npm run check:copy`                                                                                                 | Wording rules for user-facing text                                    |
| `npm run test:contrast`                                                                                              | Colour contrast of design tokens                                      |
| `npm run test:rls`, `test:money`, `test:admin`, `test:extras`, `test:schedules`, `test:qr`, `test:fx`, `test:bantay` | Live suites against a Supabase project, using dedicated test accounts |
| `npx playwright test`                                                                                                | Staff console end-to-end tests                                        |

GitHub Actions runs typecheck, lint, format, copy audit, unit tests and contrast checks on every push without needing any secrets.

---

## Project structure

```text
davao-bank/
├── apps/
│   ├── mobile/            # Expo React Native customer app
│   │   └── src/           # screens, components, hooks, theme tokens
│   └── admin/             # Next.js staff console
│       └── src/app/       # dashboard, cases, users, accounts, transactions, services, audit
├── packages/
│   └── shared/            # types, Supabase wrappers, formatting, error messages, Bantay helpers
├── supabase/
│   ├── migrations/        # SQL schema, RLS policies and money functions, in order
│   └── functions/         # Edge Functions: bantay-explain, bantay-chat, signin-signal, fx-sync
├── scripts/               # seed script, live test suites, database tests, Bantay drill console
├── e2e/
│   ├── admin/             # Playwright specs
│   └── mobile/            # Maestro flows
├── docs/                  # guides, security overview, specs, capstone documentation
└── .github/workflows/     # CI
```

---

## Roadmap

| Phase | Scope                                                                                                                    | Status      |
| ----- | ------------------------------------------------------------------------------------------------------------------------ | ----------- |
| 1–5   | Project setup, database and auth, core banking, staff console, bills, QR, FX rates, scheduled payments, payment requests | Complete    |
| 6     | Testing and security hardening                                                                                           | Complete    |
| 6.5   | Authenticator step-up on every payment, biometric app lock, staff two-step sign-in                                       | Complete    |
| 7     | UI/UX redesign: navigation, payment flows, accessibility, motion, wording                                                | Complete    |
| 8     | Bantay: risk engine, alerts, risky-payment checks, protective freeze, AI explanations, AI chat, bank-wide pause          | Complete    |
| 8.5   | Live operations dashboard                                                                                                | Complete    |
| 9     | More services: FX converter, service requests, branch appointments, digital cards, savings goals, installment calculator | Complete    |
| 9.5   | Crypto wallet demo on Solana devnet (test network, no real value), behind `EXPO_PUBLIC_CRYPTO_DEMO`                      | In progress |
| 10    | Release: final test runs, device checks, capstone report                                                                 | Planned     |

An investments feature was considered and left out of scope.

---

## Security

| Control                | Implementation                                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Server-side money      | All money movement runs in SQL functions; the app cannot write balances or ledger rows                                                   |
| Row-level security     | Enabled on every table; customers see only their own data                                                                                |
| Step-up authentication | Password and authenticator code before every outgoing payment; staff need an authenticator-verified session                              |
| Idempotency            | Each payment carries a unique key, so a retried request never moves money twice                                                          |
| Audit trail            | Staff and system actions are written to an audit log                                                                                     |
| Fraud response         | Risk scoring, risky-payment holds, automatic protective freeze, bank-wide pause                                                          |
| AI boundaries          | AI runs server-side only, receives masked facts, cannot call tools or move money, and has daily and per-minute limits with a kill switch |
| Secrets                | Keys live in git-ignored `.env` files and Supabase secrets (see `.env.example`); none are in the repository                              |

See [docs/SECURITY_OVERVIEW.md](docs/SECURITY_OVERVIEW.md) for details.

---

## Limitations

Davao Bank is an academic prototype, not a licensed bank.

- Balances, cash in, cash out and billers are simulated with play money. Transfers work only between Davao Bank accounts.
- There is no real payment network, deposit insurance, identity verification or anti-money-laundering monitoring.
- Apple Wallet is not connected; the button explains that it needs a licensed bank.
- FX rates are reference rates for information only.
- The crypto wallet (Phase 9.5) uses a test network and has no real value.
- Production use would need independent security testing, monitoring, disaster recovery and compliance review.

The full list is in [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

---

## Documentation

| Document                                           | Contents                                |
| -------------------------------------------------- | --------------------------------------- |
| [User guide](docs/USER_GUIDE.md)                   | Customer features, step by step         |
| [Admin guide](docs/ADMIN_GUIDE.md)                 | Staff console workflows                 |
| [Security overview](docs/SECURITY_OVERVIEW.md)     | How money and data are protected        |
| [Limitations](docs/LIMITATIONS.md)                 | Prototype boundaries                    |
| [System documentation](docs/system-documentation/) | Capstone documentation and defense pack |
| [Specs](docs/specs/)                               | Feature specifications                  |

---

## Author and licence

Built by **Ron Albert Ancheta** ([@SnappyRon](https://github.com/SnappyRon)) as an academic capstone project.

Copyright (c) 2026 Ron Albert Ancheta. All rights reserved. This repository is published for academic assessment and portfolio review only; see [LICENSE](LICENSE). See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.
