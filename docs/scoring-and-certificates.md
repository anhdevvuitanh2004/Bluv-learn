# Scoring and certificates

## Progress and mastery

Lesson completion is an explicit learner action recorded on the server for signed-in users. Reading a lesson or achieving a quiz score does not by itself mark that lesson complete. Server progress is canonical across devices. Guest local progress may be imported additively on signup: accept explicit completed lesson IDs idempotently, never accept client attempts, answers, scores, mastery, or certificate claims, and never clear existing server progress.

Quizzes are available to signed-in users only and are graded on the server. Correct answers and grading metadata are excluded from pre-submission responses. Persist the score against the immutable content version and stable locale-neutral quiz IDs. A lesson is mastered at **70% or higher**; compare integer numerator/denominator values to avoid rounding a displayed percentage into eligibility. Empty or invalid attempts are not mastered. Each quiz allows five submissions in a rolling 24-hour window with a 60-second cooldown between submissions. Enforce the window atomically on the server and show remaining attempts and the next eligible time. These are approved product rules, not externally sourced limits.

## Book final-test contract

Each launch book has one separate, untimed final test for each immutable content version. S3 owns the reusable server-side assessment engine and the Database test; S3a authors Testing's test; S3b authors Working with AI agents' test. Store each locale's test at `content/books/<slug>/<locale>/final-test.json`, using the quiz content schema and stable, locale-neutral assessment/question/option IDs.

Each final test has exactly 20 questions, represents every lesson in its book with question counts differing by at most one, and contains at least 30% scenario questions. Every question has four options, exactly one correct option by stable ID, and an explanation for the correct and each incorrect option. English and Vietnamese tests must agree on assessment, question, option, and correct-option IDs. Shuffle questions and options per attempt, grade by ID on the server, and reveal correctness/explanations only after submission. Apply five submissions per assessment and immutable book version in a rolling 24-hour window and a 60-second cooldown; locale does not create a separate attempt bucket. A score of **16/20** passes the 80% threshold.

Persist each final-test attempt with its immutable content version. Certificate eligibility requires every lesson to be explicitly complete on that same version and at least one submitted final-test attempt for that version with a score of 16/20 or better. Use the first qualifying attempt as the certificate's immutable `final_test_attempt_id`. Per-lesson quiz mastery is not required for certification.

## Certificate eligibility and issuance

Issue a platform completion certificate only when both conditions hold for the same book/content version:

1. Every lesson in that book/version is explicitly completed by the learner.
2. The book's final test attempt is at least **16/20 (80%)**.

Eligibility is a pure rule evaluated from persisted server facts. A replayed issuance request returns the existing certificate for its stable idempotency key instead of creating a duplicate. Persist the issue locale, book ID, immutable content version, issue time, and a high-entropy opaque verification secret (store only a verifier-safe representation if supported by the verified crypto API). Use a uniqueness constraint and an idempotent issuance job so concurrent/retried work cannot mint duplicates. Do not write cryptography; verify the platform API and storage design before implementation.

The certificate and verification page must clearly state that this is a **platform completion certificate**, not an accredited credential. Make no accreditation, employer recognition, or educational-credit claim.

## Public verification and privacy

The verification code must be unguessable. The issue flow records a learner-selected certificate display name and asks separately for explicit consent to show that name on the public verification page; consent defaults to off. Without consent, omit the name. The public page returns only certificate validity/status, book title, issue date, and the consented display name; never expose email, internal user IDs, scores, lesson history, or audit details. Unknown codes return a not-found response without exposing whether a user exists. Apply rate limiting to verification lookups.

## Revocation and audit

Only an authorized administrator can revoke an issued certificate through the centralized `can(user, action, resource)` policy. Revocation is an explicit allowed state transition, performed transactionally with an append-only audit event containing actor ID, certificate ID, reason, and timestamp. Repeated revocation is idempotent; it does not erase the issuance record. The public verifier reports revoked/invalid status without exposing the private reason or actor. Re-issuing after revocation requires the same eligibility check and a defined policy; do not silently overwrite or reactivate the old certificate.

## Idempotency, version retention, and points

Use a stable key scoped to learner, book, and content version for issuance. Retain the referenced content version while a certificate or learner record depends on it. The learner selects `en` or `vi` as the certificate issue locale at issuance, preselected from their saved locale. Store it immutably; the issued artifact and later downloads remain in that locale. Verification-page interface labels follow the route locale while clearly identifying the credential's issue locale; they never translate or replace the issued text. Any correction or revocation is auditable.

Points and daily point caps are not part of S0–S4: quiz results only determine lesson mastery and final-test eligibility, and there is no points ledger or daily points allowance. This is an explicit scope decision, not an unresolved launch value. If an approved post-feedback slice adds points or leaderboard scoring, define award events, anti-replay semantics, timezone/day boundary, and daily cap in that slice before implementation.

## Validation cases

The pure eligibility/scoring rules should cover just below, exactly at, and above 70%; final-test 15/20 fail, 16/20 pass, and 17/20 pass; zero denominator; no lessons; one incomplete lesson; lesson completion or final-test attempt from another version; duplicate issuance; concurrent retries; revoked certificate; unknown verification code; and locale change after issuance. Tests assert externally observable eligibility and public response fields, not merely a helper's return value.
