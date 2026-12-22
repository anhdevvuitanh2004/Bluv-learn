# Working with AI Agents Vietnamese review corrections

**Date:** 2026-12-20
**Scope:** Corrections to the findings in [the independent Vietnamese review](ai-agents-vietnamese-editorial-review-2026-12-20.md). This is AI-assisted correction evidence, not human Vietnamese editorial or security approval. The book remains a draft.

## Corrections

- Lesson 04 EN/VI now directs learners to stop, preserve the current state, report out-of-scope paths, and ask the task owner for an authorized disposition before restoring, reverting, or editing unrelated work.
- Lesson 05 EN/VI is explicitly a paper planning-and-review exercise. No runnable repository is supplied; commands are labeled planned, results “not run,” and invented output is prohibited. Its scope check inventories staged, unstaged, and untracked paths, inspects both complete tracked diffs, and requires inspection of each untracked file. The shared TypeScript contract is now a valid function type alias rather than an unimplemented function declaration.
- Lesson 07 EN/VI explains that prompt-injection content may be intentionally crafted or arrive accidentally in otherwise ordinary input.
- Vietnamese lesson 03 uses “Bản ghi CSV sai định dạng”; the lesson 05 check table uses “Kiểm tra tính nhất quán kiểu dữ liệu.” The review report’s line reference for the latter was off by one lesson: the phrase “Tích hợp kiểu” was present in the lesson 05 integration table, not lesson 06.
- The affected lesson verification dates were refreshed to 2026-12-20. Vietnamese source hashes for lessons 04, 05, and 07 were refreshed to their edited English source files; lessons 03 and 06 had only Vietnamese edits, so their English-source hashes did not change.

## Test-first and local verification

The targeted test-first run failed before the corrections: the four new regression cases in `tests/unit/content/working-with-ai-agents-quality.test.ts` failed (5 existing cases were skipped by the filter). After the content corrections, the full focused quality file passed 9/9.

Using Node.js 24.24.0 and pnpm 12.28.0:

- `pnpm exec vitest run tests/unit/content/working-with-ai-agents-quality.test.ts` — passed, 1 file / 9 tests.
- `pnpm validate:content` — passed, 0 stale `sourceHash` warnings.
- Scoped `pnpm exec prettier --check` on the seven changed lesson/test files — passed.
- `git diff --check` — passed.
- At this checkpoint, `pnpm validate:i18n` reported two hardcoded visible-string findings in a concurrently edited `src/components/identity/account-form.tsx`; that finding was outside this correction task. The account UI was subsequently corrected, and the final S2 GitHub UI verification later passed `validate:i18n` and `check:ui-literals` across 70 source files. The earlier failure is retained as a historical concurrent-worktree result, not the final repository state.

No build, browser test, server, database, external service, or human approval was used for this correction slice.
