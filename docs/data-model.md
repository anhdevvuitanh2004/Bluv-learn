# Data model

This is the logical schema plan for S0–S4. Exact auth-provider tables and generated column syntax depend on G0.4/S0 verification. Schema changes ship as committed migrations; do not alter an applied migration. Each table is queried only by its owning module.

## Relationships

```mermaid
erDiagram
  BOOK ||--o{ BOOK_TRANSLATION : has
  BOOK ||--o{ CONTENT_VERSION : publishes
  CONTENT_VERSION ||--o{ LESSON_VERSION : contains
  LESSON_VERSION ||--o{ LESSON_TRANSLATION : translated
  LESSON_VERSION ||--o{ QUIZ_QUESTION_VERSION : may_test
  QUIZ_QUESTION_VERSION ||--o{ QUIZ_QUESTION_TRANSLATION : translated
  QUIZ_QUESTION_VERSION ||--|{ QUIZ_OPTION_VERSION : offers
  USER ||--o{ LESSON_PROGRESS : completes
  LESSON_VERSION ||--o{ LESSON_PROGRESS : identifies
  USER ||--o{ QUIZ_ATTEMPT : takes
  CONTENT_VERSION ||--o{ QUIZ_ATTEMPT : versions
  QUIZ_ATTEMPT ||--o{ QUIZ_ATTEMPT_ANSWER : records
  QUIZ_ATTEMPT ||--o{ CERTIFICATE : qualifies
  USER ||--o{ CERTIFICATE : earns
  CONTENT_VERSION ||--o{ CERTIFICATE : validates
  CERTIFICATE ||--o{ CERTIFICATE_AUDIT_EVENT : audits
```

`USER` represents the identity module's stable user ID. Other modules may store it as a foreign key but never query identity tables directly.

## S0–S4 tables and ownership

| Table (logical) | Owner | Key fields and constraints |
| --- | --- | --- |
| `books` | content (S0) | `id` stable locale-neutral PK; unique `slug`; order, level, status; prerequisites refer to book IDs and are validated against cycles. |
| `book_translations` | content (S0) | `(book_id, locale)` PK; localized metadata and roadmap reference; FK to `books`; supported locale constraint. |
| `users` and auth tables | identity (S2) | Stable user ID; unique normalized login identifier where applicable; `deleted_at`; exact provider schema is delegated to the verified auth integration. |
| `content_versions` | content (S3; reused by S3a/S3b) | PK; `book_id`, monotonically assigned version, content hash, source revision/sync time; unique `(book_id, version)` and `(book_id, content_hash)`. Immutable after publish. |
| `lesson_versions` | content (S3; reused by S3a/S3b) | PK; `content_version_id`, stable `lesson_id`, ordering, source hash; unique `(content_version_id, lesson_id)` and `(content_version_id, order)`. |
| `lesson_translations` | content (S3; extended by S3a/S3b) | PK; `lesson_version_id`, locale, title, summary, rendered source, `source_hash`; unique `(lesson_version_id, locale)`. Locale-specific content is keyed by stable content ID/version and locale. |
| `quiz_question_versions` | content (S3; extended by S3a/S3b) | PK; `content_version_id`, stable locale-neutral `question_id`, `assessment_kind` (`lesson_quiz` or `book_final`), lesson association for lesson quizzes or book association for a final test, order, scenario flag; unique `(content_version_id, question_id)` and order within the assessment. Correctness is held server-side only. |
| `quiz_question_translations` | content (S3; extended by S3a/S3b) | PK; `question_version_id`, locale, prompt, explanation; unique `(question_version_id, locale)`. |
| `quiz_option_versions` | content (S3; extended by S3a/S3b) | PK; `question_version_id`, stable `option_id`, locale, text, correctness, explanation; unique `(question_version_id, locale, option_id)` and exactly one correct option per question+locale enforced by content validation/transactional sync. Never queried by client routes directly. |
| `lesson_progress` | learning (S2) | PK; `user_id`, stable `lesson_id`, explicit `completed_at`, nullable `mastered_at`, `updated_at`, and S2 `content_revision_hash`. S3 adds `content_version_id` and maps each recorded revision hash to its immutable version; unique `(user_id, lesson_id, content_version_id)` after backfill and index `(user_id, content_version_id, completed_at)`. No completion inferred merely from reading. |
| `progress_imports` | learning (S2) | PK; `user_id`, import idempotency key, accepted lesson IDs/version; unique `(user_id, idempotency_key)`; retain minimal import provenance. Guest completion import is additive. |
| `quiz_attempts` | quiz (S3) | PK; `user_id`, `content_version_id`, assessment kind and stable assessment ID, `book_id`, status, started/submitted timestamps, nullable expiry (book final tests are untimed), score numerator/denominator, idempotency key; unique `(user_id, idempotency_key)`; index `(user_id, assessment_id, content_version_id, submitted_at)`. Five submissions per assessment/content version per rolling 24 hours and a 60-second cooldown are server enforced, independent of locale. |
| `quiz_attempt_answers` | quiz (S3) | PK; `attempt_id`, stable `question_id`, selected `option_id`, server correctness and awarded score; unique `(attempt_id, question_id)`; do not trust client-supplied score/correctness. |
| `certificates` | certificates (S4) | PK; `user_id`, `book_id`, `content_version_id`, FK to first qualifying `final_test_attempt_id`, issue locale, selected display-name snapshot, nullable public-name consent timestamp, verification-code digest (raw code shown only at issue), issued/revoked timestamps, status; unique verification-code digest and unique idempotency key; index `(user_id, book_id, issued_at)`. Public output omits the name unless consent is recorded. Avoid public user PII. |
| `certificate_audit_events` | certificates (S4) | PK; certificate ID, actor user ID, event type, reason, timestamp; append-only; index `(certificate_id, occurred_at)`. Public verification never returns this log. |

