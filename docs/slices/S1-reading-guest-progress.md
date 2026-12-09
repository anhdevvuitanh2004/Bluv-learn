# S1 — Reading and Guest Progress

## 1. Goal

Deliver the reader and same-device guest-progress behavior for the first Database lesson in English and Vietnamese. S1 content remains a draft and is not published; S3 completes the Database book to the launch target of 8–12 lessons, validates its required final test, and marks the release candidate publishable. Production release remains owner-approved. The Testing and Working with AI agents books remain separate S3a/S3b content slices.

## 2. In scope / out of scope

**In scope:** draft Database book metadata and roadmap in `en`/`vi`; first draft lesson in both locales at reference quality; side table of contents, reading time, code-copy control, previous/next navigation, explicit mark-complete action, guest completion stored on the same device in localStorage, guarded JSON export/import, per-locale search, responsive/accessibility behavior, missing-translation fallback notice. Exercise draft content through a test-only reader harness that is absent from production builds.

**Out of scope:** Accounts, server synchronization, cross-device progress, quizzes or mastery scores, additional Database lessons beyond the first, the Testing/AI-agent books, and later social features. S1 local progress is not server-canonical.

## 3. Acceptance criteria

- **Given** the test-only harness loads the Database draft roadmap or first lesson in `en` or `vi`, **when** the reader renders, **then** it has localized metadata, navigation, reading time, side TOC, code copy, previous/next links, and the locale-specific content or a visible English fallback notice. This harness is unavailable in production.
- **Given** a guest reads a lesson, **when** they explicitly activate “mark complete,” **then** the locale-neutral lesson ID is saved locally as complete; merely opening or scrolling a lesson does not mark it complete.
- **Given** a guest reloads or switches the same lesson between `en` and `vi`, **when** local state is available, **then** lesson identity and completion persist on that device and are not duplicated by locale.
- **Given** localStorage is unavailable, corrupt, or contains invalid imported data, **when** the reader loads or imports, **then** it remains usable, reports a localized recoverable status, and does not crash or mark arbitrary lessons complete.
- **Given** the visitor exports progress or imports a JSON file, **when** the action completes, **then** export contains only locale-neutral completed lesson IDs and import validates against known IDs, merges locally without duplicates, and shows a summary; no quiz scores or attempts are represented.
- **Given** a visitor searches while using either locale in the test-only harness, **when** the query runs, **then** results are limited to that locale's available draft content (English fallback is clearly identified) and generate locale-prefixed lesson URLs for post-publication routing.
- **Given** the Database book is still in S1 draft status, **when** a production catalog, route build, or content sync runs, **then** the book and its lessons are excluded, its routes are absent from the production route manifest and return not found, and no Database content is synced as published content.
- **Given** S1 validates the Database draft before it has a final test, **when** `validate:content` runs, **then** it checks every present draft file and permits the absent final test only for draft status; promotion to `published` fails until the complete bilingual book and valid 20-question final test meet the publication rules.
- **Given** test-only reader cases need Database draft content, **when** the E2E test build runs, **then** the test-only harness can exercise both locales and progress behavior but is absent from the production build and route manifest.
- **Given** the Database book is still a draft, **when** S3 has not completed its content, final-test validation, and review acceptance, **then** production catalog generation, learner routes, and content sync continue to exclude it. Even after the S3 gate, production visibility requires the owner's release approval.
- **Given** the reader is used by keyboard or assistive technology at mobile/desktop sizes, **when** controls, copy, search, import, or completion status change, **then** focus is visible and names/errors/status updates are accessible. Automated accessibility scans target zero critical/serious findings and the primary flow is manually reviewed with VoiceOver; no formal conformance is claimed.
- **Given** the documented Lighthouse run settings and named routes are used, **when** performance is measured, **then** each named route scores at least 90 in the Performance category. Record routes, viewport, run settings, and raw evidence.

## 4. Data changes

- Add the Database book's locale-neutral `book.json` with `status: draft`, localized `book.meta.json`, roadmap, first lesson, and resources in the repository content layout. Keep this draft excluded from production catalog generation, public learner routes, and content sync until S3 meets its publication gate. S3 may change the release-candidate source status after the full gate; production visibility still requires owner-approved release.
- Guest state is a versioned localStorage record keyed by locale-neutral book/lesson IDs, with defensive parse/write handling. It is not written to the database in S1.
- Completion is an explicit user action. Quiz mastery (at least 70%) is a separate status introduced with S3 and must not be inferred from completion.

