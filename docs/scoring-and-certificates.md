# Scoring and certificates

## Progress and mastery

Lesson completion is an explicit learner action recorded on the server for signed-in users. Reading a lesson or achieving a quiz score does not by itself mark that lesson complete. Server progress is canonical across devices. Guest local progress may be imported additively on signup: accept explicit completed lesson IDs idempotently, never accept client attempts, answers, scores, mastery, or certificate claims, and never clear existing server progress.

Quizzes are available to signed-in users only and are graded on the server. Correct answers and grading metadata are excluded from pre-submission responses. Persist the score against the immutable content version and stable locale-neutral quiz IDs. A lesson is mastered at **70% or higher**; compare integer numerator/denominator values to avoid rounding a displayed percentage into eligibility. Empty or invalid attempts are not mastered. The attempt-limit and cooldown values are not defined here and are **[NEEDS VERIFICATION]** in the quiz slice before implementation; do not invent them.

## Certificate eligibility and issuance

Issue a platform completion certificate only when both conditions hold for the same book/content version:

1. Every lesson in that book/version is explicitly completed by the learner.
2. The book's final test score is at least **80%**.

Eligibility is a pure rule evaluated from persisted server facts. A replayed issuance request returns the existing certificate for its stable idempotency key instead of creating a duplicate. Persist the issue locale, book ID, immutable content version, issue time, and a high-entropy opaque verification secret (store only a verifier-safe representation if supported by the verified crypto API). Use a uniqueness constraint and an idempotent issuance job so concurrent/retried work cannot mint duplicates. Do not write cryptography; verify the platform API and storage design before implementation.

The certificate and verification page must clearly state that this is a **platform completion certificate**, not an accredited credential. Make no accreditation, employer recognition, or educational-credit claim.

## Public verification and privacy

The verification code must be unguessable. The public page returns only the minimum needed to validate authenticity: certificate validity/status, book title, completion/issue date, issue locale, and a display name only if the product explicitly establishes consent and the privacy design. Default to omitting name, email, internal user IDs, scores, lesson history, and audit details. Unknown codes return a not-found response without exposing whether a user exists. Apply rate limiting to verification lookups.

## Revocation and audit

Only an authorized administrator can revoke an issued certificate through the centralized `can(user, action, resource)` policy. Revocation is an explicit allowed state transition, performed transactionally with an append-only audit event containing actor ID, certificate ID, reason, and timestamp. Repeated revocation is idempotent; it does not erase the issuance record. The public verifier reports revoked/invalid status without exposing the private reason or actor. Re-issuing after revocation requires the same eligibility check and a defined policy; do not silently overwrite or reactivate the old certificate.

## Idempotency, version retention, and points

Use a stable key scoped to learner, book, and content version for issuance. Retain the referenced content version while a certificate or learner record depends on it. Certificate locale is the locale used at issue time and remains stable if the learner later changes preferences. Any correction or revocation is auditable.

Points and daily point caps are not part of the approved S0–S4 scoring rules. If a later approved scope adds them, define anti-replay semantics, timezone/day-boundary behavior, and cap before implementation. Exact point values and daily cap are **[NEEDS VERIFICATION]**; no values are currently specified or implied.

## Validation cases

The pure eligibility/scoring rules should cover just below, exactly at, and above 70%/80%; zero denominator; no lessons; one incomplete lesson; final-test score from another version; duplicate issuance; concurrent retries; revoked certificate; unknown verification code; and locale change after issuance. Tests assert externally observable eligibility and public response fields, not merely a helper's return value.