The launch content is bilingual and covers Database (8–12 lessons), Testing (6–8), and Working with AI agents (6–8). S3 publishes Database content, lesson quizzes, the assessment engine, and Database's separate final test; S3a publishes Testing's lesson quizzes and final test; S3b publishes Working with AI agents' lesson quizzes and final test. Each final test is untimed with exactly 20 questions, covers every lesson with counts differing by at most one, has at least 30% scenario questions, and passes at 16/20. S3a and S3b reuse the content-version and quiz infrastructure from S3 and precede S4 certificate rollout. Lesson-quiz question counts remain content-specific.

Book status is a publication gate. A draft book is excluded from learner-facing catalogs, routes, and content sync. Ordinary draft validation checks every present file but permits incomplete book content. Under the S0 content-validator gate, published validation and promotion require valid metadata, every manifest-listed lesson and lesson quiz, and valid final tests in both locales. The only roadmap exception is that `en/roadmap.mdx` must be a regular, readable, nonblank file while `vi/roadmap.mdx` is optional. S3/V1 launch acceptance still requires both locale roadmaps per `docs/product.md`. S1 creates the Database book as draft; S3 may mark the release candidate published only after the required bilingual book content, both locale roadmaps, final test, content validation, and review pass, then include it in staging. Production visibility still requires an owner-approved release.

## S0–S4 state and integrity rules

- All tables have primary keys and explicit foreign keys. Add indexes for user, parent, status, and time filters used by the documented queries; avoid indexing speculative filters.
- Progress, attempts, and certificates retain locale-neutral IDs and the immutable content version. A certificate's issue locale is stored separately.
- Signed-in server progress is canonical across devices. A guest import can add explicit lesson completions idempotently; it cannot clear progress or import client quiz attempts, scores, mastery, or certificates. Once imported, clients read/write through authenticated server APIs.
- Quizzes require a signed-in user. Quiz answers are immutable attempt evidence. Grade and store correctness on the server in a transaction; pre-submission payloads contain neither correct option IDs nor grading metadata.
- Multi-row operations (content version publication, quiz grading, guest import, certificate issue/revoke) are transactional. Jobs that can retry have a unique idempotency key.
- User-linked data uses `deleted_at` for soft deletion. Hard deletion follows the account-deletion path: remove or anonymize owned personal data under a documented retention policy, preserve only records with a valid retention basis, and maintain referential integrity. Retention duration is [NEEDS VERIFICATION] and must be decided before S2 implementation. Never hard-delete production data ad hoc.
- Do not drop or rename columns without approval. Use additive migration, backfill, deploy, then a separately approved cleanup migration if needed.

## S3/S3a/S3b content sync and version retention

Repository content is the authoring source; validated sync computes a deterministic content hash and inserts a new immutable version only when content changes. It must check locale-neutral IDs, quiz option identity/correctness across locales, and the source hash rule in [Internationalization](i18n.md). Publication is blocked on stale translated hashes unless refreshed or covered by a Quản lý-approved waiver recorded in `docs/assumptions.md`. Old versions remain available while progress, attempts, or certificates refer to them; retention/pruning requires an explicit reference check and policy. Syncing does not rewrite a user's historical score or certificate.

## Later sketches only

Leaderboard, forum, feedback, badges, and notification tables are not part of S0–S4 and are not specified here. Design ownership, privacy, moderation, retention, and constraints in their own approved slices before adding any schema.
