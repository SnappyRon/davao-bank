## What changed

<!-- One or two sentences. Link the phase or spec if there is one. -->

## How it was tested

- [ ] `npm run typecheck`
- [ ] `npm run lint` and `npm run format:check`
- [ ] `npm run test:unit`
- [ ] `npm run test:db` (database changes)
- [ ] Live suites or device check (describe, or write NOT VERIFIED and why)

## Checklist

- [ ] No secrets, `.env` files or real passwords in the diff
- [ ] Database changes are in a new migration; applied migrations are unchanged
- [ ] Money still moves only through SQL functions
- [ ] User-facing text follows the wording rules (sentence case, no raw IDs)
