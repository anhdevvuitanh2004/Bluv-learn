# S2 — Accounts and Server Progress

## 1. Goal

Add learner accounts and make PostgreSQL server progress the canonical, cross-device record while importing validated guest lesson completions additively and exactly once.

## 2. In scope / out of scope

**In scope:** email/password accounts through Better Auth, the approved first OAuth provider, email verification, password reset, localized profile and saved locale, account deletion, user data export, server-side lesson completion, and one-time import of valid guest lesson-completion IDs with a visible import summary. Add rate limiting, CSRF protection, ownership authorization, and localized email flows.

**Out of scope:** quiz attempts/scores, certificates, leaderboard/forum/feedback, importing local quiz data, and any production data deletion or production release without owner approval. Account UI must not expose content or tables owned by other modules.

## 3. Acceptance criteria

- **Given** a visitor signs up with valid credentials, **when** verification completes, **then** the account is usable, its saved locale is respected, and verification/reset messages use that locale.
- **Given** a user signs out and later signs in on another device, **when** they open progress in `en` or `vi`, **then** server completion is present and remains associated with locale-neutral lesson IDs.
- **Given** a guest has local completed lesson IDs and signs up/signs in, **when** import is submitted, **then** the server validates IDs against allowed content, merges valid completions additively once, never overwrites a server completion, and returns localized counts for accepted, already-complete, and rejected/unknown IDs without echoing the submitted ID list.
- **Given** an imported ID belongs only to a test fixture or an unpublished draft book, **when** progress import is validated in a production build, **then** it is rejected as unavailable and cannot create server progress until that book is published through its approved slice.
- **Given** an import is repeated with the same idempotency key and payload digest, **when** it is submitted again, **then** the same persisted category counts are returned with no duplicate effect or recalculation. Reusing that key with a different digest returns localized `409 Conflict` and changes nothing; client-provided scores/attempts are rejected or ignored by the explicit schema, never imported.
- **Given** user A knows user B's resource identifiers, **when** A reads, updates, exports, or deletes progress/account resources, **then** access is denied and B's data is unchanged.
- **Given** unauthenticated or cross-site requests invoke write operations, **when** the server receives them, **then** it rejects them consistently; signup, signin, verification, reset, and other sensitive routes enforce configured rate limits.
- **Given** an already linked GitHub account has a locally verified user, **when** its OAuth callback receives a fresh selected GitHub email marked unverified, **then** the provider callback rejects before account resolution and issues no session.
- **Given** a user requests export, **when** ownership requirements pass, **then** the export contains only their email, display name, preferred locale, and locale-neutral completion IDs/revision hashes/timestamps, never credentials, provider tokens, sessions, or another user's records.
- **Given** a verified user confirms deletion, **when** the request succeeds, **then** active capabilities stop, existing sessions are revoked, and no session insert can commit after the deletion transaction; a database trigger locks the user row so sign-in and deletion serialize and rejects reassignment of an existing session to another account. The original 30-day cancellation/purge deadline is recorded, and repeated requests do not extend it.
- **Given** a deleted user opens the cancellation link, **when** the confirmation page loads by GET, **then** no account state changes; only a same-origin POST with a valid single-use proof before expiry restores the active state and does not create a session. A successful local purge after expiry is terminal.
- **Given** a user's 30-day deadline has passed, **when** the local-only purge command is run, **then** a dry run is the default; applying requires an explicit confirmation and explicit `NODE_ENV=development` or `NODE_ENV=test`, refuses missing/invalid/production mode or non-local databases before querying, rechecks `account_deletion_proofs.expires_at` under the user/proof locks, and transactionally removes identity, session, verification, cancellation-proof, progress, and import-marker data. Production scheduling is not part of this local slice.

## 4. Data changes

- Identity owns account/auth tables according to the Better Auth schema and migrations. Learning owns locale-neutral lesson completion rows keyed to the authenticated user and lesson ID, with foreign keys/unique constraints and indexes for common user/book lookups.
- Store saved profile locale (`en` or `vi`) and deletion state. Use `deleted_at` soft deletion plus the controlled account hard-delete path required by policy.
- Persist an idempotent guest-import marker/record per account or equivalent transactional mechanism so completion import is exactly once. Open a transaction for import and completion writes.
- The identity module owns identity tables; learning owns progress tables. No other module queries these tables directly.

## 5. Routes/APIs, authorization, and rate limits

