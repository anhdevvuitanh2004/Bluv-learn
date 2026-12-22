# S3 answer-key fixture and pre-submit response coverage correction

**Date:** 2026-12-20. This records the correction and local browser evidence for the [independent answer-key artifact audit](answer-key-artifact-audit-2026-12-20.md). It is not a substitute for the production artifact scan or a claim of clean development-server output.

## Findings addressed

The audit identified two Major gaps: fixture option IDs and visible labels revealed the correct selection; and browser coverage did not inspect quiz route RSC responses, final-test session/history responses, or S3-only grading canaries across pre-submit artifacts.

## Changes

- Lesson-quiz and final-test choices use opaque `opt_<16 hex characters>` IDs and neutral, locale-appropriate A–D labels. Correct positions are balanced and non-cyclic across questions; the same locale-neutral option IDs and answer remain stable in EN and VI. The correct-option mapping is retained only in test-side fixture data for seeding and selecting synthetic answers.
- Private lesson/final grading explanations carry distinct correct-answer and explanation canaries. Each correct-answer canary is attached to the option ID selected by the test-side `correctOptionId` mapping in both locales. They are absent from every captured pre-submit response; post-submit E2E checks require each canary on the single graded option marked `isCorrect` with the mapped ID.
- EN and VI E2E flows now capture the initial document, both client-side locale-switch RSC responses, lesson/final session JSON, and history JSON before the first submission. The tests require the exact outer/session/presentation/question/option key sets and reject answer-only fields and canaries.
- Focused unit regressions cover every lesson and final-test option label and ID in both locales, stable locale identity, opaque ID shape, and answer-position distribution that rejects a uniform or short-period pattern.

## Red/green and verification

- The original public-answer regression failed on the exposed value `s3-q01-correct Synthetic correct choice 1` before fixture IDs and labels were made neutral.
- The later position/identity regression was also red before the fixture change: the focused Vitest run reported 2 failures and 1 pass because IDs were sequential and all correct answers occupied the same option position.
- The mapped-canary regression was red before the source fix: the focused test failed 1/1 because the answer option for question 01 lacked its correct sentinel. After fixture correction, the focused unit suite passed 1 file/4 tests. It checks neutral public labels, hashed opaque IDs, stable EN/VI IDs, correct-sentinel placement for every lesson/final question in both locales, balanced position counts, and rejection of a uniform or short-cycle position pattern.
- The first browser run passed 3/5; the two quiz flows failed only because a post-submit retry-state assertion still referenced the old visible ID. The assertion was changed to use the private test mapping.
- After the mapped-canary E2E assertions were added, the first full run passed 4/5; the EN final-test case timed out in account creation while waiting for `#account-form-message` after a sign-up navigation, before quiz assertions. The exact EN final-test case then passed 1/1 in 46.7 seconds, and the final full `pnpm-native test:e2e:s3-quiz` run passed 5/5 in 1.4 minutes on Node.js 24.24.0 and pnpm 12.28.0. Coverage includes guest access and authenticated lesson/final assessments in both locales; the graded response now verifies the mapped option is the unique `isCorrect` option carrying its question’s canary. An earlier interim run after requiring non-empty captured bodies passed 4/5 and hit an Axe check before the localized document title had arrived; the check now waits for the title.
- Focused `pnpm-native exec vitest run tests/unit/quiz/fixture-public-options.test.ts` passed 1 file/4 tests, and `pnpm-native typecheck`, scoped ESLint, scoped Prettier check, and scoped `git diff --check` passed.
- The final runner reported `server stopped` and `Stopped isolated PostgreSQL for S3 quiz and confirmed its temporary cluster is offline`. The temporary root `/private/tmp/bluv-s3-quiz-eXJ9L5` was absent after teardown. `lsof -nP -iTCP:3210 -iTCP:3215 -sTCP:LISTEN` returned exit 1 with no output, confirming neither fixture port had a listener; a post-run process scan found no S3 runner, Next dev, or temporary PostgreSQL process.

## Clean-context rereview follow-up

The rereview found a Major weakness because the first opaque-ID version still made option position 1 correct for every question, and Minor gaps because the E2E tolerated unreadable RSC bodies, did not require both locale paths, and did not tie the correct-answer canary to the mapped graded option. The updated fixture spreads correct options evenly without a short 1–3 position cycle; public IDs are SHA-256-derived opaque values. The added unit regression verifies correct-canary placement across every lesson/final question and both locales. The post-submit E2E assertion verifies that the mapped option is the unique `isCorrect` option carrying that question’s sentinel. For each locale change, the test waits for the exact target URL and Flight response, waits for the response to finish, and reads its body before moving again. Both lesson and final-test assertions require their EN and VI RSC paths plus the corresponding session/history payloads.

## Runtime diagnostics and limits

During locale-switch navigation, Next development output repeatedly contained `Error: aborted` / `ECONNRESET` uncaught-exception diagnostics even though the RSC/API responses used by assertions completed successfully and the E2E suite passed. Console cleanliness is not claimed; the remaining server-side abort diagnostic is not swallowed by the test or treated as clean runtime output. A fresh production-build scan of `.next` chunks/source maps and the S3 client-boundary scanner are being verified separately; this E2E result alone does not establish artifact absence.

The fixture uses synthetic accounts and local PostgreSQL only. No external OAuth, credentials, production systems, or real mail were used.
