# S3 content sync and progress-version migration evidence

- Date: 2026-12-15
- Scope: content identity/hash, immutable version persistence, migration constraints, S2 progress-version backfill, and the local `content:sync` command.
- Database image: `postgres:18.7`, digest `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`.
- Test runtime: Node.js `v24.24.0`, pnpm `12.28.0`, Vitest `5.1.2`. The runner used the ADR-pinned Node image index digest `sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8` and installed dependencies with `pnpm install --frozen-lockfile`.
- Database: synthetic `bluv_s0_test_s3_content_sync`; no production data, OAuth, email, or non-synthetic credential was used.

## Isolation

PostgreSQL ran in a disposable `--network none` container with no published port. The final verification mounted a temporary Docker named volume at `/var/run/postgresql` in both the database and Node test containers and connected through that private Unix socket. `docker inspect` reported `network=none` and `port-bindings={}`. Readiness succeeded through the socket. `select version()` returned `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on aarch64-unknown-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit`; `inet_server_addr()` returned `NULL`.

The first attempt to share a host-mounted socket through Docker Desktop produced a socket file on macOS but a refused host connection; that attempt ran no tests and its container and temporary socket directory were stopped and removed. The supported private Docker-volume socket was used for the final integration and sync runs.

## Verification results

The local PostgreSQL endpoint guard initially rejected PostgreSQL 18's loopback text `127.0.0.1/32`. The regression test was red at 2 failed/9 passed, and a real loopback query confirmed the `/32` form. The shared guard now validates and removes a valid CIDR suffix before checking the literal loopback address; purge uses the same helper. The purge unit regression accepts `127.0.0.1/32` and `::1/128` and rejects malformed masks and non-loopback CIDRs.

The first full PostgreSQL 18.7 integration run after migration failed 2 cases: the purge test compared the new CIDR-formatted address against bare strings, and the older S2 progress migration assertion did not expect S3's additive `content_version_id` column. Both expectations were corrected. The full integration suite then passed twice, including once through the private Unix socket:

```text
Test Files  6 passed (6)
Tests       28 passed (28)
```

The suite covered account-deletion/purge transactions, content sync and immutable versions, S0 content migration, S2 application rate limiting, progress transfer, and learning progress. Content sync specifically passed all four cases for empty migration/schema, hash reuse and version creation, PostgreSQL constraints/indexes, and exact-only progress backfill.

The actual local sync command was then run against the same PostgreSQL 18.7 image and a fresh synthetic database over the private Unix socket. It returned:

```text
No published books to sync; draft books were excluded. Backfilled 0 legacy progress row(s).
```

This confirms the existing Database draft is excluded by the default sync input. The draft was not promoted or made learner-visible.

## Teardown

After the integration and sync runs, PostgreSQL reported `inet_server_addr() = NULL`. Counts were zero for `books`, `content_versions`, `lesson_versions`, `lesson_translations`, `lesson_progress`, users, sessions, accounts, limiter buckets, and deletion proofs. The disposable PostgreSQL container was stopped, its temporary named socket volume was removed, and `lsof` found no listeners on TCP ports 5432 or 57439. No browser/app preview or production service was started or stopped for this verification.

The private test database and synthetic credentials are not retained. No publication, deployment, or production release is claimed.

## Repository verification

With the pinned Node.js 24.24.0 / pnpm 12.28.0 toolchain:

- `pnpm test` passed 36 Vitest files/314 tests and 8/8 Compose wrapper tests.
- `pnpm test:integration` passed 6 files/28 tests against PostgreSQL 18.7 over the private Unix socket.
- `pnpm typecheck` passed.
- `pnpm lint` exited 0 with one existing `@next/next/no-sync-scripts` warning in `src/components/theme-bootstrap.tsx:13`.
- `pnpm check:architecture` passed with 155 modules/366 dependencies and 111 source files; `pnpm test:architecture` passed, including the 13-module/4-client-entry browser boundary.
- `pnpm validate:content` passed with 0 stale source-hash warnings; `pnpm validate:i18n`, `pnpm check:ui-literals` (47 files), `pnpm test:i18n-checker`, environment-example checks, and E2E-isolation checks (115 source files, 13 production inputs, 2,081 build artifacts, zero forbidden matches) passed.
- `pnpm format:check`, `git diff --check`, and `pnpm build` passed.
