# S3 Vietnamese final-test enrollment terminology rereview

- **Worktree:** `/Users/tb/orca/workspaces/Bluv-learn/s0-implementation`
- **Reviewer identity:** Codex AI reviewer `/root/s3_vi_enrollment_final_review`, assigned as a fresh clean-context rereviewer
- **Date:** 2026-12-20 (Asia/Ho_Chi_Minh)
- **Review type:** Static, read-only check of the final-test enrollment wording, its lesson 05 quiz context, relevant regression assertions, and prior resolution records.

## Scope and method

Compared the enrollment prose in `content/books/database/vi/final-test.json` (`db-final-q04`, `db-final-q06`, and `db-final-q10`) with the corresponding English questions in `content/books/database/en/final-test.json`. Checked the matching lesson 05 quiz files, `content/books/database/vi/quizzes/05-normalization.json` and `content/books/database/en/quizzes/05-normalization.json`, focusing on `db05-q03` and `db05-q04`. Inspected the related assertions in `tests/unit/content/database-editorial-clarifications.test.ts` and the correction records in `docs/evidence/s3/vietnamese-final-clean-rereview-2026-12-20.md` and `docs/evidence/s3/vietnamese-final-readiness-review-2026-12-20.md`.

This was file inspection only. I did not run tests, validators, builds, services, or databases, and did not modify source, status, or review-index files. This report is the only file written by this rereview.

## Finding

| Severity | Location                                                                                                                                            | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| —        | `content/books/database/vi/final-test.json:78-92,122-140,213-228`; context in `content/books/database/vi/quizzes/05-normalization.json:53-68,75-90` | **No remaining enrollment-term inconsistency found in the reviewed content.** The prior `ghi danh` / `lượt ghi danh` wording is absent. The final-test prose now uses `đăng ký` and `lượt đăng ký` for the enrollment relationship, matching the lesson 05 quiz. The Vietnamese wording preserves the English questions’ enrollment-per-learner/course rule, zero-enrollment case, and supplied enrollment relation. `tham gia` in the q04 wording describes taking a course as in the English source; it does not introduce a conflicting name for an enrollment record. |

## Areas checked with no findings

- In the final test, q04 says a learner may `đăng ký` once per course; q06 refers to courses with no `lượt đăng ký`; and q10 uses `quan hệ đăng ký` and `lượt đăng ký`. These correspond to the English enrollment wording in q04, q06, and q10.
- The lesson 05 quiz uses `lượt đăng ký` in q03 and discusses rows that were or were not registered in q04. Its current Vietnamese wording matches the enrollment concept in the English quiz.
- The relevant test assertions inspect all Vietnamese final-test prompts, options, and explanations for the previous `ghi danh` term, require `đăng ký tối đa một lần` in q04, and require `lượt đăng ký` in q10. A separate assertion checks the Vietnamese q03 rule against the English at-most-one-enrollment rule. The current q06 wording was inspected directly; the final-test assertion does not separately require `lượt đăng ký` in q06.
- The prior correction records describe the enrollment wording as corrected. The clean-rereview report preserves the pre-correction Minor finding as historical text and adds a later Resolution note documenting the change; the readiness report’s final clean-rereview addendum also records the correction in q04, q06, and q10. Both records state that they are not independent post-correction reviews. This rereview independently checks the current text within the limited scope above.

## Limitations

This was a scoped terminology and source-alignment review, not a full Vietnamese copyedit or technical assessment review. Existing regression assertions were inspected but not executed. The assertions positively check the selected q04 and q10 phrases and reject the prior term globally; they do not positively assert q06’s current `lượt đăng ký` phrase. No native-speaker human copyedit or external reference review was performed.

**This is an AI review and is not human approval.** It does not replace the project's human Vietnamese editorial, curriculum, security, or publication approval gates.
