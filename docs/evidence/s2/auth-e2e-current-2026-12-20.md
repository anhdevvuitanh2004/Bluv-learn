# S2 current authentication and account E2E evidence

- Date: 2026-12-20 (Asia/Ho_Chi_Minh).
- Worktree: `/Users/tb/orca/workspaces/Bluv-learn/s0-implementation`, `HEAD` `4d34a6e07e0a0f9261a5c59973cda8c319adb98b`; the worktree was dirty during this run.
- Runtime: Node.js `v24.24.0`, pnpm `12.28.0`, Playwright from the pinned lockfile.
- Command: `pnpm test:e2e:s2-auth --reporter=line`.
- Result: `47 passed (2.7m)`.

The isolated runner used only the allowlisted `s1-fixture-book`, synthetic accounts, and captured fixture email. Its PostgreSQL 17.4 cluster used a private Unix socket with TCP listening disabled. Coverage included EN/VI signup, captured verification, sign-in, resend and password reset; localized profile and server progress; guest progress import/export; exact route limits, `Retry-After` parsing and fallback feedback; CSRF and content-type rejection; two-account profile/progress/export/deletion isolation; cancellation proof behavior; and the disabled GitHub-provider path.

The runner reported `server stopped` and `Stopped isolated PostgreSQL for S2 auth and confirmed its temporary cluster is offline.` A post-run check confirmed `/private/tmp/bluv-s2-auth-eOOzI7` was removed and no listener remained on ports 3210–3215. The fixture log filter redacted verification/reset tokens in displayed request paths.

The run emitted the known React pre-mount state-update warning in the localized progress GET-429 tests and expected unavailable-provider logging for disabled GitHub sign-in; those tests passed. Console cleanliness is not claimed. No real email, OAuth credentials, production data, deployment, or production access was used.
