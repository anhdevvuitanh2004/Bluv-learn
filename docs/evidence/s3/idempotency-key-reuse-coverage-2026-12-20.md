# S3 idempotency-key reuse regression evidence

**Date:** 2026-12-20. This records the additional coverage for S3 implementation-plan order #2 and ADR 0007. No application source behavior changed in this follow-up.

## Coverage added

- The unit service cases prove that an exact same-session retry replays, while a user-scoped key reused with the same answers conflicts across a different session, assessment, or content version.
- PostgreSQL integration cases prove that reuse across a new session and another assessment returns `submission_conflict`, and that publishing a second synthetic content version does not allow the same key and unchanged answer set to create another attempt. Attempt counts remain unchanged after the conflicts.
- The authenticated route E2E accepts a submission, confirms an exact retry returns HTTP 200 with `outcome: replayed`, then confirms reuse from a new session and another assessment returns HTTP 409 with `{ "error": "submission_conflict" }`.
- A clean-context read-only rereview found no remaining findings in these regressions or their source mapping. The reviewer ran no tests or runtime commands.

## Verification

- With Node.js 24.24.0 and pnpm 12.28.0, `pnpm test` passed 58 Vitest files/455 tests and 37 Node tests.
- `pnpm test:e2e:s3-quiz` passed 6/6. The fixture runner used synthetic accounts and its private PostgreSQL 17.4 cluster; it logged that the app stopped and the temporary database cluster was offline. The fixture root was removed and ports 3210/3215 had no listeners afterward. Existing S1 ports were not touched.
- `pnpm test:integration` passed 8 files/48 tests on PostgreSQL 18.7. The server ran in the existing dedicated Docker container with `network=none`, no published ports, and a private Unix socket. The integration runner used the ADR-pinned Node.js 24.24.0 image and pnpm 12.28.0 in a separate `network=none` container sharing only that socket. `inet_server_addr()` returned null. Afterward, counts for synthetic books, translations, content versions, quiz attempts, sessions, answers, lesson progress, mastery, and users were all zero; the one-off test database and temporary Node/corepack volumes were then removed. The dedicated PostgreSQL container was left running; only the temporary test database was created and dropped.
- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and `pnpm check:architecture` passed. Lint reported one existing `@next/next/no-sync-scripts` warning at `src/components/theme-bootstrap.tsx:13` and no errors.
- The S3 development server continued to print `Error: aborted` / `ECONNRESET` during locale Flight navigation. This run does not claim clean console output.

No production credentials, real email, external OAuth, production data, or deployment were used. Database content remains synthetic. Human editorial/security/legal review and publication/release gates remain separate.
