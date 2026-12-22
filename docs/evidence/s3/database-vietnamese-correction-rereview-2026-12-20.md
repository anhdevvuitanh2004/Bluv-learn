# Database Vietnamese correction rereview

- Date: 2026-12-20 (Asia/Ho_Chi_Minh)
- Type: Separate clean-context, read-only AI rereview of the four findings in [the original Vietnamese editorial review](database-vietnamese-editorial-review-2026-12-20.md), against the current content and [correction evidence](database-vietnamese-minor-corrections-2026-12-20.md).
- No tests, builds, servers, labs, databases, external checks, or edits were performed. This is not human editorial approval or publication authorization.

## Findings checked

| Original finding                                                                                                | Rereview result                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Roadmaps contradicted the ten-lesson manifest and implied missing or available content.                         | Resolved. Both EN/VI roadmaps say ten bilingual lessons are drafted and the book is unpublished. `content/books/database/book.json` lists ten lesson IDs and still has `status: "draft"`.        |
| Shared resource list pointed to PostgreSQL 17 while lessons use PostgreSQL 18.7.                                | Resolved. All PostgreSQL documentation resources use a PostgreSQL 18 title and `/docs/18/` URL.                                                                                                  |
| Vietnamese assessments used generic English nouns for loan, learner, and progress.                              | Resolved for the cited copy. The quiz uses “các bản ghi lượt mượn”; the final test uses “người học” and “tiến độ.” Remaining English model identifiers such as `learner_id` are identifier text. |
| Lesson 01 included learner-facing editorial/review-status footers and an unsupported “clear” translation claim. | Resolved. The cited EN and VI footer paragraphs are absent; review status remains in evidence.                                                                                                   |

The English Lesson 01 source hash independently recomputed as `90080e44fe05f88c044d74a31e20c896c09334d12211c342e3a7f04293419f1d`, matching the Vietnamese Lesson 01 `sourceHash`. No assessment IDs or answer keys were implicated in these corrections.

## New minor issue

`content/books/database/vi/final-test.json` option `db-final-q04-b` says “Chỉ định danh course duy nhất…”; here `course` is a generic learner-facing noun rather than a code identifier, while surrounding copy uses “khóa học.” Consider translating it to “khóa học.” This does not invalidate the prior corrections or change the assessment key.

## Disposition

All four original findings are resolved in the current source. The additional wording suggestion is minor. The Database book remains a draft; human Vietnamese editorial and security review remain separate gates under ADR 0009.
