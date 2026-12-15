# Security policy

Davao Bank is an academic capstone prototype that uses play money. It is not a licensed bank and holds no real funds. Security still matters here: the project is built to demonstrate safe practices, and reports help improve it.

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** button on the repository's Security tab (private GitHub security advisory). Do not open a public issue for a vulnerability.

Include:

- what you found and where (file, endpoint or screen);
- steps to reproduce;
- the impact you expect.

Do not access, change or delete other people's data while testing, and do not run load or denial-of-service tests against the hosted Supabase project.

## Supported versions

| Branch                 | Supported                      |
| ---------------------- | ------------------------------ |
| `main`                 | Yes (current capstone release) |
| other branches / forks | No                             |

## Scope

| In scope                                                      | Out of scope                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------------- |
| Row-level security and SQL functions in `supabase/migrations` | Third-party services (Supabase, Google Gemini, Expo) themselves |
| Edge Functions in `supabase/functions`                        | Social engineering                                              |
| Mobile app and staff console code                             | Findings that need a rooted or jailbroken device                |
| Secrets accidentally committed to the repository              | Volume-based denial of service                                  |

## How the project protects data

- Money moves only through SQL functions; the apps cannot write balances or ledger rows.
- Row-level security is enabled on every table.
- Every outgoing payment needs the account password and an authenticator code; staff functions need an authenticator-verified session.
- Secrets are kept in git-ignored `.env` files and Supabase secrets. CI runs a gitleaks scan on every push.
- AI features run server-side, receive masked data only, and cannot move money.

More detail: [docs/SECURITY_OVERVIEW.md](docs/SECURITY_OVERVIEW.md) and [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Known dependency advisories

Audited on 2026-12-16 (`npm audit`). These affect development/test tooling only (Expo/Metro/React Native dev server and build tooling); they are not shipped in the mobile app bundle or the staff console runtime. No non-breaking fix is available without moving the upstream Expo/React Native toolchain.

| Severity | Package                 | Scope                                                              | Status                                                                                                      |
| -------- | ----------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Critical | `cross-spawn`           | dev/test tooling (Windows-only ReDoS / command-injection advisory) | No non-breaking override applied; dev tooling only, tracked for upstream Expo/React Native toolchain update |
| High     | `ws`                    | dev/test tooling (Metro/Expo dev server)                           | No non-breaking override applied; dev tooling only, tracked for upstream toolchain update                   |
| Moderate | ~35 transitive packages | dev/test tooling                                                   | Dev tooling only; tracked for upstream toolchain update                                                     |

## Known issues

- **Demo password in early history.** A demo-account password was committed in early development (October 2026). It has been removed from the current files; the owner rotates it rather than rewriting history. Never reuse a password from this repository's history.
