# S3 Vietnamese local readiness review

- **Task path:** `/Users/tb/orca/workspaces/Bluv-learn/s0-implementation`
- **Reviewer:** Codex subagent `/root/s3_vietnamese_final_review` (independent clean-context AI reviewer)
- **Date:** 2026-12-20 (Asia/Ho_Chi_Minh)
- **Disposition:** Two minor Vietnamese terminology findings remain. No blocking instructional, assessment-structure, or technical-safety issue was found in this pass. The books remain drafts and still require the human review gates specified by the project.

## Scope and approach

Reviewed `AGENTS.md`, `PROMPT.md`, the S3 implementation and quiz specifications, S3a Testing and S3b AI Agents specifications, the launch curriculum/review rubric, and the S3/S4 review policy. Reviewed current Vietnamese lessons and paired English lessons for Database (10), Testing (7), and Working with AI Agents (8), along with their quizzes and final tests, localized metadata, roadmaps, and resource lists.

Read-only checks covered lesson structure and front matter, lesson order and counts, source-hash parity, question and option ID parity, answer/explanation coverage, option counts, scenario proportions, and final-test lesson coverage. Read the relevant PostgreSQL lab evidence records without rerunning them. Also checked prior correction records against the current source to confirm whether the corrections appeared in the drafts; those records were not treated as evidence of content quality. No tests, builds, servers, or databases were run, and no content files were edited.

Official-reference spot checks covered PostgreSQL 18 constraints, transaction isolation, partial indexes, `EXPLAIN`, and backup/restore behavior; Playwright locator/assertion guidance; WCAG 2.2 keyboard requirements; and OWASP LLM01:2026 prompt-injection guidance. These checks were spot checks, not a verification of every external link or every claim in the books.

## Findings

| Severity | File:line                                                                                    | Issue                                                                                                                                                                                                                   | Why it matters                                                                                                                                                       | Suggested fix                                                                                                                                                                                                                |
| -------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minor    | `content/books/database/vi/final-test.json:91,221,226,228`                                   | Learner-facing copy retains generic English terms: `course`, `course ID`, and `Learner`. These are prose terms rather than literal schema identifiers; `course_id` is a literal identifier and should remain unchanged. | The remaining English nouns interrupt the Vietnamese copy and leave the earlier terminology correction incomplete in the explanation and later final-test questions. | Translate the prose terms consistently, for example `khóa học`, `mã khóa học`, and `người học`; retain code identifiers such as `course_id`. Extend the terminology regression check to explanations and final-test options. |
| Minor    | `content/books/database/vi/quizzes/08-safe-inputs-and-access-boundaries.json:69,113,115,121` | The learner-facing quiz uses generic English `progress record` and `progress` where the lessons use Vietnamese terms.                                                                                                   | This introduces avoidable terminology switching in a security-sensitive scenario and makes the record/ownership relationship less clear to Vietnamese learners.      | Use `bản ghi tiến độ` for the record and `tiến độ` for the concept/page, keeping literal identifiers unchanged.                                                                                                              |

## Checked areas

- All 25 Vietnamese lesson source hashes match the corresponding English normalized-source hashes. Lesson counts, ordering, required sections, and front matter align with the S3 plans and curriculum rubric.
- Quiz and final-test structures align across locales: IDs and option ordering match, each question has four options, explanation keys cover all options, and checked final-test distributions and scenario thresholds meet the specified requirements. No all-of-the-above option was found.
- Database examples consistently use synthetic data and isolated PostgreSQL 18.7 lab setup. Backup/restore content warns about restoring source-superuser code; access-boundary content distinguishes parameter binding from authorization; the backup lesson is clearly paper-only.
- Testing and AI Agents paper exercises are labeled as simulations where applicable. Reviewed material gives bounded safety guidance for test data, recovery, agent scope, and prompt injection, without claiming that a paper exercise was executed.
- Roadmaps and localized metadata identify the books as drafts. Database resource references align with the PostgreSQL 18 material. Reviewed prior corrections are present in the corresponding current drafts except for the residual terminology listed above.

## Limitations

- This review did not include native-speaker human copyediting or human editorial, security, curriculum, or publication approval.
- Lab evidence was read but not independently rerun. No runtime, build, database, or test behavior was exercised.
- Static parity checks establish structural alignment, not perfect semantic equivalence. External references and technical claims were spot-checked rather than exhaustively verified.
- The review does not replace the human editorial and security approval gates in the S3 plan.

**This is an AI review and is not human approval.**

## Resolution addendum — 2026-12-20

The two terminology findings above were corrected in the Vietnamese Database assessments. Final-test prose now uses `khóa học`, `mã khóa học`, and `Người học`; the literal schema identifier `course_id` remains unchanged. Quiz 08 now uses `bản ghi tiến độ`, `tiến độ`, and `mã tiến độ` in learner-facing copy.

A focused regression was added before the content edits. Its initial red run reported 2 failed and 7 passed tests. After correction, the focused command passed all 9 tests:

```text
pnpm exec vitest run tests/unit/content/database-editorial-clarifications.test.ts
Test Files 1 passed (1)
Tests 9 passed (9)
```

Using Node.js 24.24.0 and pnpm 12.28.0, `pnpm validate:content` passed with 0 stale `sourceHash` warnings, and scoped Prettier checking passed for the regression and two changed JSON files. `git diff --check` passed for the tracked regression file; no-index whitespace checks for the two new content files returned their expected exit status 1 with no diagnostics. No runtime, build, service, database, or external reference checks were run for this correction.

This correction closes the two Minor AI-review wording findings. It is not a new independent review or human Vietnamese editorial approval.

## Follow-up residual finding and correction — 2026-12-20

A separate clean-context terminology rereview subsequently found that the earlier quiz correction had missed generic English prose in `db08-q02-a` (`Progress ID` and `record`) and `db08-q04-b`, its `db08-q04-c` explanation, and `db08-q04-d` explanation (`record ID`/`record`). These are prose descriptions, not identifiers. The finding and reviewed scope are recorded in [the terminology rereview](vietnamese-final-terminology-rereview-2026-12-20.md).

The remaining wording now uses Vietnamese `mã tiến độ`, `bản ghi`, and `mã bản ghi`; the assessment's literal `userId`, U1, U2, and P2 values are preserved. The regression checks every prompt, option, and explanation in `db08-q02` and `db08-q04` for these terms and continues to check the related progress wording in `db08-q06`. Its first red run failed on the previously missed `Progress ID`/`record` string. The final focused file passed 9/9, and content validation passed with 0 stale `sourceHash` warnings. Scoped Prettier and whitespace checks passed.

No independent post-correction rereview is claimed here. These AI records do not replace human Vietnamese editorial, security, curriculum, or publication approval.

## Final clean-rereview consistency finding and correction — 2026-12-20

The independent [final terminology clean-context rereview](vietnamese-final-clean-rereview-2026-12-20.md) found one Minor consistency issue: the Database Vietnamese final test used `ghi danh`/`lượt ghi danh`, while the nearby lesson 05 quiz uses `đăng ký`/`lượt đăng ký` for the same enrollment relationship. The final-test assessment copy now uses `đăng ký` and `lượt đăng ký` throughout questions 04, 06, and 10; schema identifiers and relation names remain unchanged.

A focused regression was added first and failed on the existing `ghi danh` wording. The final focused test passed 10/10; `pnpm validate:content` reported 0 stale `sourceHash` warnings; scoped Prettier and whitespace checks passed. No route, service, runtime, database, or `docs/status.md` changes were made.

This is the correction author’s evidence note. A clean-context post-correction rereview and human editorial approval are not claimed here.
