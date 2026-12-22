# S3 Vietnamese Database final terminology clean-context rereview

- **Worktree:** `/Users/tb/orca/workspaces/Bluv-learn/s0-implementation`
- **Reviewer identity:** Codex AI reviewer `/root/s3_vi_final_clean_rereview`, assigned as an independent clean-context rereviewer
- **Date:** 2026-12-20 (Asia/Ho_Chi_Minh)
- **Review type:** Static, read-only rereview of the specified final-test and lesson 08 quiz terminology changes, their regression assertions, and their resolution notes.

## Scope and method

Reviewed `content/books/database/vi/final-test.json`, `content/books/database/vi/quizzes/08-safe-inputs-and-access-boundaries.json`, `tests/unit/content/database-editorial-clarifications.test.ts`, `docs/evidence/s3/vietnamese-final-readiness-review-2026-12-20.md`, and `docs/evidence/s3/vietnamese-final-terminology-rereview-2026-12-20.md`. I also inspected the neighboring Vietnamese lesson 05 assessment to check the use of the enrollment term in context.

Compared the current wording with the prior findings and resolution descriptions. Checked the targeted Vietnamese prose, relevant SQL/schema identifiers, and the regression's coverage of the previously identified strings. No tests, validators, builds, services, or databases were run. No source or status/index file was changed; this report is the only file written by this rereview.

## Findings

| Severity | Location                                                                                                                                                           | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Minor    | `content/books/database/vi/final-test.json:78,80-92,122,213,217-228`; terminology context in `content/books/database/vi/quizzes/05-normalization.json:53-68,75-89` | The final test consistently calls enrollment `ghi danh`/`lượt ghi danh`, while the nearby lesson 05 quiz uses `đăng ký`/`lượt đăng ký` for the same enrollment relationship. Both are understandable Vietnamese, and I found no change in technical meaning, but this is a remaining glossary/style inconsistency in the assessment set. The current regression checks the lesson 05 quiz's `lượt đăng ký` wording and the revised course/learner wording in final-test questions 04 and 10; it does not assert a shared enrollment term across those assessments. |

## Resolved findings rechecked

- The prior final-test wording findings are resolved in the inspected text. `db-final-q04-b` uses `mã khóa học` while retaining the literal `course_id`; its explanation uses `khóa học` and `người học`. In `db-final-q10`, the option uses `mã khóa học`, and the explanation uses `Người học` while retaining `course_id` where it is an identifier.
- The targeted quiz 08 wording is resolved. `db08-q02-a` uses `mã tiến độ` and `bản ghi`; `db08-q04` uses `bản ghi tiến độ`, `mã bản ghi`, and `bản ghi`; `db08-q06` uses `tiến độ` in the prompt and options. The literal field/sample values `userId`, U1, U2, and P2 remain intact.
- The regression covers each prompt, option, and explanation in `db08-q02` and `db08-q04` in its combined copy check for remaining English `progress` or `record`. It also checks the specific Vietnamese progress wording and preserves checks for the relevant `userId`, U2, and P2 text. The q06 prompt/options have a separate `progress` exclusion check.
- The original final-test correction is guarded by exact or targeted assertions: the q04 option and explanation are exact expectations; the q10 option requires `mã khóa học` and rejects `course ID`; the q10 explanation requires `Người học` and rejects `Learner`; and the q10 explanation retains a `course_id` assertion.
- The resolution notes accurately describe the current changes and the second rereview's previously missed q02/q04 strings. Their descriptions of past test, validation, and formatting runs are historical claims; I did not rerun those commands and make no independent statement about their execution.

## Limitations

This was a scoped static rereview, not a full Vietnamese copyedit or a review of all Database terminology. The enrollment-wording finding is an editorial consistency issue, not a demonstrated technical or assessment defect. No test execution, content validation, build, service/database behavior, external reference, or native-speaker review was performed.

**This is an AI review and is not human approval.** It does not replace the project's human Vietnamese editorial, security, curriculum, or publication approval gates.

## Resolution note — 2026-12-20

After this rereview, the final test's enrollment wording was normalized to the established lesson 05 quiz term `đăng ký`/`lượt đăng ký`. The correction changed the learner-facing `ghi danh`/`lượt ghi danh` phrases in questions 04, 06, and 10, including the `bảng đăng ký` and `quan hệ đăng ký` wording. Schema identifiers and relation names were preserved.

A focused regression was added before the content correction. The red run failed because `ghi danh` remained in the final-test prompt and assessment copy (1 failed, 9 skipped). After correction, `pnpm exec vitest run tests/unit/content/database-editorial-clarifications.test.ts` passed all 10 tests. `pnpm validate:content` passed with 0 stale `sourceHash` warnings; scoped Prettier passed; the tracked test whitespace check passed, and the no-index check for the new final-test file returned the expected status 1 without diagnostics.

This note records implementation evidence after the static rereview. It is not an independent post-correction rereview or human editorial approval.
