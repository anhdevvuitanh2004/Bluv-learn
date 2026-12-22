# Testing book Vietnamese editorial review

Date: 2026-12-20

## Review status

Independent AI review of the current Testing-book content in both locales. This is not human editorial approval, a translation sign-off, or authorization to publish. The book manifest remains `draft`; the human Vietnamese editorial review required by S3a remains outstanding.

## Scope

- Locale-neutral manifest and resource inventory: `content/books/testing/book.json`, `resources.json`.
- English and Vietnamese book metadata and roadmaps.
- All seven English/Vietnamese lesson pairs, including frontmatter, structure, examples, labs, AI-agent sections, and citations.
- All seven paired lesson quizzes and the separate 20-question final test in both locales.
- Cross-locale assessment/question/option IDs, correct-option IDs, explanations, lesson coverage, and scenario proportions.
- Translation fidelity, Vietnamese terminology and fluency, technical claims, source links/hashes, instructional quality against `AGENTS.md` §12 and the S3a rubric, and lab safety.

## Method and limitations

Read the current files directly and compared every lesson and assessment pair side by side. Used read-only scripts to compare quiz/final-test identities and answer keys, count question types and lesson coverage, and recompute each VI `sourceHash` as SHA-256 of the English source bytes after CRLF/CR-to-LF conversion. Manually reviewed prompts, options, keys, and option-specific explanations for semantic parity and answer correctness.

Opened the cited official source pages on 2026-12-20 and recorded the links below. Lesson frontmatter says `lastVerified: 2026-12-17`; the present worktree does not provide a way to independently reconstruct what pages were accessed on that earlier date. Package versions stated in lesson copy match the current `package.json` and `pnpm-lock.yaml` entries. The Testing book files are untracked relative to `HEAD`, so this review evaluates the current working-tree content and does not establish change history against a committed baseline.

No tests, validation commands, builds, servers, or databases were run. No content, source, tests, or status files were changed. This report is the only file created for this review.

## Findings

| Severity | Location                                                                                                                                                                           | Issue                                                                                                                          | Why it matters                                                                                                                                                                                                                                                                                             | Recommended correction                                                                                                                                |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minor    | `content/books/testing/vi/lessons/01-the-value-of-feedback.mdx:33`; `content/books/testing/vi/lessons/06-e2e-journeys-localization-and-accessibility.mdx:37`                       | The same completion action is labeled “Đánh dấu hoàn thành” in lesson 01 and “Hoàn tất bài học” in the Vietnamese E2E fixture. | Both are understandable, but using two labels for the same control weakens terminology consistency across the Vietnamese path and may make it less clear that the E2E fixture exercises the earlier lesson's action.                                                                                       | Use “Đánh dấu hoàn thành” in the E2E fixture too, or explicitly state that it is a distinct sample app with a different control label.                |
| Minor    | `content/books/testing/en/lessons/06-e2e-journeys-localization-and-accessibility.mdx:22`; `content/books/testing/vi/lessons/06-e2e-journeys-localization-and-accessibility.mdx:23` | The summary of WCAG 2.2 SC 2.1.1 omits its path-dependent-input exception.                                                     | The core keyboard-operability principle is represented correctly, but the criterion is not an unconditional “all functionality” rule: it includes an exception when the underlying function requires input depending on the path of movement. The official criterion is Level A and states that exception. | Add a brief qualification or phrase this as the general keyboard-operability principle, with the criterion's exception available in the cited source. |

No blocker or major content issue was found in this review.

## Areas checked with no finding

- **Book/roadmap:** the draft manifest lists seven lessons in the Testing curriculum order; both localized metadata files and roadmaps cover the same seven lessons and accurately describe the draft and separate final test.
- **Lesson structure and learning quality:** all seven pairs include outcomes, prerequisites/path placement, explanatory prose, a separate worked example, a decision-based guided exercise with a checkable outcome, failure diagnosis/recovery, recap/transfer, a topic-specific “Working with AI agents” section, and sources. The Vietnamese lessons track the English concepts, examples, and expected results closely. No code or runnable-code claim is presented as having been executed.
- **Labs and safety:** the exercises are explicitly framed as paper simulations with complete synthetic inputs and expected outputs. Database examples tell learners not to connect or run migrations; CI and scan outputs are identified as synthetic. No destructive command, real credential, secret, executable payload, prompt-injection content, or unsafe lab step was found.
- **Lesson quizzes:** each locale has two questions per lesson and one scenario question per quiz (50%). All questions have four options, one correct stable option ID, and a distinct explanation for each correct and incorrect option. The EN/VI question IDs, option IDs, and correct-option IDs match across all seven quiz pairs. Manual review found the keys and translations aligned with the lesson claims; no “all of the above” option appeared.
- **Final test:** each locale has 20 questions with the same `testing-final` ID and `testing-v1` version. Lesson counts are 3 questions for lessons 1–6 and 2 for lesson 7 (maximum difference 1); 10/20 are scenario questions. Four-option structure, stable IDs, correct-option IDs, and question-to-lesson mappings match across locales. Manual review found no answer-key disagreement or material VI/EN meaning shift. The pass threshold and untimed policy are defined in the project's assessment policy, not duplicated in the question JSON.
- **Hashes:** all seven Vietnamese `sourceHash` values match their respective normalized English lesson source bytes.
- **Sources and technical claims:** all cited/resource URLs opened successfully as official sources on 2026-12-20. The source set is appropriate to the cited claims: [ISTQB CTFL v4.0.1 syllabus](https://istqb.org/wp-content/uploads/2024/11/ISTQB_CTFL_Syllabus_v4.0.1.pdf) for testing fundamentals and test-design techniques; [Vitest writing tests](https://vitest.dev/guide/learn/writing-tests), [setup and teardown](https://vitest.dev/guide/learn/setup-teardown), [timers](https://vitest.dev/guide/mocking/timers), and [`vi` API](https://vitest.dev/api/vi.html) for test structure, cleanup, and clock control; [PostgreSQL 18 transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html) for transaction behavior; [Playwright writing tests](https://playwright.dev/docs/writing-tests), [locators](https://playwright.dev/docs/locators), [assertions](https://playwright.dev/docs/test-assertions), [keyboard API](https://playwright.dev/docs/api/class-keyboard), and [accessibility testing](https://playwright.dev/docs/accessibility-testing) for browser-test guidance; [WCAG 2.2 SC 2.1.1](https://www.w3.org/TR/2023/REC-WCAG22-20231005/#keyboard) for keyboard operability; and GitHub documentation on [workflow run logs](https://docs.github.com/en/actions/how-tos/monitor-workflows/use-workflow-run-logs) and [rerunning workflows/jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs) for CI evidence and reruns. The attempt-limit exercise also matches the accepted project policy in `docs/decisions/0007-s3-content-sync-and-assessment-attempts.md` and `src/modules/quiz/application/assessment-attempt-policy.ts`.

## Editorial note

Every guided lab is paper-only and explicitly requires no environment. The exercises do require learners to make decisions, calculate outcomes, and produce checkable paper artifacts, so this review did not treat that choice as a rubric failure. They do not, however, have learners write or run a test with Vitest/Playwright. If tool-use proficiency is a launch learning goal, consider adding an optional executable exercise with a minimal starter fixture and an expected command/result.

## Human review gate

This AI review supports local review only. A qualified human Vietnamese editorial reviewer must still review the seven Vietnamese lessons, all quizzes and final-test explanations, terminology consistency, and source/date claims before promotion or publication.
