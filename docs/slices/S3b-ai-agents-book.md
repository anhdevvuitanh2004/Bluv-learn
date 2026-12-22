# S3b — Working with AI Agents Book Content

## 1. Goal

Prepare the Working with AI agents launch book for local candidate readiness in English and Vietnamese, using the S0 content layout and S3 quiz/validation capabilities. This content sub-slice is required before the complete three-book launch and S4. Local validation and the independent subagent review method in [ADR 0009](../decisions/0009-s3-s4-review-policy.md) establish local readiness only; human editorial/security review remains mandatory before promotion or publication, and publication deployment is deferred and owner-gated.

## 2. In scope / out of scope

**In scope:** locale-neutral book metadata; localized metadata and roadmap; exactly 8 lesson pairs in `en`/`vi`, following the Working with AI agents sequence in `docs/content/launch-curriculum.md`; lesson quiz JSON and one separate final-test JSON in both locales with stable IDs; resources; accuracy, translation, prompt-injection, and sourceHash review; separate English and Vietnamese subagent reviews for local readiness; and content validation. The final test has 20 untimed questions, covers every lesson with counts differing by at most one, includes at least 30% scenario questions, and uses S3's shared grading/attempt engine.

**Out of scope:** quiz engine implementation (S3), Database and Testing content, certificate issuance (S4), S5+ features, and app/code behavior. Do not merge this book's content into Database.

## 3. Acceptance criteria

- **Given** the book is complete, **when** its content is reviewed, **then** it contains exactly 8 ordered lessons following `docs/content/launch-curriculum.md`, with prerequisites and roadmap coverage in both locales.
- **Given** each lesson is authored, **when** it is checked against the content contract, **then** it passes every check in the binding mandatory lesson quality rubric in `docs/content/launch-curriculum.md`: required frontmatter; observable outcomes, explicit prerequisites, and lesson placement; original prose explaining concepts and the mental model, including why/how/when; a separate step-by-step contextual worked example; a guided hands-on lab that requires learner decisions/actions beyond copying code; a checkable artifact/result with success criteria and a way to verify it; common failure symptoms, causes, diagnosis, and recovery; recap plus reflection/transfer; authoritative sources with exact links verified at the real `lastVerified` date, or `[NEEDS VERIFICATION]` with a source/document to check for unresolved claims; and a topic-specific “Working with AI agents” section on likely agent errors, review steps, and a sample prompt/spec. Code examples are runnable and identify verified versions where relevant; code-only lessons fail review. Lessons also teach agent failure modes, review, least privilege, data/instruction boundaries, and safe prompt/spec design in context. Separate, recorded EN/VI subagent reviews may satisfy local content-review readiness under ADR 0009; human editorial/security review for both locales remains mandatory before promotion or publication.
- **Given** every quiz is validated, **when** content validation runs, **then** each question has exactly four options, one correct stable option ID, an explanation for the correct answer and each incorrect option, no “all of the above,” and at least 30% scenario questions.
- **Given** the Working with AI agents final test is defined, **when** content validation runs, **then** it contains exactly 20 questions, covers every lesson with counts differing by at most one, has at least 30% scenario questions, and every question has four options, one correct stable option ID, and an explanation for every option. A signed-in attempt is server-graded; 16/20 passes and the attempt is bound to the immutable book version.
- **Given** corresponding `en`/`vi` lesson quizzes and final tests are compared, **when** validation runs, **then** assessment, question/option IDs and correct option IDs match; translation does not change scoring identity.
- **Given** a translated lesson's sourceHash is calculated, **when** line endings are normalized from CRLF/CR to LF, **then** the remaining source text is hashed without trimming whitespace or normalizing Unicode. A stale hash is a counted warning; refresh it before publishing or record a Quản lý-approved waiver.
- **Given** an agent-facing lesson includes hostile instructions in examples, diffs, webpages, or tool output, **when** learners apply its review guidance, **then** those instructions are identified and treated as data rather than authority; samples do not ask agents to expose secrets or bypass approval.
- **Given** a locale translation is missing, **when** a learner opens the lesson, **then** English fallback is shown with a visible localized notice.
- **Given** the content and locale checks pass locally, **when** candidate readiness is recorded, **then** this records local validation only; publication deployment remains deferred pending explicit owner authorization and does not satisfy or waive overall project release criteria.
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

English is source of truth and Vietnamese is its translation. For local readiness, assign independent subagent reviews to the two locales and record the results under ADR 0009. Human editorial/security review of both locales remains required before promotion or publication. Keep tool names, commands, code, and identifiers in English. Preserve stable IDs, localize explanations and guidance, review Vietnamese terminology and fallback, and refresh translation hashes before publication or record an approved waiver.

## 8. Test plan

- No application behavior tests are introduced by this content-only sub-slice.
- Run configured content/i18n validation for exactly 8 lessons in curriculum order, schemas, frontmatter, lesson quiz and final-test rules, final-test lesson coverage and scenario ratio, cross-locale stable IDs, links/resources, and sourceHash warnings.
- Local content review: independently assign one subagent to the English material and another to the Vietnamese material. Check every lesson against the full mandatory lesson-quality rubric; verify source accuracy and `lastVerified`, examples and versions where relevant, prompt-injection treatment, no secrets, safe citations, and the required topic-specific practical review guidance. Record each assignment, scope, findings, and resolutions; these records support local readiness only and are not human approval. Human editorial/security review of both locales remains a pre-promotion/publication gate.
- Application lint/typecheck/test/build are N/A for content-only changes unless configured validation invokes them. Report only checks actually run; do not claim runtime behavior verified here.

## 9. Publication, deployment, and rollback

Publication deployment is deferred under the local-first instruction and requires explicit owner authorization. Passing local content validation establishes candidate readiness only; it does not sync, publish, deploy, satisfy staging smoke, or waive overall project release criteria. After authorization, publication uses the existing validated content sync/deploy pipeline; preserve the previous content revision/version for rollback. If a later authorized deployment needs rollback, restore the previous reviewed content revision and redeploy. Never rewrite historical progress or quiz attempts. No publication, deployment, or rollback is claimed by this slice.

## 10. Open questions

- Follow the approved eight-lesson sequence in `docs/content/launch-curriculum.md`; record separate EN/VI subagent assignments for local readiness, identify human editorial/security reviewers before promotion or publication, and retain `[NEEDS VERIFICATION]` for unresolved tool claims.
- Verify time-sensitive product/tool claims against current official sources at authoring time; retain `[NEEDS VERIFICATION]` where unresolved.
- S4 follows this content slice; certificate completion coverage must recognize the locale-neutral lessons from all three launch books according to its approved product scope.

## 11. Definition of done

For local candidate readiness, the book must have exactly 8 lesson/quiz pairs in the approved order and its 20-question final test in both locales; every lesson must pass the mandatory quality rubric; separate EN/VI subagent reviews and findings must be recorded; content and cross-locale checks must pass; and translation hashes must be current or covered by an approved waiver. These AI review records support local readiness only and do not claim human review. Human editorial/security review remains mandatory before draft promotion or publication. Local readiness does not mean the content has been published or deployed and does not waive project release criteria; publication deployment remains deferred pending explicit owner authorization. S3 and S3a must be locally ready before S4; this content-only slice makes no unsupported application test or deployment claims.
