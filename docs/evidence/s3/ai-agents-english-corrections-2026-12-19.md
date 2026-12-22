# Working with AI Agents English Editorial Corrections

Date: 2026-12-19

## Scope and changes

Repository edits were limited to the three affected English lessons, their three Vietnamese translations, and `tests/unit/content/working-with-ai-agents-quality.test.ts`.

- Lesson 03 now has a complete synthetic progress-import task card with two explicit acceptance clauses, an unresolved malformed-row rule, read/write paths and tool limits, prohibited actions, an ordered sample plan, and pass criteria tied to the supplied payloads and resulting rows.
- Lesson 05 now has a full synthetic bookmark feature brief and file/interface inventory, three candidate task cards, the shared `contracts.ts` ownership conflict and A↔B dependency cycle, a resolved ownership/dependency table, and concrete integration evidence to collect.
- Lesson 01 uses `prerequisites: ["none"]` in both locales. The regression test confirms the sentinel is accepted by the lesson frontmatter schema; `pnpm validate:content` also accepts the complete book with zero stale-hash warnings.
- Vietnamese `sourceHash` values were recalculated with the repository rule: SHA-256 over the full English source encoded as UTF-8 after converting CRLF/CR to LF, without trimming or Unicode normalization.

Updated Vietnamese hashes:

- `01-capabilities-and-limits`: `476a457199f1894cf18b42140d6254e9ec1ebf612aae94075823f6f199763d6c`
- `03-plans-and-acceptance-criteria`: `cc850695ceaea333d46444a47521c9e138b9fb55d9594dc0ff951cbc02176b1c`
- `05-delegation-and-parallel-boundaries`: `0c694e685e9d26f44482a4c2a149c18fc60d1e90be2d8066d94a03af55a29c43`

## Toolchain

Pinned tools supplied by the coordinator:

```text
$ PATH=/tmp/bluv-s0-toolchain/node-v24.24.0-darwin-arm64/bin:$PATH node --version
v24.24.0
$ PATH=/tmp/bluv-s0-toolchain/node-v24.24.0-darwin-arm64/bin:$PATH /tmp/bluv-s0-toolchain/corepack/v1/pnpm/12.28.0/pnpm-native --version
12.28.0
```

## Test-first red evidence

The focused regression test was added and run before editing the lessons. Output excerpt:

```text
$ PATH=/tmp/bluv-s0-toolchain/node-v24.24.0-darwin-arm64/bin:$PATH /tmp/bluv-s0-toolchain/corepack/v1/pnpm/12.28.0/pnpm-native exec vitest run tests/unit/content/working-with-ai-agents-quality.test.ts
RUN v5.1.2 /Users/tb/orca/workspaces/Bluv-learn/s0-implementation

❯ tests/unit/content/working-with-ai-agents-quality.test.ts (5 tests | 3 failed) 16ms
AssertionError: en lesson 01 prerequisites: expected [] to deeply equal [ 'none' ]
AssertionError: en lesson 03 task card includes src/import/progress.ts: expected '\nUse a synthetic request with two ac…' to contain 'src/import/progress.ts'
AssertionError: en lesson 05 inventory includes src/modules/bookmarks/contracts.ts: expected '\nUse a synthetic feature brief, file…' to contain 'src/modules/bookmarks/contracts.ts'
Test Files  1 failed (1)
Tests       3 failed | 2 passed (5)
```

During implementation, a few newly added regex assertions proved too dependent on exact English word order or on where a table placed evidence. Those assertions were corrected to check the supplied acceptance facts, shared paths, ownership, dependencies, and integration commands in both locales; existing assertions were not changed to suppress a behavior failure.

## Final checks

Focused regression:

```text
$ PATH=/tmp/bluv-s0-toolchain/node-v24.24.0-darwin-arm64/bin:$PATH /tmp/bluv-s0-toolchain/corepack/v1/pnpm/12.28.0/pnpm-native exec vitest run tests/unit/content/working-with-ai-agents-quality.test.ts
RUN v5.1.2 /Users/tb/orca/workspaces/Bluv-learn/s0-implementation
Test Files 1 passed (1)
Tests      5 passed (5)
Start at 23:52:30
Duration 118ms (import 65%, tests 20%, transform 10%, worker 5%)
exit_code=0
```

Content validation:

```text
$ PATH=/tmp/bluv-s0-toolchain/node-v24.24.0-darwin-arm64/bin:$PATH /tmp/bluv-s0-toolchain/corepack/v1/pnpm/12.28.0/pnpm-native validate:content
$ node scripts/validate-content.mjs
Content validation passed with 0 stale sourceHash warning(s).
exit_code=0
```

Scoped formatting:

```text
$ PATH=/tmp/bluv-s0-toolchain/node-v24.24.0-darwin-arm64/bin:$PATH /tmp/bluv-s0-toolchain/corepack/v1/pnpm/12.28.0/pnpm-native exec prettier --check content/books/working-with-ai-agents/en/lessons/01-capabilities-and-limits.mdx content/books/working-with-ai-agents/en/lessons/03-plans-and-acceptance-criteria.mdx content/books/working-with-ai-agents/en/lessons/05-delegation-and-parallel-boundaries.mdx content/books/working-with-ai-agents/vi/lessons/01-capabilities-and-limits.mdx content/books/working-with-ai-agents/vi/lessons/03-plans-and-acceptance-criteria.mdx content/books/working-with-ai-agents/vi/lessons/05-delegation-and-parallel-boundaries.mdx tests/unit/content/working-with-ai-agents-quality.test.ts
Checking formatting...
All matched files use Prettier code style!
exit_code=0
```

Whitespace check:

```text
$ git diff --check
(no output)
exit_code=0
```

All seven target paths were reported by `git status --short -- <paths>` as untracked (`??`) in this shared worktree. Therefore `git diff --check` checked the tracked diff only; scoped Prettier checked all seven target files. No other repository paths were edited for this task.

## Remaining review and limits

Human editorial, security, and legal review and publication approval remain separate and are not claimed here. No external network/source checks, full build, E2E run, release, or production operation was performed, per task instructions.
