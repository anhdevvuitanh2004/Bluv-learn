# ADR 0007: Versioned content and reproducible assessment attempts

- Date: 2026-12-15
- Status: Accepted by Quản lý for the owner-authorized local S3 slice.

## Context

S3 needs to synchronize authored content into immutable versions and reuse one quiz/final-test engine without exposing answer keys before grading. The slice leaves route names, retry behavior, and the stored shuffle representation to implementation. It also requires atomic per-user limits, idempotent retries, locale-neutral grading, and a strict separation between mastery and explicit lesson completion.

The Database curriculum already pins its local SQL labs to PostgreSQL 18.7. The PostgreSQL versioning table lists 19.0 as the current major and 18.7 as the current PostgreSQL 18 minor; this decision retains 18.7 because that is the repository's established reproducible stack and the version explicitly chosen for the lesson curriculum, not because it is the newest major ([PostgreSQL Versioning Policy](https://www.postgresql.org/support/versioning/)).

## Decision

1. Content files remain the authoring source. Sync validates them, computes a deterministic hash over a canonical locale-neutral content/version projection and its translations, and inserts an immutable version only when that hash changes. Existing versions remain available while progress, mastery, attempts, or certificates reference them. The Database manifest stays `draft` until the quality and independent Vietnamese editorial gates pass.
2. Content owns synchronized books, translations, lessons, assessment definitions, and immutable content versions. Quiz owns attempt sessions, submitted attempts, answer snapshots, and history. Learning owns mastery and explicit completion. Quiz calls the public learning API inside the grading transaction; it does not write learning tables directly.
3. `POST /{locale}/api/assessments/{assessmentId}/sessions` creates or resumes a server-side presentation session for the current published version. It stores the question/option shuffle so a presentation can be reproduced. There is at most one ready session per user/assessment/version; repeated starts resume it. The 30-day inactivity cleanup is session retention, not a quiz timer: the final test has no countdown or exam deadline, and an expired unsubmitted session can be started again without consuming an attempt. The session is not a submitted attempt and is not counted in attempt history. Submissions are accepted at `POST /{locale}/api/assessment-sessions/{sessionId}/submit`; history is `GET /{locale}/api/assessments/{assessmentId}/history`.
4. The server generates shuffle permutations using the platform cryptographic random source and stores the permutations in the session. The request submits only stable question and option IDs. Correctness is calculated from the immutable server version, never from client order or score.
5. A submission uses a validated UUID idempotency key unique per user and a digest of canonical answer selections. A retry replays the committed result only when the stored attempt also matches the same session ID, assessment kind and ID, and immutable content version; changing any part of that identity tuple or the answer digest returns 409 without revealing the stored result. Reusing a consumed session cannot create another attempt. Session, limit check, attempt, and mastery update are handled atomically. Tests cover a same-request replay and key reuse across a different session, assessment, or version.
6. Serialize accepted submissions by `(user_id, assessment_id, content_version_id)`. The five accepted submissions in a rolling 24 hours and 60-second cooldown are checked against server timestamps inside the transaction. Rejections create no attempt. The display locale does not affect counters, scoring, IDs, or version selection.
7. Learning persists version-scoped mastery in `lesson_mastery`, keyed by `(user_id, lesson_id, content_version_id)`, with score numerator/denominator, mastery time, and a reference to the first qualifying lesson-quiz attempt. The grading transaction validates the attempt's user, lesson, and immutable version and persists mastery when `score_numerator * 100 >= score_denominator * 70`. Later retakes cannot revoke or replace that record. Mastery is distinct from `lesson_progress`; neither the first pass nor any later retake implicitly completes a lesson. The final test is the same assessment engine with 20 untimed questions, balanced across all ten Database lessons, at least 30% scenario items, and a 16/20 pass threshold.
8. Every assessment response uses a public DTO allowlist. Before grading, the response and rendered artifacts contain no correct option IDs, explanations, grading data, or mastery results. The transaction commits before the result response reveals correctness and explanations.
9. Add route-level fixed-window budgets through the Identity facade, in addition to the submission policy: session start is 10/account/60 seconds; submit is 10/account/60 seconds; history is 120/account/60 seconds. These locale-neutral route keys are exact-tested in the limiter unit suite. Submission remains separately capped at five accepted attempts per assessment/version in 24 hours with the 60-second cooldown.
10. S3 adds a nullable `lesson_progress.content_version_id` without deleting existing completions. Backfill only rows whose stored `content_revision_hash` matches exactly one synchronized lesson version. A zero-match or ambiguous row remains null and visible as legacy progress; it cannot qualify for an S4 certificate until explicitly completed against a current immutable version. Never infer a content version from time or mutate the stored revision hash.

## Consequences

- Locale switching changes translated prompt/explanation text only; it cannot reset or duplicate attempts.
- A stored session permutation and content version make a started attempt reproducible if the authored source later changes.
- `lesson_mastery` preserves the first qualifying attempt for each user, lesson, and immutable content version; attempt grading and mastery persistence commit or roll back together, and explicit lesson completion remains separate.
- A dedicated quiz-owned `quiz_attempt_sessions` table stores the user, assessment, immutable version, question order, per-question option order, lifecycle state, and inactivity timestamps. Start-request rate limiting plus one-ready-session uniqueness bounds session growth; expired session data is cleaned in bounded batches.
- Session rows need expiry and bounded cleanup. An expired or consumed session cannot be submitted.
- The user-scoped idempotency key prevents network retries from duplicating attempts; replay is exact to the stored session, assessment, immutable version, and answer digest, while changed identity or answer input returns a non-disclosing conflict.
- The S2 progress backfill deliberately leaves zero-match and ambiguous old completion rows unversioned, preserving visible progress without granting a version-specific certificate.
- Content publishing requires complete validation and the named independent Vietnamese editor's recorded sign-off; local S3 work can continue with isolated synthetic published fixtures.
- The saved S1 PostgreSQL 17.12 SQL transcript remains historical. S3 refreshes its current walkthrough and output against PostgreSQL 18.7 before Database publication.

## Source verification

- PostgreSQL 18.7 release notes and current version table were checked on 2026-12-15: [18.7 release notes](https://www.postgresql.org/docs/release/18.7/) and [supported PostgreSQL versions](https://www.postgresql.org/support/versioning/).
- The Database lesson source mapping and claim limits are recorded in [S3 Database source research](../content/research/database-source-research-2026-12-14.md). PostgreSQL lesson claims use versioned `/18/` docs rather than `/current/` so the tested major is explicit.
