# S2 — Accounts and Server Progress

## 1. Goal

Add learner accounts and make PostgreSQL server progress the canonical, cross-device record while importing validated guest lesson completions additively and exactly once.

## 2. In scope / out of scope

**In scope:** email/password accounts through Better Auth, the approved first OAuth provider, email verification, password reset, localized profile and saved locale, account deletion, user data export, server-side lesson completion, and one-time import of valid guest lesson-completion IDs with a visible import summary. Add rate limiting, CSRF protection, ownership authorization, and localized email flows.

**Out of scope:** quiz attempts/scores, certificates, leaderboard/forum/feedback, importing local quiz data, and any production data deletion or production release without owner approval. Account UI must not expose content or tables owned by other modules.

## 3. Acceptance criteria

- **Given** a visitor signs up with valid credentials, **when** verification completes, **then** the account is usable, its saved locale is respected, and verification/reset messages use that locale.
- **Given** a user signs out and later signs in on another device, **when** they open progress in `en` or `vi`, **then** server completion is present and remains associated with locale-neutral lesson IDs.
- **Given** a guest has local completed lesson IDs and signs up/signs in, **when** import is submitted, **then** the server validates IDs against allowed content, merges valid completions additively once, never overwrites a server completion, and returns a localized summary of accepted, already complete, and rejected/unknown IDs.
- **Given** an imported ID belongs only to a test fixture or an unpublished draft book, **when** progress import is validated in a production build, **then** it is rejected as unavailable and cannot create server progress until that book is published through its approved slice.
- **Given** an import is repeated, **when** it is submitted again, **then** it has no duplicate effect and does not modify quiz scores or attempts; client-provided scores/attempts are rejected or ignored by the explicit schema, never imported.
- **Given** user A knows user B's resource identifiers, **when** A reads, updates, exports, or deletes progress/account resources, **then** access is denied and B's data is unchanged.
- **Given** unauthenticated or cross-site requests invoke write operations, **when** the server receives them, **then** it rejects them consistently; signup, signin, verification, reset, and other sensitive routes enforce configured rate limits.
- **Given** a user requests deletion or export, **when** ownership and verification requirements pass, **then** export is limited to that user's data and deletion follows the approved soft-delete and hard-delete path without exposing another user's records.

## 4. Data changes

- Identity owns account/auth tables according to the Better Auth schema and migrations. Learning owns locale-neutral lesson completion rows keyed to the authenticated user and lesson ID, with foreign keys/unique constraints and indexes for common user/book lookups.
- Store saved profile locale (`en` or `vi`) and deletion state. Use `deleted_at` soft deletion plus the controlled account hard-delete path required by policy.
- Persist an idempotent guest-import marker/record per account or equivalent transactional mechanism so completion import is exactly once. Open a transaction for import and completion writes.
- The identity module owns identity tables; learning owns progress tables. No other module queries these tables directly.

## 5. Routes/APIs, authorization, and rate limits

- Locale-prefixed signup, signin, verify-email, reset-password, profile, export, and deletion routes use Better Auth-supported flows and localized UI/email.
- Learner progress read/write routes derive `user_id` only from the session. Import accepts only a Zod-validated list of locale-neutral completion IDs and an idempotency/import marker; it does not accept user ID or quiz data.
- Every write requires authentication where applicable, `can(user, action, resource)` authorization, CSRF protection, and a route-specific rate limit. Set and document exact limits/window/provider parameters before implementation; none are guessed in this design.
- Configure GitHub as the selected first OAuth provider using current official documentation and the G0.4-verified integration. Do not add an unapproved provider or dependency.

## 6. Security risks and mitigations

- IDOR: every user query filters by session user ID; tests attempt cross-account reads and writes for progress, profile, export, and deletion.
- Brute force/account takeover: use Better Auth; add rate limits and generic public responses; secure verification/reset tokens and cookies using supported library behavior; redact secrets and identifiers from logs.
- CSRF: require framework-supported CSRF protection/origin checks on writes and test cross-site rejection.
- Import poisoning: accept only completion IDs from the known content set, apply idempotently in a transaction, and never trust localStorage scores/attempts.
- Data privacy: export only authenticated user's data; log only redacted audit-relevant events; deletion behavior must cover dependent data per approved retention policy.

## 7. i18n impact

All routes remain prefixed. Profile locale controls localized emails and account notices; locale switching changes presentation but not locale-neutral progress identity. Catalog parity and ICU formatting checks apply. Imported local records retain no inferred language or client score.

## 8. Test plan

- Unit: progress import validation, additive merge, idempotency semantics, deleted-account rules, and authorization policy.
- Integration with real PostgreSQL: migrations, transaction rollback, unique constraints, account/progress ownership, concurrent/repeated imports, and deletion/export scoping.
- E2E in `en` and `vi`: use test-only content fixtures to exercise signup, verification, add completion, sign out/in, cross-device-equivalent server progress, import summary, reset flow, profile locale/email localization, export, and deletion confirmation. Fixtures and the test harness are absent from production; Database learner routes remain unavailable until the S3 publication gate.
- Security tests: user A cannot read/write user B's progress; unauthenticated writes, CSRF, auth rate limits, generic errors, cookie attributes, and log redaction.
- Run applicable lint, typecheck, tests, boundary check, content/i18n validation, and build. Record actual commands/output after G0.4 chooses them.

## 9. Deploy and rollback

Deploy via approved staging pipeline after reviewed additive migrations and verified auth/email configuration. Back up before schema changes and exercise rollback against the previous image. Do not drop/rename columns or reverse data destructively. Production credentials, OAuth secrets, mail credentials, and production release require owner authorization; staging credentials must be provided through the approved secure channel.

## 10. Open questions

- GitHub is the selected first OAuth provider. Verify its current integration setup and Better Auth APIs; Resend remains the transactional-email candidate pending G0.4/S2 verification. Confirm owner-supplied domain/provider credentials at the access gate, plus exact auth rate limits, verification/reset expiry and deletion retention policy before implementation.
- Confirm account deletion's dependent-data retention and any legally required export format before implementing destructive hard deletion.
- Confirm Vietnamese email reviewer.

## 11. Definition of done

The full account lifecycle and canonical server progress work in both locales; import is validated, additive, idempotent, and summarized. User A/B isolation is demonstrated by tests. Applicable checks run green with real output, migrations and rollback are reviewed, and no secrets or production access are introduced without authorization.
