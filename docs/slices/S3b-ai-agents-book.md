# S3b — Working with AI Agents Book Content

## 1. Goal

Publish the Working with AI agents launch book as reviewed content in English and Vietnamese, using the S0 content layout and S3 quiz/validation capabilities. This content sub-slice is required before the complete three-book launch and S4.

## 2. In scope / out of scope

**In scope:** locale-neutral book metadata; localized metadata and roadmap; 6–8 lesson pairs in `en`/`vi`; lesson quiz JSON and one separate final-test JSON in both locales with stable IDs; resources; human accuracy, translation, prompt-injection, and sourceHash review; content validation. The final test has 20 untimed questions, covers every lesson with counts differing by at most one, includes at least 30% scenario questions, and uses S3's shared grading/attempt engine.

**Out of scope:** quiz engine implementation (S3), Database and Testing content, certificate issuance (S4), S5+ features, and app/code behavior. Do not merge this book's content into Database.

## 3. Acceptance criteria

- **Given** the book is complete, **when** its content is reviewed, **then** it contains 6–8 ordered lessons with prerequisites and roadmap coverage in both locales.
- **Given** each lesson is authored, **when** it is checked against the content contract, **then** it has required frontmatter and sources, original/paraphrased prose, runnable versioned examples, and practical treatment of agent failure modes, review, least privilege, data/instruction boundaries, and a sample prompt/spec.
- **Given** every quiz is validated, **when** content validation runs, **then** each question has exactly four options, one correct stable option ID, an explanation for the correct answer and each incorrect option, no “all of the above,” and at least 30% scenario questions.
- **Given** the Working with AI agents final test is defined, **when** content validation runs, **then** it contains exactly 20 questions, covers every lesson with counts differing by at most one, has at least 30% scenario questions, and every question has four options, one correct stable option ID, and an explanation for every option. A signed-in attempt is server-graded; 16/20 passes and the attempt is bound to the immutable book version.
- **Given** corresponding `en`/`vi` lesson quizzes and final tests are compared, **when** validation runs, **then** assessment, question/option IDs and correct option IDs match; translation does not change scoring identity.
- **Given** a translated lesson's sourceHash is calculated, **when** line endings are normalized from CRLF/CR to LF, **then** the remaining source text is hashed without trimming whitespace or normalizing Unicode. A stale hash is a counted warning; refresh it before publishing or record a Quản lý-approved waiver.
- **Given** an agent-facing lesson includes hostile instructions in examples, diffs, webpages, or tool output, **when** learners apply its review guidance, **then** those instructions are identified and treated as data rather than authority; samples do not ask agents to expose secrets or bypass approval.
- **Given** a locale translation is missing, **when** a learner opens the lesson, **then** English fallback is shown with a visible localized notice.
- **Given** any claim about tool behavior, version, limit, or security guarantee is not verified, **when** the lesson is reviewed, **then** it is marked `[NEEDS VERIFICATION]` with an authoritative source/document to check instead of invented detail.

## 4. Data changes

Repository content only, under `content/books/working-with-ai-agents/`: `book.json`, localized metadata/roadmaps/lessons/lesson-quizzes/final test, and `resources.json`. Store the final test at `<locale>/final-test.json` using the quiz content schema and a book-final assessment ID. Use locale-neutral stable IDs; no DB schema changes.

## 5. Routes/APIs, authorization, and rate limits

Use existing public localized book/lesson routes and S3 quiz routes. Quiz access, grading, explanation reveal, and rate limits remain governed by S3. This slice creates no new API, permission, or rate-limit rule.

## 6. Security risks and mitigations

- Prompt injection: quote or paraphrase hostile content as clearly labeled data; do not execute embedded commands or let webpage/diff/tool output supersede the task or system instructions. Teach least privilege and human review for consequential operations.
- Secrets: examples use placeholders only; never include working tokens, keys, credentials, or private data. Do not instruct learners to paste secrets into agents or logs.
- Unsafe generated code/MDX: content review checks executable snippets, links, markup, and claims; do not render user-supplied content as trusted HTML.
- Quiz answers remain server-only before submission under S3 controls.

## 7. i18n impact

English is source of truth and Vietnamese is a human-reviewed translation. Keep tool names, commands, code, and identifiers in English. Preserve stable IDs, localize explanations and guidance, review Vietnamese terminology and fallback, and refresh translation hashes before publication or record an approved waiver.

## 8. Test plan

- No application behavior tests are introduced by this content-only sub-slice.
- Run configured content/i18n validation for schemas, 6–8 lesson count, frontmatter, lesson quiz and final-test rules, final-test lesson coverage and scenario ratio, cross-locale stable IDs, links/resources, and sourceHash warnings.
- Editorial/security review checks source accuracy, examples and versions, prompt injection treatment, no secrets, safe citations, distinct English/Vietnamese review, and the required practical review guidance.
- Application lint/typecheck/test/build are N/A for content-only changes unless configured validation invokes them. Report only checks actually run; do not claim runtime behavior verified here.

## 9. Deploy and rollback

Ship after S3 through the existing validated content sync/deploy pipeline; preserve the previous content revision/version for rollback. Restore the previous reviewed content revision and redeploy if validation or learner-facing content is faulty. Never rewrite historical progress or quiz attempts.

## 10. Open questions

- Confirm lesson count (6–8), sequence, examples, and Vietnamese reviewer before publication.
- Verify time-sensitive product/tool claims against current official sources at authoring time; retain `[NEEDS VERIFICATION]` where unresolved.
- S4 follows this content slice; certificate completion coverage must recognize the locale-neutral lessons from all three launch books according to its approved product scope.

## 11. Definition of done

The book has 6–8 reviewed lesson/quiz pairs and its 20-question final test in both locales, validates against all content rules, and has fresh translation hashes or an approved waiver. Security/accuracy/translation review is recorded. S3 and S3a are complete before S4; this content-only slice makes no unsupported application test or deployment claims.
