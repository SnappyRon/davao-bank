# Contributing

Thanks for your interest in Davao Bank. This is an academic capstone project, so outside contributions are reviewed case by case. Bug reports and small fixes are welcome.

## Before you start

1. Follow [Getting started](README.md#getting-started) to install and configure the project.
2. Read [AGENTS.md](AGENTS.md). It lists the project's hard rules: no secrets in commits, all money movement through SQL functions, and never weakening a security check to make a test pass.

## Workflow

1. Create a branch from the current development branch.
2. Keep each change focused on one task.
3. Add a new migration for any database change (`supabase/migrations/YYYYMMDDhhmmss_description.sql`). Never edit a migration that has already been applied.
4. Run the checks below and make sure they pass.
5. Open a pull request using the template, and describe what you tested.

## Checks

```bash
npm run typecheck
npm run lint
npm run format:check
npm run check:copy
npm run test:unit
npm run test:db
```

Live suites (`npm run test:rls`, `test:money` and others) need a Supabase project and a configured `.env`; run them when you change database functions.

## Conventions

- **Commit titles:** `Phase <n> · <Stage/Fix/Docs> — <short description>`, for example `Phase 9 · Fix — card carousel with many accounts`.
- **User-facing text:** sentence case, no exclamation marks, no raw IDs or error messages. Map errors through `packages/shared/src/utils/errors.ts`.
- **Accessibility:** give every control an accessible role and label, keep touch targets at least 44 points, and cap amount text scaling at 1.4×.
- **Dependencies:** add only what the change needs, and pin exact versions.
- **Secrets:** never commit `.env` files, keys, tokens or passwords. Use `.env.example` for new variable names.
