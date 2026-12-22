# S3 Vietnamese Database terminology rereview

- Date: 2026-12-20 (Asia/Ho_Chi_Minh)
- Reviewer identity: Codex AI reviewer, assigned as a fresh clean-context rereviewer; this is an AI review, not a human review.
- Review type: Read-only comparison of the current Vietnamese Database final test and lesson 08 quiz with their English sources, relevant Vietnamese Database lessons, S3 assessment specifications, the prior readiness report, and the added terminology regression.

## Scope and method

Reviewed `content/books/database/vi/final-test.json` against the matching English final-test questions `db-final-q04` and `db-final-q10`; reviewed the Vietnamese and English `db08-q02`, `db08-q04`, and `db08-q06` quiz items; inspected `tests/unit/content/database-editorial-clarifications.test.ts`; and checked terminology in Database Vietnamese lessons 02, 05, and 08. The spec references were `docs/slices/S3-server-graded-quizzes.md`, `docs/slices/S3-implementation-plan.md`, and ADR 0009. The prior review record was `docs/evidence/s3/vietnamese-final-readiness-review-2026-12-20.md`.

This review used file inspection only. No tests, validators, builds, services, databases, or external checks were run. The requested rereview report is the only file created by this review.

## Findings and disposition

| Severity | Location                                                                                  | Finding and disposition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minor    | `content/books/database/vi/quizzes/08-safe-inputs-and-access-boundaries.json:30,72,83-84` | The progress terminology correction is incomplete across the quiz. `db08-q02-a` still says “Progress ID” and “record”; `db08-q04-b`, `db08-q04-c` explanation, and `db08-q04-d` explanation still say “record ID” or “record.” These are ordinary prose references to a progress record, not literal identifiers. The new regression checks the localized `db08-q04` prompt and `db08-q06` prompt/options, but does not cover these remaining strings. Suggested correction: use forms such as “mã tiến độ” and “bản ghi”/“bản ghi tiến độ” in these prose references, and extend the regression to cover all prompts, options, and explanations in the quiz. |

### Resolved items with no further finding

- Final-test `db-final-q04` and `db-final-q10` now translate the requested prose terms as `khóa học`, `mã khóa học`, and `người học`. In particular, option `db-final-q04-b` says “mã khóa học (`course_id`)”; its explanation uses `khóa học` and `người học`. The `db-final-q10` prose also uses `mã khóa học` and `Người học` where appropriate.
- Literal schema names remain intact, including `course_id`, `course_title`, and `learner_id`. The capitalized `Course` and `Enrollment` labels in `db-final-q10` correspond to the named relations in the English source and Vietnamese lesson 05, so I treated them as model names rather than untranslated generic nouns.
- The targeted `db08-q04` prompt says `bản ghi tiến độ`, and `db08-q06` uses `tiến độ` in its prompt and options. Their wording preserves the English questions’ ownership and access-boundary meaning.
- I found no answer-key or stable-ID discrepancy in the reviewed final-test and quiz items. These items remain aligned with the S3 assessment requirement to preserve locale-neutral assessment identity.

## Limitations

This was a static, scoped rereview, not a full review of the Database book or a validation of test execution. The relevant Vietnamese lesson 08 prose itself uses mixed English technical vocabulary, so this report assesses the requested assessment terminology against the English source, the prior finding’s stated target forms, and nearby lesson concepts; it does not certify consistent Vietnamese terminology throughout that lesson. No native-speaker human copyedit or human editorial/security approval is claimed.

**This is an AI review and is not human approval.** It does not satisfy or waive the human editorial and security gates before promotion or publication.

## Resolution note — 2026-12-20

After this rereview, the remaining `db08-q02` and `db08-q04` prose was corrected. The Vietnamese quiz now uses `mã tiến độ`, `bản ghi`, and `mã bản ghi` in those assessment items while preserving `userId`, U1, U2, and P2. The regression now gathers each prompt, option, and explanation for both question IDs and rejects remaining prose occurrences of `progress` or `record`; it also retains the `db08-q06` progress terminology assertions.

The focused test-first command `pnpm exec vitest run tests/unit/content/database-editorial-clarifications.test.ts -t 'uses Vietnamese progress terms in the access-boundary quiz'` first failed on the existing `Progress ID`/`record` wording (1 failed, 8 skipped). After correction and adjusting the expected capitalization assertion to match sentence-initial `Mã`, the full focused file passed 9/9. `pnpm validate:content` passed with 0 stale `sourceHash` warnings. Scoped Prettier passed for the changed quiz and regression; `git diff --check` passed for the tracked test and no-index whitespace check returned the expected status 1 with no diagnostics for the new quiz file.

This is an implementation resolution note added after the static rereview, not an independent post-correction rereview or human Vietnamese editorial approval.
