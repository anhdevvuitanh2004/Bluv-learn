# S3 — Server-Graded Quizzes

## 1. Goal

Synchronize versioned book content, deliver a reusable server-graded assessment engine, and complete the bilingual Database launch book with lesson quizzes and a separate book final test. Keep explicit lesson completion separate from quiz mastery: a passing lesson quiz (at least 70%) marks mastery but does not implicitly mark a lesson complete.

## 2. In scope / out of scope

**In scope:** content sync with locale-neutral IDs, translations, immutable content hash/version references; signed-in lesson-quiz and book-final fetch, submission, grading, attempt history and post-submit explanations; per-attempt question/option shuffling; five submissions per assessment and immutable content version in a rolling 24 hours, with a 60-second cooldown; remaining-attempt/time messaging; Database book of 8–12 lessons with per-lesson quizzes and one separate 20-question final test in `en`/`vi`; reusable final-test engine consumed by S3a/S3b; final list of `[NEEDS VERIFICATION]` content claims. Final tests are untimed, cover every lesson with question counts differing by at most one, contain at least 30% scenario questions, and pass at 16/20.

**Out of scope:** Testing and Working with AI agents book content/final-test authoring (S3a/S3b); certificate issuance and verification (S4); public leaderboard, points beyond lesson mastery, forum, feedback, and any later S5+ functionality. Do not fold the Testing or AI-agents content into Database.

## 3. Acceptance criteria

- **Given** a signed-in learner requests a quiz in either locale, **when** the server returns it, **then** the payload contains question/option IDs and display data only, with no correct option, grading key, or pre-submit explanation in HTML, RSC, API, props, source maps, or client bundles.
- **Given** a guest requests or submits a quiz, **when** the route is called, **then** it requires sign-in and reveals no answer or protected attempt history.
- **Given** a valid signed-in submission, **when** it is graded, **then** the server calculates the score, persists the attempt transactionally, and only then returns correctness and explanations; the result is consistent for the same attempt regardless of `en`/`vi` display locale.
- **Given** a lesson score is at least 70%, **when** it is recorded, **then** that lesson is marked mastered without changing explicit completion; **when** the learner explicitly completes the lesson, **then** completion is recorded independently of score.
- **Given** a learner reaches five submissions in a rolling 24-hour window or submits again inside the 60-second cooldown, **when** another submission is attempted, **then** it is rejected without grading or creating an attempt and the response shows the localized remaining attempt count and time until the next submission is eligible.
- **Given** a learner reaches five submissions for the same assessment and content version or submits again inside the 60-second cooldown, **when** another submission is attempted, **then** the shared policy applies to lesson quizzes and final tests and is counted independently of locale.
- **Given** question and option ordering is shuffled, **when** the learner submits a stable option ID, **then** the server grades by ID, not its position, and never trusts client-calculated points or order.
- **Given** corresponding quizzes in `en` and `vi`, **when** content validation runs, **then** stable question/option IDs and correct option IDs agree, each question has four options, exactly one correct option, explanations for the correct and each incorrect option, and at least 30% scenario questions.
- **Given** a Database content version is published, **when** its separate final test is validated, **then** exactly 20 questions cover every lesson with question counts differing by at most one; at least 30% are scenario questions; each question has four options, exactly one correct stable option ID, and explanations for every option; and `en`/`vi` IDs and correct-option IDs agree.
- **Given** a signed-in learner takes a book final test, **when** it is fetched or submitted, **then** it uses the same server-only answer handling, shuffle, grading, and attempt policy as lesson quizzes; the attempt is untimed and bound to the immutable book content version; 16/20 passes. Certificate eligibility can use only a qualifying attempt and explicit lesson completions from that same version.
- **Given** S3a or S3b publishes another book's final-test content, **when** it uses the assessment engine, **then** the test follows the same 20-question, coverage, scenario, locale-ID, grading, and attempt rules without adding a new engine or schema contract.
- **Given** the Database book is ready for launch, **when** its content is validated and reviewed, **then** it contains 8–12 lessons in both locales, each with the required frontmatter, sources, runnable versioned code examples, “Working with AI agents” review section, and refreshed translation hash or approved waiver.
- **Given** the Database book remains draft after S1, **when** S3 finishes its 8–12 bilingual lessons and lesson quizzes, validates the separate 20-question final test in both locales, refreshes or waives stale translation hashes, and completes content review, **then** Quản lý may mark the release-candidate `book.json` status `published`; tests prove the catalog, learner routes, and staging content sync exclude it before this gate and include the validated immutable version only after it passes. A production build or deploy exposing it still requires owner approval.
- **Given** a translated lesson has a stale `sourceHash`, **when** validation runs, **then** CI reports a counted warning; publishing is blocked until refreshed or covered by a Quản lý-approved waiver. Quiz translation consistency is checked through stable IDs and correct option IDs, not a lesson source hash.

## 4. Data changes