## 5. Routes/APIs, authorization, and rate limits

- No production learner-facing Database routes are exposed in S1; requests for `/{locale}/books/database` and `/{locale}/books/database/lessons/{lesson}` return not found while the book is draft. Reader UI is exercised through the test-only harness. S3 may expose these routes in the validated release candidate after the Database publication gate passes; production exposes them only in an owner-approved release. The locale-specific search interaction is selected during implementation and must follow the same publication filter.
- No server write API, account requirement, or auth rate limit exists in S1. Search requests, if server-backed, must be bounded and rate-limited according to the implementation plan; do not accept arbitrary file paths or unbounded queries.
- Export/import is a browser action; imported client state is untrusted and is not evidence of mastery or quiz completion.

## 6. Security risks and mitigations

- Validate export/import shape, size, and lesson IDs; treat localStorage as attacker-controlled. Never parse imported data as executable markup or render it with unsafe HTML.
- Keep answer keys and grading data out of rendered props/bundles. Protect any search endpoint from oversized queries and injection through parameterized queries if applicable.
- Sanitize links and rendered content; content accuracy/security review checks examples and external references. The same-device guest data does not contain secrets or account data.
- Apply security headers, logging redaction, and prompt-injection-as-data rules from S0.

## 7. i18n impact

All routes are locale-prefixed. English is source of truth; Vietnamese is reviewed translation. Localize all reader controls, search, validation/error/status text, reading-time formatting, metadata, and fallback notice. Stable locale-neutral lesson IDs preserve progress when switching languages. Translation `sourceHash` uses the exact documented normalization policy; refresh before publishing or record an approved waiver.

## 8. Test plan

- Unit: local progress parser/serializer, explicit completion, ID deduplication, invalid data handling, and locale-neutral state behavior.
- Integration: no server persistence is introduced; if search uses an API, test its validation, locale restriction, result bounds, and query safety.
- E2E: use the test-only harness for draft Database content to read, mark complete, reload, change locale, export/import, simulate localStorage failure, search in both locales, and show fallback notice.
- Publication gate: verify the draft book is absent from the production catalog, route manifest, and content sync; its public routes return not found; and the test-only harness is absent from the production build.
- Accessibility: keyboard-only navigation and visible focus, accessible names/errors/status, automated scans at desktop/mobile with zero critical/serious findings, and manual VoiceOver pass.
- Performance: Lighthouse >=90 for named routes under identical recorded viewport/settings. Do not invent versions or claim checks without output.
- Content/i18n validation includes source and translation completeness, metadata, links/code examples, and translation hash warning counts.
- Draft-validation tests cover present-file schema/consistency checks, permitted missing final test only for draft status, draft exclusion from public catalogs/routes/sync, and failed promotion without a valid complete final test.

## 9. Deploy and rollback

Deploy the reader and guest-progress behavior through the approved staging pipeline without publishing Database draft content. Production catalog generation, learner routes, and content sync must keep the Database book excluded until S3's publication gate passes; a production release that exposes the book still requires owner approval. No database migration is required for guest progress. Keep local data schema versioned; if a future release cannot read an older local format, preserve the record and show a recoverable message rather than silently deleting it. Rollback uses the prior app image/tag; do not overwrite browser data.

## 10. Open questions

- Identify exact Lighthouse routes, viewport, throttling/run settings, and accessibility scanner in the implementation plan using the versions selected in G0.4/S0.
- Confirm who reviews Vietnamese content before publication.
- Choose whether search runs entirely over built content or through a bounded endpoint during implementation; record the small choice in assumptions if it affects behavior.

## 11. Definition of done

The first Database draft lesson and roadmap are reviewed in both locales; guest completion, same-device persistence, export/import, search, fallback, and navigation meet the acceptance criteria through the test-only harness. Tests prove the draft Database book is excluded from the production catalog, routes, and content sync and that the harness is absent from the production build. Applicable lint, typecheck, tests, content/i18n validation, boundary check, and build run successfully with real output. Accessibility and Lighthouse evidence is recorded. No account/server-progress behavior is implied.
