# Database Vietnamese review corrections

- Date: 2026-12-20 (Asia/Ho_Chi_Minh)
- Scope: Correct the findings in [the independent Vietnamese editorial review](database-vietnamese-editorial-review-2026-12-20.md). This is AI review evidence, not human Vietnamese editorial approval, security approval, or publication authorization. The Database book remains a draft.

## Corrections

- Both locale roadmaps now state that ten bilingual lessons are drafted and the book is not yet published. A regression ties the roadmap count to the ten lesson IDs in the draft manifest and rejects the former one-lesson/missing-curriculum claim.
- The shared PostgreSQL references now name PostgreSQL 18 and use `/docs/18/` links, matching the lesson and local lab evidence. The regression checks every PostgreSQL documentation resource.
- Vietnamese quiz and final-test copy now uses learner-facing Vietnamese terms for the cited loan, learner, and progress nouns. The Lesson 01 translation no longer includes editorial status text. The equivalent English footer was also removed so review metadata stays in evidence rather than either learner-facing lesson. Since that English source changed, the Vietnamese lesson's `sourceHash` was refreshed.

## Red/green evidence

Environment: Node.js 24.24.0 and pnpm 12.28.0, invoked from the repository's pinned local toolchain.

Before the content corrections, the focused command

```sh
pnpm exec vitest run tests/unit/content/database-editorial-clarifications.test.ts
```

exited 1 with 3 failed and 3 passed tests, detecting all three correction groups. After the corrections, the same command passed 1 file and 6 tests.

The following checks passed after the final source-hash update:

- `pnpm validate:content` — zero stale `sourceHash` warnings.
- `pnpm validate:i18n` — English and Vietnamese keys match; all keys are used.
- `pnpm exec prettier --check` on the two roadmaps, shared resource list, affected Vietnamese assessment files, paired Lesson 01 files, and focused test — all matched files use the configured style.
- `git diff --check` and the scoped whitespace scan — no diagnostics.

No labs, databases, servers, external services, or production systems were used for these copy corrections.

## Read-only rereview follow-up: final-test terminology

The separate correction rereview noted a remaining generic use of “course” in Vietnamese option `db-final-q04-b`. The option actually refers to the schema identifier `course_id`; its copy now localizes the generic noun while preserving the identifier: “Đặt mã khóa học (`course_id`) là duy nhất trên toàn bảng ghi danh.” A focused regression was red first (1 failed, 6 skipped), then passed (1 passed, 6 skipped) with the pinned Node.js 24.24.0/pnpm 12.28.0 command:

```sh
pnpm exec vitest run tests/unit/content/database-editorial-clarifications.test.ts -t 'translates the generic course noun'
```

`pnpm validate:content` passed with zero stale source-hash warnings, and scoped Prettier passed for the changed final-test JSON, unit test, and this evidence file. The English/Vietnamese answer key and option IDs were unchanged; the book remains a draft.
