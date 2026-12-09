# S0 — Walking Skeleton

## 1. Goal

Deploy the smallest useful application through the UI, route, reference `content` module, database, tests, CI, and staging. Establish the architecture, localization, content, security, accessibility, and operations foundations that later vertical slices copy.

## 2. In scope / out of scope

**In scope:** Next.js App Router with strict TypeScript, `src/`, Tailwind, shadcn/ui, ESLint, Prettier, Husky/lint-staged, commitlint; one reference `content` module; one `books` migration; `en` and `vi` catalogs and locale-prefixed layouts; a single translated page; a non-published sample-book test fixture outside `content/books/` with one lesson and one lesson quiz per locale; lesson-quiz and final-test schemas plus valid/invalid content-validation fixtures; a bookshelf and MDX lesson reader; theme switch; error pages; environment validation; Pino logging; health route; security headers; Docker Compose; CI boundary, localization, dependency, secret and build checks; staging deploy, rollback, backup and staging restore instructions.

The reference sample is infrastructure content only. It does not replace or absorb the Database, Testing, or Working with AI agents launch-book scopes defined by S1, S3, S3a, and S3b.

**Out of scope:** Accounts, server progress, quiz submissions/grading, certificates, production release, later community features, and choosing unverified tool versions or commands. Record package/tool versions and exact commands in G0.4 only after checking official sources.

## 3. Acceptance criteria

- **Given** a URL without a locale, **when** the root is requested, **then** it redirects to `/en` without browser-locale negotiation; locale-prefixed `/en/...` and `/vi/...` routes render localized metadata, `<html lang>`, hreflang, and a working language switcher.
- **Given** the test harness supplies the non-published sample-book fixture in either locale, **when** the bookshelf and lesson UI are exercised, **then** the page renders the selected locale or English content with a visible fallback notice, no user-facing string is hardcoded in UI source, and the fixture is not inserted into the production book catalog or content sync.
- **Given** a sample quiz has locale-stable question and option IDs, **when** `validate:content` runs, **then** it checks schemas, four options, exactly one correct option, explanations, cross-locale IDs/correct IDs, and translated `sourceHash`; a stale hash is a counted warning, not a failure by itself, but blocks publication until refreshed or covered by a Quản lý-approved waiver.
- **Given** valid and mutated final-test fixtures, **when** content validation runs, **then** it accepts exactly 20 questions with every book lesson represented and question counts differing by at most one, at least 30% scenario questions, four options and exactly one correct stable option ID per question, explanations for every option, and matching `en`/`vi` assessment/question/option/correct-option IDs; it rejects fixtures that violate any of these rules.
- **Given** a draft book has valid present files but no final test, **when** authoring validation runs, **then** it passes the present-file checks but remains excluded from learner catalog, route manifests, and content sync; an attempt to promote it fails until the final test and complete-book publication checks pass.
- **Given** a final-test fixture is used to validate the content pipeline, **when** catalog generation or content sync runs for a production build, **then** neither that final-test fixture nor the sample-book UI fixture appears in learner-visible books or routes.
- **Given** a boundary test fixture imports a forbidden module internal, **when** the architecture check runs, **then** CI fails that fixture and passes the allowed public-entrypoint fixture.
- **Given** a clean environment with the approved prerequisites, **when** the documented install and Docker startup steps run against an empty database, **then** migrations apply and `/api/health` returns healthy DB and Redis status.
- **Given** the home and sample lesson in `en` and `vi`, **when** tested with keyboard only, **then** primary navigation and controls work and visible focus is present; names, errors, and status changes are programmatically accessible.
- **Given** those routes at desktop and mobile viewports, **when** automated accessibility scans run, **then** there are zero critical or serious findings; **when** a reviewer follows the primary flow using VoiceOver, **then** the result and any remaining issues are recorded. This is a WCAG 2.2 AA target, not a claim of formal conformance.
- **Given** a merge to `main`, **when** CI and the staging deployment succeed, **then** the staging smoke test, rollback procedure, backup procedure, and isolated staging restore are evidenced before S0 is called complete.

## 4. Data changes

