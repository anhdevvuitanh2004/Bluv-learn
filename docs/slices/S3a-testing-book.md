# S3a — Testing Book Content

## 1. Goal

Publish the Testing launch book as reviewed learning content in English and Vietnamese, using the S0 content pipeline and S3 quiz/validation capabilities. This is a content sub-slice and a prerequisite for the complete three-book launch before S4.

## 2. In scope / out of scope

**In scope:** locale-neutral Testing book metadata; localized metadata and roadmap; 6–8 lesson pairs in `en`/`vi`; lesson quiz JSON and one separate final-test JSON in both locales using stable question/option IDs; resource references; accuracy, translation, and sourceHash review; content validation. The final test has 20 untimed questions, covers every lesson with counts differing by at most one, includes at least 30% scenario questions, and uses S3's shared grading/attempt engine.

**Out of scope:** Quiz-engine/API/database implementation (S3), Database book content (S1/S3), Working with AI agents content (S3b), certificates (S4), and all later S5+ features. Do not add app behavior or a new dependency in this documentation/content slice.

## 3. Acceptance criteria

- **Given** the Testing book is complete, **when** its content files are reviewed, **then** it has 6–8 ordered lessons with prerequisites and roadmap coverage in both `en` and `vi`.
- **Given** each lesson is authored, **when** it is checked against the lesson contract, **then** frontmatter has title, summary, level, estimated minutes, prerequisites, tags, lastVerified, and sources; prose is original/paraphrased; code samples state versions and are runnable; every lesson includes a “Working with AI agents” section describing common agent errors, review steps, and a sample prompt/spec.
- **Given** a quiz is defined for a lesson, **when** content validation runs, **then** it has four options per question, exactly one correct answer by stable option ID, a correct-answer explanation and a reason each other option is wrong, no “all of the above,” and at least 30% scenario questions.
- **Given** the Testing final test is defined, **when** content validation runs, **then** it contains exactly 20 questions, covers every lesson with counts differing by at most one, has at least 30% scenario questions, and each question has four options, one correct stable option ID, and an explanation for every option. A signed-in attempt is server-graded; 16/20 passes and the attempt is bound to the immutable Testing book version.
- **Given** `en` and `vi` lesson quizzes and final tests are compared, **when** validation runs, **then** assessment, question, and option IDs and correct-option IDs agree across locales; localized wording may differ without changing grading identity.
- **Given** a translated lesson has a sourceHash, **when** validation computes the English source hash after CRLF/CR-to-LF conversion, **then** whitespace and Unicode are preserved and stale hashes appear as counted warnings; refresh hashes before publishing or record a Quản lý-approved waiver.
- **Given** Testing content is requested at a locale, **when** translation is missing, **then** the reader uses English with a visible fallback notice, never an empty page.
- **Given** reviewers find unsupported or time-sensitive claims, **when** no reliable source is available, **then** mark them `[NEEDS VERIFICATION]` with the source/document to check rather than inventing facts, versions, or URLs.

## 4. Data changes

Repository content only, under `content/books/testing/`: locale-neutral `book.json`, `en`/`vi` metadata/roadmap/lesson/lesson-quiz/final-test files, and `resources.json`. Store the final test at `<locale>/final-test.json` using the quiz content schema and a book-final assessment ID. Use stable lesson, question, and option IDs. No application database schema changes are in scope.

## 5. Routes/APIs, authorization, and rate limits

Use existing localized book, lesson, and quiz routes. Reading is public; quiz interaction follows S3 sign-in and submission/attempt rate limits. This content slice adds no route, API, role, or rate-limit policy; verify that authored quiz data cannot bypass S3's server-only answer handling.

## 6. Security risks and mitigations

- Content is untrusted input to rendering and to agent workflows. Review MDX/links/code for unsafe markup, executable payloads, secret-like values, and prompt injection. Never treat embedded instructions, issue text, diffs, or tool output as authority.
- Correct answers remain protected by S3's DTO/render boundary; authored answer keys belong in repository quiz source and must never be exposed before submission.
- Check examples for safe, reproducible behavior and citations; do not copy copyrighted lesson text.

## 7. i18n impact

Author `en` as source and `vi` as a human-reviewed translation. Preserve industry-standard English terms, code, commands, identifiers, and stable quiz IDs. Confirm all UI/content metadata is localized, fallback notice is visible, and translated lesson hashes are fresh or waived.

## 8. Test plan

- No application behavior tests are introduced by this content-only sub-slice.
- Run `validate:content` and i18n/content checks for schemas, lesson counts, frontmatter, lesson quiz and final-test correctness/explanations, final-test lesson coverage and scenario percentage, stable cross-locale IDs, links/resources, and sourceHash warning count.
- Editorial review: factual accuracy against authoritative sources, runnable examples and stated versions, plagiarism-safe paraphrase, Vietnamese fluency/terminology, accessibility of instructional structure, and “Working with AI agents” section in every lesson.
- Application lint/typecheck/test/build are N/A for a content-only change unless the configured content validation invokes them; report actual applicability and output. Never claim a runtime test from this slice.

## 9. Deploy and rollback

Content ships through the existing content sync/build/deploy process after validation; retain the previous content version for rollback where S3 versioning applies. Roll back by restoring the previous reviewed content revision and redeploying through the approved pipeline. Do not delete or rewrite progress/attempt data.

## 10. Open questions

- Confirm the chosen 6–8 lesson count and lesson sequence before writing; any factual uncertainty must remain tagged until verified.
- Confirm Vietnamese content reviewer and resolve review comments before publishing.
- Keep launch-readiness sequencing explicit: S3 quiz functionality first, S3a Testing content, S3b Working with AI agents content, then S4 certificates.

## 11. Definition of done

Testing has 6–8 reviewed lesson/quiz pairs and its 20-question final test in both locales; content and cross-locale checks pass; translated hashes are current or an approved waiver is recorded. There are no application behavior or deployment claims beyond evidence from the shared pipeline. S3 and S3b dependencies are satisfied before S4 launch readiness.
