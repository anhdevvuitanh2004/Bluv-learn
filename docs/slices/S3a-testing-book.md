# S3a — Testing Book Content

## 1. Goal

Prepare the Testing launch book for local candidate readiness in English and Vietnamese, using the S0 content pipeline and S3 quiz/validation capabilities. This is a content sub-slice and a prerequisite for the complete three-book launch before S4. Local validation and the independent subagent review method in [ADR 0009](../decisions/0009-s3-s4-review-policy.md) establish local readiness only; human editorial/security review remains mandatory before promotion or publication, and publication deployment is deferred and owner-gated.

## 2. In scope / out of scope

**In scope:** locale-neutral Testing book metadata; localized metadata and roadmap; exactly 7 lesson pairs in `en`/`vi`, following the Testing sequence in `docs/content/launch-curriculum.md`; lesson quiz JSON and one separate final-test JSON in both locales using stable question/option IDs; resource references; accuracy, translation, and sourceHash review; independent English and Vietnamese subagent reviews for local readiness; and content validation. The final test has 20 untimed questions, covers every lesson with counts differing by at most one, includes at least 30% scenario questions, and uses S3's shared grading/attempt engine.

**Out of scope:** Quiz-engine/API/database implementation (S3), Database book content (S1/S3), Working with AI agents content (S3b), certificates (S4), and all later S5+ features. Do not add app behavior or a new dependency in this documentation/content slice.

## 3. Acceptance criteria

- **Given** the Testing book is complete, **when** its content files are reviewed, **then** it has exactly 7 ordered lessons following `docs/content/launch-curriculum.md`, with prerequisites and roadmap coverage in both `en` and `vi`.
- **Given** each lesson is authored, **when** it is checked against the lesson contract, **then** it passes every check in the binding mandatory lesson quality rubric in `docs/content/launch-curriculum.md`: required frontmatter; observable outcomes, explicit prerequisites, and lesson placement; original prose explaining concepts and the mental model, including why/how/when; a separate step-by-step contextual worked example; a guided hands-on lab that requires learner decisions/actions beyond copying code; a checkable artifact/result with success criteria and a way to verify it; common failure symptoms, causes, diagnosis, and recovery; recap plus reflection/transfer; authoritative sources with exact links verified at the real `lastVerified` date, or `[NEEDS VERIFICATION]` with a source/document to check for unresolved claims; and a topic-specific “Working with AI agents” section on likely agent errors, review steps, and a sample prompt/spec. Code examples are runnable and identify verified versions where relevant; code-only lessons fail review. Separate, recorded EN/VI subagent reviews may satisfy local content-review readiness under ADR 0009; human editorial/security review for both locales remains mandatory before promotion or publication.
- **Given** a quiz is defined for a lesson, **when** content validation runs, **then** it has four options per question, exactly one correct answer by stable option ID, a correct-answer explanation and a reason each other option is wrong, no “all of the above,” and at least 30% scenario questions.
- **Given** the Testing final test is defined, **when** content validation runs, **then** it contains exactly 20 questions, covers every lesson with counts differing by at most one, has at least 30% scenario questions, and each question has four options, one correct stable option ID, and an explanation for every option. A signed-in attempt is server-graded; 16/20 passes and the attempt is bound to the immutable Testing book version.
- **Given** `en` and `vi` lesson quizzes and final tests are compared, **when** validation runs, **then** assessment, question, and option IDs and correct-option IDs agree across locales; localized wording may differ without changing grading identity.
- **Given** a translated lesson has a sourceHash, **when** validation computes the English source hash after CRLF/CR-to-LF conversion, **then** whitespace and Unicode are preserved and stale hashes appear as counted warnings; refresh hashes before publishing or record a Quản lý-approved waiver.
- **Given** the content and locale checks pass locally, **when** candidate readiness is recorded, **then** this records local validation only; publication deployment remains deferred pending explicit owner authorization and does not satisfy or waive overall project release criteria.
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

Author `en` as source and `vi` as its translation. For local readiness, assign independent subagent reviews to the two locales and record the results under ADR 0009. Human editorial/security review of both locales remains required before promotion or publication. Preserve industry-standard English terms, code, commands, identifiers, and stable quiz IDs. Confirm all UI/content metadata is localized, fallback notice is visible, and translated lesson hashes are fresh or waived.

## 8. Test plan

- No application behavior tests are introduced by this content-only sub-slice.
- Run `validate:content` and i18n/content checks for exactly 7 lessons in curriculum order, schemas, frontmatter, lesson quiz and final-test correctness/explanations, final-test lesson coverage and scenario percentage, stable cross-locale IDs, links/resources, and sourceHash warning count.
- Local content review: independently assign one subagent to the English material and another to the Vietnamese material. Check each lesson against the full mandatory lesson-quality rubric, authoritative sources and `lastVerified`, runnable examples and stated versions where relevant, plagiarism-safe paraphrase, Vietnamese fluency/terminology, accessibility of instructional structure, and the topic-specific “Working with AI agents” section. Record each assignment, scope, findings, and resolutions; these records support local readiness only and are not human approval. Human editorial/security review of both locales remains a pre-promotion/publication gate.
- Application lint/typecheck/test/build are N/A for a content-only change unless the configured content validation invokes them; report actual applicability and output. Never claim a runtime test from this slice.

## 9. Publication, deployment, and rollback

Publication deployment is deferred under the local-first instruction and requires explicit owner authorization. Passing local content validation establishes candidate readiness only; it does not sync, publish, deploy, satisfy staging smoke, or waive overall project release criteria. After authorization, publication uses the existing content sync/build/deploy process; retain the previous content version for rollback where S3 versioning applies. If a later authorized deployment needs rollback, restore the previous reviewed content revision and redeploy through the approved pipeline. Do not delete or rewrite progress/attempt data. No publication, deployment, or rollback is claimed by this slice.

## 10. Open questions

- Follow the approved seven-lesson sequence in `docs/content/launch-curriculum.md`; any factual uncertainty must remain tagged until verified.
- Record the separate EN/VI subagent assignments and resolve their findings for local readiness; identify human editorial/security reviewers for both locales before promotion or publication.
- Keep launch-readiness sequencing explicit: S3 quiz functionality first, S3a Testing content, S3b Working with AI agents content, then S4 certificates.

## 11. Definition of done

For local candidate readiness, the Testing book must have exactly 7 lesson/quiz pairs in the approved order and its 20-question final test in both locales; every lesson must pass the mandatory quality rubric; separate EN/VI subagent reviews and findings must be recorded; content and cross-locale checks must pass; and translated hashes must be current or covered by an approved waiver. These AI review records support local readiness only and do not claim human review. Human editorial/security review remains mandatory before draft promotion or publication. Local readiness does not mean the content has been published or deployed and does not waive project release criteria; publication deployment remains deferred pending explicit owner authorization. S3 and S3b dependencies must be satisfied before S4 local readiness.
