# Testing English Editorial Corrections — Evidence

Date: 2026-12-19

## Changes

- Reworked Testing lessons 01, 03, 04, 05, 06, and 07 in English and Vietnamese as complete paper labs with their starting facts and checkable expected results embedded. Removed reliance on an absent scaffold, database/browser fixture, CI bundle, and `./scoring` module; the examples do not claim to run against an app or database.
- Updated lesson 02 and final-test q04 in both locales with the repository rule: five accepted submissions per assessment and immutable content version in a rolling 24-hour window, 60-second cooldown, rejected submissions do not consume attempts, and the exact 24-hour expiry boundary.
- Set lesson 01 prerequisites to `["none"]` in both locales.
- Replaced grouped distractor feedback in the integration quiz and final-test questions q04/q15 with option-specific explanations in both locales.
- Refreshed Vietnamese source hashes for all seven Testing lessons. Did not edit `docs/status.md` or files outside the assigned Testing content and focused quality test scope.

## Regression test recorded red before content edits

Command:

```sh
PATH=/opt/homebrew/opt/node@24/bin:$PATH node_modules/.bin/vitest run tests/unit/content/testing-editorial-quality.test.ts
```

Observed output summary:

```text
RUN  v5.1.2 /Users/tb/orca/workspaces/Bluv-learn/s0-implementation
❯ tests/unit/content/testing-editorial-quality.test.ts (4 tests | 4 failed) 7ms
Tests 4 failed (4)
```

The four red cases exposed missing self-contained lab framing, incomplete attempt policy, the missing `none` prerequisite sentinel, and generic integration-quiz distractor feedback. Subsequent inspection showed this PATH resolved to Node.js 25.4.0, not the requested 24.24.0.

## Final verification

The available local Node 24 binary used for final checks was Node.js 24.5.0. The cached pnpm package was exactly 12.28.0; its pnpm 12.28.0 launcher was used because the Corepack shim expected a missing `pnpm.cjs` file. The requested Node.js 24.24.0 was not available locally; `/opt/homebrew/opt/node@24/bin/node` also reported 25.4.0.

Focused regression test:

```text
node --version: v24.5.0
pnpm --version: 12.28.0
RUN v5.1.2 /Users/tb/orca/workspaces/Bluv-learn/s0-implementation
Test Files 1 passed (1)
Tests 4 passed (4)
```

Content validation:

```text
$ node scripts/validate-content.mjs
Content validation passed with 0 stale sourceHash warning(s).
```

Scoped formatting check covered the focused test, all Testing EN/VI lesson files, both lesson 04 quizzes, and both final tests:

```text
Checking formatting...
All matched files use Prettier code style!
```

`git diff --check` exited 0 with no output. The Testing book and focused test were already untracked in the initial workspace, so the scoped Prettier check also covered those files directly.

## Remaining issues and limits

- To meet the exact requested runtime, rerun the checks with Node.js 24.24.0 when that runtime is available; final green checks here used Node.js 24.5.0 and pnpm 12.28.0.
- Full build, E2E, external network/source checks, and release/production operations were not run as instructed.
- Human editorial, security, legal, and publication approvals remain separate gates.
