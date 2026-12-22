# Testing Vietnamese minor-correction evidence

Date: 2026-12-20

## Scope

This note records corrections for the two Minor findings in the [independent Vietnamese editorial review](testing-vietnamese-editorial-review-2026-12-20.md). The review and this correction pass are AI evidence; neither is human editorial approval, translation sign-off, or authorization to publish. The Testing book remains a draft.

## Corrections

- The Vietnamese lesson 06 paper fixture now calls its completion control “Đánh dấu hoàn thành,” matching the same action in Vietnamese lesson 01. A regression checks both lesson files and rejects the former “Hoàn tất bài học” variant.
- The English and Vietnamese lesson 06 summaries of WCAG 2.2 Success Criterion 2.1.1 now include the keystroke-timing requirement and the exception for functions whose input depends on the path of movement rather than only its endpoints. The EN/VI regression checks both parts of the summary.
- The English lesson 06 source changed, so the Vietnamese frontmatter `sourceHash` was refreshed to the normalized English SHA-256 `871ad5ce458728c09bc2b150f67e0497f8071270ed8279c695e65cfe0f440548`.

## Verification

The two focused assertions were run first against the uncorrected copy with Node.js 24.24.0 and pnpm 12.28.0:

```text
pnpm exec vitest run tests/unit/content/testing-editorial-quality.test.ts -t 'one Vietnamese completion-control label|movement-path exception'
Exit 1: 2 failed, 8 skipped
```

After the copy and hash corrections:

```text
pnpm exec vitest run tests/unit/content/testing-editorial-quality.test.ts
Exit 0: 1 file, 10 tests passed

pnpm validate:content
Exit 0: 0 stale sourceHash warnings

pnpm exec prettier --check content/books/testing/en/lessons/06-e2e-journeys-localization-and-accessibility.mdx content/books/testing/vi/lessons/06-e2e-journeys-localization-and-accessibility.mdx tests/unit/content/testing-editorial-quality.test.ts
Exit 0: all matched files use Prettier code style
```

An `awk` trailing-whitespace scan of those three files produced no matches. No route, API, schema, assessment answer, or status file was changed. No external service, browser, database, full build, or full suite was used for this narrow correction.