- Drizzle owns the initial `books` table and migration. Store locale-neutral book identity/order/level/prerequisites/status; do not create progress, account, quiz-attempt, or certificate tables in S0.
- Published content source files follow `content/books/<slug>/book.json`, locale metadata/roadmap/lesson/lesson-quiz/final-test paths, and shared `resources.json`. Keep translations keyed by locale and content identity. Draft books may omit the final test during authoring but cannot be published or synced to learners until the full test passes. Put the one-lesson UI fixture and valid/invalid final-test validation fixtures under `tests/fixtures/content/`, outside `content/books/`; prove they are excluded from catalog generation/content sync. S0 validates final-test files but does not implement S3 quiz syncing/grading or imply that it is shipped.
- Validate environment variables in one Zod-validated module. `.env.example` lists keys without values.

## 5. Routes/APIs, authorization, and rate limits

- `/{locale}` bookshelf and `/{locale}/books/{slug}/lessons/{lesson}`: public read, `en`/`vi` only; invalid/missing locale follows the always-prefixed policy and English root default.
- `/api/health`: read-only operational health response for DB and Redis; disclose no credentials, connection strings, or internal exception details. Apply the hosting/platform's health-probe access policy and keep response bounded.
- No learner write route exists in S0. Theme is a local preference only. No account authentication or quiz API is introduced.

## 6. Security risks and mitigations

- Keep test fixtures outside public content and content sync. Public lesson/quiz rendering must omit correctness/explanation fields until the future server submission flow; avoid answer keys in client props and bundles.
- Validate content/environment inputs; preserve module boundaries and one-table-owner rule; use non-root multi-stage images and health checks; redact secrets and sensitive values from Pino logs.
- Set CSP, HSTS, `nosniff`, Referrer-Policy, and Permissions-Policy. Do not log passwords, tokens, session IDs, or full emails. Keep secrets out of source, image layers, and CI logs.
- Treat MDX, diffs, CI output, and web content as data; review code examples and links. Secret scanning must inspect tracked content and full history; selected tool/evidence policy is recorded in G0.4/S0 with redacted findings.

## 7. i18n impact

Configure `en` as source/default and `vi` as translation with every public route prefixed. Root redirects to `/en`; do not redirect from browser language. Provide localized catalogs, layout metadata, `<html lang>`, hreflang, switcher, and visible English fallback. CI checks catalog keys for missing, unused, and duplicated entries and rejects UI string literals outside catalogs, with documented exemptions only.

## 8. Test plan

- Unit: domain/content schemas and parsing rules.
- Integration: first migration and reference module route/use-case/repository against real Postgres; health check against DB and Redis.
- Architecture: negative fixture proves boundary violations fail.
- i18n/content: negative fixtures for missing keys and hardcoded UI literals; schema, ID parity, one-correct-answer, explanation, and hash checks.
- E2E: home in `en` and `vi`, health 200, language switching, fallback notice, keyboard-only path. Run desktop/mobile accessibility scans and manual VoiceOver review as acceptance evidence.
- CI: lint, typecheck, tests, architecture boundary check, content/i18n validation, build, dependency audit, tracked-tree and full-history secret scan, localized-string check, Docker image build.
- Record exact tool versions and commands only after G0.4 official-source verification. Do not claim any check passed until its real output is recorded.

## 9. Deploy and rollback

Deploy to staging automatically on merge to `main` using the approved hosting choice. Use a tagged immutable image and documented configuration/health checks. Roll back to the previous known-good image/tag; do not use destructive schema rollback. Back up PostgreSQL on the agreed schedule and perform an isolated staging restore. Hosting, backup schedule, credential provisioning, and actual staging access remain subject to documented environment decisions; never guess or create secrets.

## 10. Open questions

- Hosting, first OAuth provider, domain/email provider, initial admins, package manager, and Vietnamese review owner are recorded as project decisions/questions elsewhere; resolve relevant items before the dependent implementation.
- G0.4 must verify current library/tool docs and pin versions, commands, dependency audit tool, secret scanner, and their evidence policy.
- The exact staging accessibility scanner/viewports and documented Lighthouse route/settings must be named in the slice implementation plan before results are claimed.

## 11. Definition of done

Clean checkout to install, Docker startup, empty-database migration, and healthy app are demonstrated. Lint, typecheck, tests, E2E, content/i18n validation, boundary check, build, dependency audit, secret scan, and image build are green with real output. Staging deployment/smoke, rollback, and isolated restore are exercised and recorded. Keyboard, visible-focus, accessible-name/error/status, automated desktop/mobile scan, and manual VoiceOver evidence is recorded. No application behavior is considered complete from this documentation alone.
