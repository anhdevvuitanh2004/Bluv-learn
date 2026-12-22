# S1 production build content isolation

## Finding

An ordinary production build with the unchanged Database draft manifest initially copied draft sources into `.next/standalone/content/books/database/` and recorded those files in the dynamic route `.nft.json` traces. The Docker runner already removed that directory and replaced it with validated published content, but the standalone build output itself violated the S1 requirement that draft content not enter production build artifacts.

## Correction

`next.config.ts` now applies `outputFileTracingExcludes` to every route with `./content/books/**/*`. The regular runtime reads only its database's published rows and then loads the matching published content files; the Docker build continues to add only the validated `published-content` context to the final runtime. The isolation checker rejects content files copied under `.next/standalone/content/books/` and any build trace that names a book source path, while allowing the serialized exclusion glob itself. This uses the documented Next.js output file tracing exclusions: [Next.js output configuration](https://nextjs.org/docs/pages/api-reference/config/next-config-js/output).

The negative regression was run before implementing the checker change and failed because the draft build artifact path produced no violation. After the fix, the test rejects a standalone draft file and an `.nft.json` trace containing the draft path, and accepts the configured `content/books/**/*` exclusion glob.

## Production build and route evidence

- Runtime: Node.js `24.24.0`, pnpm `12.28.0`, Next.js `16.5.1`, PostgreSQL `17.12` for the temporary empty catalog database.
- `pnpm build`: exit `0`; the unchanged production manifest remains `status: draft`.
- `pnpm test:e2e-isolation`: passed; negative fixtures reject forbidden environment flags/imports, answer sentinels, draft build files/traces, and forbidden production content input.
- `pnpm check:e2e-isolation`: `E2E isolation passed: 62 source files, 9 production content inputs, and 1699 build artifacts scanned; zero forbidden matches.`
- The generated `.next/standalone/server.js` exists and `.next/standalone/content/books` is absent. The build artifact scan found no draft lesson marker, title, or source path.
- An isolated PostgreSQL `17.12` database was created on loopback port `55443`, migrated with `pnpm db:migrate`, and left empty. Running `server.js` from `.next/standalone` on `127.0.0.1:3213` returned `200` for `/en` and `/vi`; both Database overview routes and both `01-relational-foundations` lesson routes returned `404`. The 404 bodies contained neither the English nor Vietnamese lesson title.
- The temporary standalone server and database container were stopped and removed. Ports `3213` and `55443` had no listeners afterward.

## Current-source Docker image

- Command: `pnpm docker:build --tag bluv-learn:s1-tracing-isolation-20261213`.
- Exit status: `0`. Content preparation reported `0 published book(s), 0 stale sourceHash warning(s)`; the Docker dependency layer was cached and the current production build succeeded.
- Local image/index digest: `sha256:bc6c3acd5efe176ed547352cbdab026de0fd49784a22fa4cb74260fec18f67bb` (`linux/arm64`, configured user `node`). BuildKit platform manifest: `sha256:d74df72e02e2ef3a3baa26b3db9938f3edc4fe5fa8e523d1cce957123c0bd976`.
- A read-only image inspection ran as UID `1000`; `/app/content/books` was empty, the Database manifest and lesson paths were absent, and 182 files under `/app/.next` contained no draft title, lesson ID, or `content/books/database/` path. The `--rm` inspection container was removed.
- The repository has no published book. This proves draft exclusion; positive published-book inclusion is not demonstrated. The image remains local and was not pushed or deployed.

## Verification after the boundary fix

- `pnpm test`: 18 Vitest files / 203 tests passed; Compose wrapper tests 8/8 passed.
- `pnpm exec playwright test --workers=2`: 52/52 passed in 1.8 minutes. `pnpm check:e2e-artifacts` retained and verified 10 S0 and 10 S1 axe reports.
- `pnpm typecheck`, `pnpm format:check`, `pnpm validate:content`, `pnpm validate:i18n`, `pnpm check:ui-literals`, `pnpm test:architecture`, and `pnpm check:architecture` passed. `pnpm lint` had zero errors and the existing warning at `src/components/theme-bootstrap.tsx:13`.
- The current-source Lighthouse run is recorded separately under `docs/evidence/s1/lighthouse/`; this output-tracing correction changes deployment packaging, not rendered routes. On 2026-12-13 the owner accepted Orca Browser for local UX review and waived further VoiceOver review. VoiceOver was not performed; no VoiceOver pass or formal conformance is claimed. Independent human Vietnamese editorial review remains open.