- Locale-prefixed signup, signin, verify-email, reset-password, profile, export, and deletion routes use Better Auth-supported flows and localized UI/email.
- Learner progress read/write routes derive `user_id` only from the session. Import accepts only a Zod-validated list of locale-neutral completion IDs and an idempotency/import marker; it does not accept user ID or quiz data.
- Lesson IDs are globally unique across all book manifests. The content validator enforces this, runtime progress resolution rejects ambiguous published IDs, and the S1 guest completion format remains the `{bookId, lessonId}` pair.
- Every write requires authentication where applicable, authorization, CSRF protection, and a route-specific rate limit. For self-owned account/progress resources, the validated server session is the principal and each database query is scoped to that session's user ID; user IDs supplied by the client are rejected or ignored. Use `can(user, action, resource)` for grant, role, or resource-specific policy decisions, rather than adding role checks to routes. The exact request/path limits, key source, trusted-address rule, shared database storage, and atomicity contract are specified in `docs/slices/S2-implementation-plan.md`; custom handlers must not bypass limits by calling `auth.api` server-side.
- Configure GitHub as the selected first OAuth provider using current official documentation and the G0.4-verified integration. Use the pinned Better Auth GitHub provider's supported `getUserInfo` callback to fetch and map fresh `/user` and `/user/emails` responses; return no user information unless the currently selected mapped email is verified. This gate runs before account resolution or session issuance on `create-user`, `link-account`, and returning `sign-in` callbacks. Keep the returning-account regression above so stored local verification cannot substitute for the current provider claim. Do not add an unapproved provider or dependency.

## 6. Security risks and mitigations

- IDOR: every user query filters by session user ID; tests attempt cross-account reads and writes for progress, profile, export, and deletion.
- Brute force/account takeover: use Better Auth; add rate limits and generic public responses; secure verification/reset tokens and cookies using supported library behavior; require verified GitHub email and disable implicit account linking; redact secrets and identifiers from logs.
- CSRF: require framework-supported CSRF protection/origin checks on writes and test cross-site rejection.
- Import poisoning: accept only completion IDs from the known content set, apply idempotently in a transaction, and never trust localStorage scores/attempts.
- Data privacy: use the S2 active-database policy of a 30-day cancellation grace followed by removal of all user-linked active identity/progress data; export the defined user-owned profile/progress fields only; log only redacted audit-relevant events. This is a local product decision, not a legal-compliance claim. Off-host backup retention and jurisdiction-specific requirements remain deployment inputs and must be resolved before production access.

## 7. i18n impact

All routes remain prefixed. Profile locale controls localized emails and account notices; locale switching changes presentation but not locale-neutral progress identity. Catalog parity and ICU formatting checks apply. Imported local records retain no inferred language or client score.

## 8. Test plan

- Unit: progress import validation, additive merge, idempotency semantics, deleted-account rules, and authorization policy.
- Integration with real PostgreSQL: migrations, transaction rollback, unique constraints, account/progress ownership, concurrent/repeated imports, and deletion/export scoping.
- E2E in `en` and `vi`: use test-only content fixtures to exercise signup, verification, add completion, sign out/in, cross-device-equivalent server progress, import summary, reset flow, profile locale/email localization, export, and deletion confirmation. Fixtures and the test harness are absent from production; Database learner routes remain unavailable until the S3 publication gate.
- Security tests: user A cannot read/write user B's progress; unauthenticated writes, CSRF, every Better Auth and custom application rate-limit boundary (including concurrent requests and the exact `/request-password-reset` route rule), generic errors, unavailable-provider direct initiation, unverified GitHub email on first-time and returning-user callbacks (including an existing locally verified account), implicit-link rejection, short/missing/default auth-secret rejection, cookie attributes, and log redaction.
- Run applicable lint, typecheck, tests, boundary check, content/i18n validation, and build. Record actual commands/output after G0.4 chooses them.

## 9. Deploy and rollback

Deploy via approved staging pipeline after reviewed additive migrations and verified auth/email configuration. Back up before schema changes and exercise rollback against the previous image. Do not drop/rename columns or reverse data destructively. Production credentials, OAuth secrets, mail credentials, and production release require owner authorization; staging credentials must be provided through the approved secure channel.

## 10. Open questions

- GitHub is the selected first OAuth provider. Recheck the pinned Better Auth API and GitHub verified-email behavior against the official sources; Resend remains a candidate, not a production commitment. Real callback and delivery checks require owner-provided credentials/domain through the approved access gate.
- The local active-database deletion/export policy and route limits are decided in ADR 0006 and the S2 implementation plan. Production backup/log retention and jurisdiction-specific obligations remain unresolved deployment inputs; do not make a legal-compliance claim.
- The independent Vietnamese email reviewer is a required pre-release gate, not a blocker to local S2 implementation; record the named reviewer before content or release sign-off.

## 11. Definition of done

The full account lifecycle and canonical server progress work in both locales; import is validated, additive, idempotent, and summarized. User A/B isolation is demonstrated by tests. Applicable checks run green with real output, migrations and rollback are reviewed, and no secrets or production access are introduced without authorization.
