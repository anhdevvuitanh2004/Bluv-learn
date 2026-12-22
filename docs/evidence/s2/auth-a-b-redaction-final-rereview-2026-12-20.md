# S2 A/B deletion and log-redaction final rereview

- **Reviewer:** `s2_final_clean_rereview`, an AI code-review agent (Codex), in a fresh read-only context.
- **Date:** 2026-12-20.
- **Disposition:** **No findings** in the reviewed fixes.
- **Scope:** Static review of the A/B deletion assertions in `tests/e2e/s2-auth.spec.ts`; stream redaction and final flush handling in `scripts/s2-auth-log-redaction.mjs`, `scripts/run-s2-auth-fixture-app.mjs`, and `scripts/tests/s2-auth-log-redaction.test.mjs`; test wiring in `package.json` and `.github/workflows/ci.yml`; and the associated evidence in `docs/status.md`.

## Findings

None.

The A/B E2E creates separate browser contexts and sessions for A and B, seeds B with a profile preference and completed lesson, and captures B's account export before deletion. It first rejects a body-supplied B `userId` despite `confirmation: true`. It then sends valid confirmation with B's email as a forged query selector. The response is scheduled; A's export endpoint subsequently returns 401, while B's export endpoint remains authorized and returns the exact pre-deletion export. B's progress endpoint remains authorized and reports the lesson complete. These assertions cover A's own scheduled-deletion/session-revocation state and B's account data, active session, and progress. See `tests/e2e/s2-auth.spec.ts:1147-1253`.

The redaction transform decodes UTF-8 across chunks, redacts sensitive query values and the password-reset path token, emits a final unterminated line from `_flush`, and pipes to shared process stdout/stderr with `end: false`. The tests cover split query-token chunks, other credential query values with surrounding diagnostic text, reset-path credentials, and the final unterminated line while asserting the destination remains writable. The fixture runner applies the transform to both Next child output streams. See `scripts/s2-auth-log-redaction.mjs:1-38`, `scripts/tests/s2-auth-log-redaction.test.mjs:13-81`, and `scripts/run-s2-auth-fixture-app.mjs:616-630`.

CI runs the redaction regression: the package's main `test` script includes `scripts/tests/s2-auth-log-redaction.test.mjs`, and the CI checks job invokes `pnpm test`. The separately named S2 Playwright command is not invoked directly by this workflow; the default Playwright config ignores `s2-auth.spec.ts`. Accordingly, the A/B E2E results below are treated as local evidence recorded in status, not as CI evidence.

## Recorded runtime evidence and limits

`docs/status.md` records that the focused redaction command passed 4/4, the main test command passed 58 Vitest files/457 tests and 41 Node tests, the focused forged export/deletion E2E passed 1/1, and the full S2 E2E passed 47/47. It also records fixture teardown. These are status-file claims only: this rereview did not run tests or independently verify runtime, browser, database, service, teardown, or CI results.

This was a bounded static review of the named behaviors and wiring. It does not review the full server-side deletion implementation or establish production behavior. This AI rereview is not human security review, owner approval, or production acceptance.