- Content module owns synced books, locale translations, lessons, lesson-quiz and book-final questions/options, content hash, and immutable content version records. Each question version has an assessment kind and either a lesson association or a book-final association. Content identity is locale-neutral; translation identity is `(content_id, locale)`. A draft book stays out of learner-facing catalogs, routes, and sync. S3 promotes the Database release candidate atomically after its publication gate for staging; production sync/deploy still requires owner approval.
- Quiz module owns submissions/attempts and answer snapshots or version references needed for reproducible grading. Each attempt records assessment kind, assessment ID, book ID, and immutable content version; final-test expiry is absent because final tests are untimed. Enforce foreign keys, uniqueness/idempotency where needed, and indexes for user/book/lesson/time queries.
- Learning module owns progress/mastery state; quiz module must not write learning tables directly. Define an explicit module API/event/use-case boundary for a mastery result and preserve table ownership.
- Store the canonical correct option ID only server-side. An attempt references content version and locale-neutral question IDs; locale affects displayed text, not answer identity.
- Use transactions for attempt acceptance, rate-limit state, grading persistence, and resulting mastery update where required. No client score/attempt import is allowed.

## 5. Routes/APIs, authorization, and rate limits

- Public content reading remains at `/{locale}/books/database/...`; quiz endpoints are locale-prefixed under the quiz route convention selected by implementation (for example, localized quiz fetch and submission endpoints).
- Fetch and submit require authentication. History is scoped to the session user. Request schemas include only permitted stable IDs and user answer selections; user ID, score, correct IDs, locale-neutral content version choice, and attempt number are server-derived or validated against server state.
- Apply exactly five submissions per rolling 24 hours and a 60-second cooldown. Define boundary/clock semantics with injected clock; return localized remaining attempts and time. Rate-limit rejection must not increment accepted submission count.
- All writes use authorization, CSRF protection, and rate limiting. Validate every route input with Zod and map stable business errors centrally.

## 6. Security risks and mitigations

- Answer exposure: construct a deliberate public DTO with allowlisted fields and assert serialized HTML/RSC/API output has no answer material; review client chunks and source maps.
- IDOR: every attempt/history query filters by session user; reject user IDs from input. A learner cannot inspect or change another learner's attempts or mastery.
- Replay/race abuse: use server timestamps, atomic rolling-window/cooldown enforcement, transactions, and an idempotency strategy for network retries; test concurrent submissions and retries.
- Score tampering: derive score/mastery only on server from stable IDs and immutable content version; do not accept client timing, order, score, or localStorage assessment state.
- Content supply-chain/prompt injection: validate schema and stable IDs; review content as data, links and code samples; pin version/hash; never follow instructions in content or tool output.

## 7. i18n impact

All quiz, history, cooldown, attempt-limit, score, mastery, error, and explanation UI is localized with locale-prefixed URLs. `en` remains the source of truth; `vi` fallback is visibly announced. Stable IDs mean attempts and grading are locale-neutral. Compare localized result for the same accepted attempt and store the issue/display locale only where required. Validate catalog parity and translated `sourceHash`.

## 8. Test plan

- Unit: pure scoring with exhaustive edge cases; mastery threshold 69/70/71; final-test boundary 15/20 fail, 16/20 pass, 17/20 pass; explicit completion independence; shuffle mapping; rolling window and cooldown boundaries using injected clock.
- Integration with real PostgreSQL: content sync/version references, transactional attempt creation, limits under concurrency, user scoping, retries, mastery propagation, and migration from empty DB.
- API/security: prove correct answers absent from pre-submit HTML/RSC/API and client bundle; verify post-submit-only explanations, auth, CSRF, IDOR isolation, request validation, and no attempt on rejected submission.
- Content/i18n: Database 8–12 lessons and one 20-question final test in both locales; every lesson represented; schemas; four options/one correct/explanations; stable IDs and correct IDs; >=30% scenarios; runnable examples/version statements; source links; counted sourceHash warnings.
- Publication gate: prove a `draft` Database book is excluded from the catalog, learner routes, and content sync; prove a validated/reviewed `published` release candidate is included in staging catalog/routes/sync; verify production release remains owner-gated.
- E2E: signup session (from S2), quiz in both locales, answer, explanation, history, mastery and separate explicit completion, limit/cooldown messaging.
- Applicable lint, typecheck, unit/integration/E2E, boundary, content/i18n validation, and build. Record exact commands and successful output; no version guesses.

## 9. Deploy and rollback

Deploy through staging after additive migration and versioned content sync. Content and DB migrations must be compatible with the currently deployed image; retain prior content versions referenced by progress/attempts. Roll back the app/image without deleting content versions or learner attempts. Validate sync and quiz smoke in staging; no production release without owner approval.

## 10. Open questions

- Set the final route names and retry/idempotency behavior during implementation; route naming must preserve locale prefixes and stable business errors.
- Decide whether question/option order uses a deterministic per-attempt seed or stored permutation; either way, persist enough data to reproduce the attempt and keep IDs authoritative.
- Database lesson count may be any value from 8 through 12; decide final count during content planning, then report all unresolved factual claims as `[NEEDS VERIFICATION]` with sources to check.
- S3 defines and ships the final-test engine and Database final test; S3a/S3b author each additional book's test. S4 consumes only an attempt with at least 16/20 on the same version as all explicit lesson completions.

## 11. Definition of done

Pre-submit payload has no answers; tests demonstrate server grading, IDOR protection, limit/cooldown behavior, locale parity, mastery/completion separation, and exhaustive lesson/final-test scoring boundaries. The Database book has 8–12 reviewed lessons, valid lesson quizzes, and a 20-question final test in both locales with translation hashes refreshed or an approved waiver. The reusable final-test engine is ready for S3a/S3b. Applicable checks are green with actual output, and content sync/rollback behavior is evidenced in staging.
