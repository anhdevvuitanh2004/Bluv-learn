# S1 — Reading and Guest Progress

## 1. Goal

Deliver the first production-quality Database learning path in English and Vietnamese, with accessible lesson navigation, local reading progress, and locale-specific search. This slice establishes the first Database lesson; S3 completes the Database book to the launch target of 8–12 lessons. The Testing and Working with AI agents books remain separate S3a/S3b content slices.

## 2. In scope / out of scope

**In scope:** Database book metadata and roadmap in `en`/`vi`; first lesson in both locales at reference quality; side table of contents, reading time, code-copy control, previous/next navigation, explicit mark-complete action, guest completion stored on the same device in localStorage, guarded JSON export/import, per-locale search, responsive/accessibility behavior, missing-translation fallback notice.

**Out of scope:** Accounts, server synchronization, cross-device progress, quizzes or mastery scores, additional Database lessons beyond the first, the Testing/AI-agent books, and later social features. S1 local progress is not server-canonical.

## 3. Acceptance criteria

- **Given** a visitor opens the Database roadmap or first lesson at `/en/...` or `/vi/...`, **when** the page renders, **then** it has localized metadata, navigation, reading time, side TOC, code copy, previous/next links, and the locale-specific content or a visible English fallback notice.
- **Given** a guest reads a lesson, **when** they explicitly activate “mark complete,” **then** the locale-neutral lesson ID is saved locally as complete; merely opening or scrolling a lesson does not mark it complete.
- **Given** a guest reloads or switches the same lesson between `en` and `vi`, **when** local state is available, **then** lesson identity and completion persist on that device and are not duplicated by locale.
- **Given** localStorage is unavailable, corrupt, or contains invalid imported data, **when** the reader loads or imports, **then** it remains usable, reports a localized recoverable status, and does not crash or mark arbitrary lessons complete.
- **Given** the visitor exports progress or imports a JSON file, **when** the action completes, **then** export contains only locale-neutral completed lesson IDs and import validates against known IDs, merges locally without duplicates, and shows a summary; no quiz scores or attempts are represented.
- **Given** a visitor searches while using either locale, **when** the query runs, **then** results are limited to that locale's available content (English fallback is clearly identified) and link to locale-prefixed lesson routes.
- **Given** the reader is used by keyboard or assistive technology at mobile/desktop sizes, **when** controls, copy, search, import, or completion status change, **then** focus is visible and names/errors/status updates are accessible. Automated accessibility scans target zero critical/serious findings and the primary flow is manually reviewed with VoiceOver; no formal conformance is claimed.
- **Given** the documented Lighthouse run settings and named routes are used, **when** performance is measured, **then** each named route scores at least 90 in the Performance category. Record routes, viewport, run settings, and raw evidence.

## 4. Data changes

- Add the Database book's locale-neutral `book.json`, localized `book.meta.json`, roadmap, first lesson, and resources in the repository content layout.
- Guest state is a versioned localStorage record keyed by locale-neutral book/lesson IDs, with defensive parse/write handling. It is not written to the database in S1.
- Completion is an explicit user action. Quiz mastery (at least 70%) is a separate status introduced with S3 and must not be inferred from completion.

## 5. Routes/APIs, authorization, and rate limits

- Public localized routes: `/{locale}/books/database`, `/{locale}/books/database/lessons/{lesson}`, and the locale-specific search route/interaction selected during implementation.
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
- E2E: read, mark complete, reload, change locale, export/import, localStorage failure, search in both locales, and fallback notice.
- Accessibility: keyboard-only navigation and visible focus, accessible names/errors/status, automated scans at desktop/mobile with zero critical/serious findings, and manual VoiceOver pass.
- Performance: Lighthouse >=90 for named routes under identical recorded viewport/settings. Do not invent versions or claim checks without output.
- Content/i18n validation includes source and translation completeness, metadata, links/code examples, and translation hash warning counts.

## 9. Deploy and rollback

Ship as a public web slice through the approved staging pipeline. No database migration is required for guest progress. Keep local data schema versioned; if a future release cannot read an older local format, preserve the record and show a recoverable message rather than silently deleting it. Rollback uses the prior app image/tag; do not overwrite browser data.

## 10. Open questions

- Identify exact Lighthouse routes, viewport, throttling/run settings, and accessibility scanner in the implementation plan using the versions selected in G0.4/S0.
- Confirm who reviews Vietnamese content before publication.
- Choose whether search runs entirely over built content or through a bounded endpoint during implementation; record the small choice in assumptions if it affects behavior.

## 11. Definition of done

The first Database lesson and roadmap are reviewed in both locales; guest completion, same-device persistence, export/import, search, fallback, and navigation meet the acceptance criteria. Applicable lint, typecheck, tests, content/i18n validation, boundary check, and build run successfully with real output. Accessibility and Lighthouse evidence is recorded. No account/server-progress behavior is implied.
