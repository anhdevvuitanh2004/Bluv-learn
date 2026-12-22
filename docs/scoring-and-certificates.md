# Scoring and certificates

## Progress and mastery

Lesson completion is an explicit learner action recorded on the server for signed-in users. Reading a lesson or achieving a quiz score does not by itself mark that lesson complete. Server progress is canonical across devices. A signed-in completion is tied to one synchronized content version, and status reads use that same version. The same lesson can therefore be explicitly completed on a later book version even when its content hash is unchanged. Guest local progress may be imported additively on signup: accept explicit completed lesson IDs idempotently as unversioned history, never accept client attempts, answers, scores, mastery, or certificate claims, and never clear existing server progress. Unversioned imported/legacy rows cannot satisfy certificate eligibility.

Quizzes are available to signed-in users only and are graded on the server. Correct answers and grading metadata are excluded from pre-submission responses. Persist the score against the immutable content version and stable locale-neutral quiz IDs. A lesson is mastered at **70% or higher**; compare integer numerator/denominator values to avoid rounding a displayed percentage into eligibility. Empty or invalid attempts are not mastered. Each quiz allows five submissions in a rolling 24-hour window with a 60-second cooldown between submissions. Enforce the window atomically on the server and show remaining attempts and the next eligible time. These are approved product rules, not externally sourced limits.

## Book final-test contract

Each launch book has one separate, untimed final test for each immutable content version. S3 owns the reusable server-side assessment engine and the Database test; S3a authors Testing's test; S3b authors Working with AI agents' test. Store each locale's test at `content/books/<slug>/<locale>/final-test.json`, using the quiz content schema and stable, locale-neutral assessment/question/option IDs.

Each final test has exactly 20 questions, represents every lesson in its book with question counts differing by at most one, and contains at least 30% scenario questions. Every question has four options, exactly one correct option by stable ID, and an explanation for the correct and each incorrect option. English and Vietnamese tests must agree on assessment, question, option, and correct-option IDs. Shuffle questions and options per attempt, grade by ID on the server, and reveal correctness/explanations only after submission. Apply five submissions per assessment and immutable book version in a rolling 24-hour window and a 60-second cooldown; locale does not create a separate attempt bucket. A score of **16/20** passes the 80% threshold.

Persist each final-test attempt with its immutable content version. Certificate eligibility requires every lesson to be explicitly complete on that same version and at least one submitted final-test attempt for that version with a score of 16/20 or better. Use the first qualifying attempt as the certificate's immutable `final_test_attempt_id`. Per-lesson quiz mastery is not required for certification.

## Certificate eligibility and issuance

Issue a platform completion certificate only when both conditions hold for the same book/content version:

1. Every lesson in that book/version is explicitly completed by the learner.
2. The book's final test attempt is at least **16/20 (80%)**.

Eligibility is a pure rule evaluated from persisted server facts. A replayed issuance request returns the existing certificate for its stable learner/book/version key instead of creating a duplicate. Persist the issue locale, book ID, immutable content version, first qualifying attempt, issue time, selected display-name snapshot, and nullable public-name consent timestamp. Generate a 32-byte code with the platform crypto API, encode it as base64url, and persist only its SHA-256 hex digest; show the raw code only once in the issue response/link and never log it. Enforce both the unique verification digest and unique `(user_id, book_id, content_version_id)` key in PostgreSQL. The exact local storage and retention choice is recorded in [ADR 0008](decisions/0008-s4-certificates-and-retention.md).

An issue replay does not recover the raw code from its digest. An authenticated owner can request a fresh share link, which replaces the active digest transactionally, displays the new code once, and invalidates the previous link. This lets an owner recover from a lost first response without storing a reusable raw secret.

Consent defaults to hidden. Withdrawal clears only the consent timestamp, leaves certificate validity and revocation fields unchanged, and appends `public_name_consent_withdrawn`. Every server read checks the current database consent. Name-bearing cache entries share a certificate-scoped tag; withdrawal expires that tag immediately with the installed Next.js route-handler API and does not return success until invalidation completes. Name-bearing responses use `no-store`; copies already downloaded or shared outside the platform cannot be recalled.

The certificate-owned `certificate_admin_grants` table is limited to two identity slots. A single server-side `can(user, action, resource)` policy checks the authenticated session and a grant loaded from that table; learner request fields cannot provide an actor or role. Local Privacy/Terms/About copy states only verified product behavior; unresolved jurisdiction-specific claims stay marked `[NEEDS VERIFICATION]` and are not presented as legal approval.

The certificate and verification page must clearly state that this is a **platform completion certificate**, not an accredited credential. Make no accreditation, employer recognition, or educational-credit claim.

## Public verification and privacy

The verification code must be unguessable. The issue flow records a learner-selected certificate display name and asks separately for explicit consent to show that name on the public verification page; consent defaults to off. Without consent, omit the name property and value. The public page returns only certificate validity/status, book title, issue date, and the consented display name; never expose email, internal user IDs, scores, lesson history, or audit details. Unknown codes return a not-found response without exposing whether a user exists. Apply rate limiting to verification lookups.

## Revocation and audit

Only an authorized administrator can revoke an issued certificate through the centralized `can(user, action, resource)` policy. Revocation is an explicit allowed state transition, performed transactionally with an append-only audit event containing actor ID, certificate ID, reason, and timestamp. Repeated revocation is idempotent; it does not erase the issuance record. The public verifier reports revoked/invalid status without exposing the private reason or actor. A revoked certificate is never reactivated or replaced for the same user/book/version; a separately eligible later content version may receive its own certificate.

## Artifact rendering

The downloaded certificate is a generated, localized SVG with fixed markup and XML-escaped learner text, no scripts, handlers, links, or external resources. Serve it as an attachment with `nosniff`, restrictive CSP, and `no-store`. The accessible localized HTML certificate and verification page are the primary readable experience. Both state that the item is a platform completion certificate, not an accredited credential. This implementation choice and the local purge behavior are specified in [ADR 0008](decisions/0008-s4-certificates-and-retention.md).

## Idempotency, version retention, and points

Use a stable key scoped to learner, book, and content version for issuance. Retain the referenced content version while a certificate or learner record depends on it. The learner selects `en` or `vi` as the certificate issue locale at issuance, preselected from their saved locale. Store it immutably; the issued artifact and later downloads remain in that locale. Verification-page interface labels follow the route locale while clearly identifying the credential's issue locale; they never translate or replace the issued text. Any correction or revocation is auditable.

Points and daily point caps are not part of S0–S4: quiz results only determine lesson mastery and final-test eligibility, and there is no points ledger or daily points allowance. This is an explicit scope decision, not an unresolved launch value. If an approved post-feedback slice adds points or leaderboard scoring, define award events, anti-replay semantics, timezone/day boundary, and daily cap in that slice before implementation.

## Validation cases

The pure eligibility/scoring rules should cover just below, exactly at, and above 70%; final-test 15/20 fail, 16/20 pass, and 17/20 pass; zero denominator; no lessons; one incomplete lesson; lesson completion or final-test attempt from another version; duplicate issuance; concurrent retries; revoked certificate; unknown verification code; and locale change after issuance. Tests assert externally observable eligibility and public response fields, not merely a helper's return value.
