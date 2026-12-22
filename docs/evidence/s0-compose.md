# S0 local Docker and Compose evidence

Date: 2026-12-10 (Asia/Ho_Chi_Minh)

## Runtime and images

- Docker Engine: 29.0.1; Docker Compose: v2.40.3-desktop.1; host platform: linux/arm64 containers.
- Node base: `node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8`.
- The runner and migration targets built successfully with that digest-pinned base:

  ```sh
  docker build --build-arg NODE_IMAGE=node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 --target runner --tag bluv-learn-s0-app-local:20261210 .
  docker build --build-arg NODE_IMAGE=node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 --target migration --tag bluv-learn-s0-migration-local:20261210 .
  ```

- Both image inspections reported `Config.User=node`. Running `pnpm --version` in the migration image with `--network none` printed `12.28.0`, confirming the prepared Corepack cache is readable without a registry fetch.

## Synthetic Compose check

The isolated project was `bluv-s0-compose-20261210-01`, with a temporary ignored synthetic env file named `.env.compose.s0-20261210.local`. Its values are intentionally not recorded. Service images were PostgreSQL `18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` and Redis `8.12.2@sha256:ff2d5c1a874e9405c678240a9ba675906e78947d50cd564d34bcf6ba4c6125da`.

The direct `docker compose` commands in the original table are historical evidence from before the wrapper was added; they are not the current runbook entrypoint. Current commands use `pnpm compose -- ...`, which validates every service image reference before spawning Docker. The 2026-12-10 wrapper/Caddy run below uses a new project, separate loopback host ports, and synthetic state; it does not touch the retained `bluv-s0-compose-20261210-01_postgres_data` volume.

Commands and observed results:

| Command                                                                                                                                                        | Result                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `docker compose --project-name bluv-s0-compose-20261210-01 --env-file .env.compose.s0-20261210.local --file docker-compose.yml config --quiet`                 | Exit 0; no diagnostics.                                                                         |
| `docker compose --project-name bluv-s0-compose-20261210-01 --env-file .env.compose.s0-20261210.local --file docker-compose.yml up --detach postgres redis app` | Exit 0. Migration completed as `node` with exit 0; PostgreSQL, Redis, and app reported healthy. |
| `docker inspect --format 'user={{.Config.User}} status={{.State.Status}} exit={{.State.ExitCode}}' bluv-s0-compose-20261210-01-migrate-1`                      | `user=node status=exited exit=0`.                                                               |
| Health probe executed inside the synthetic app container                                                                                                       | `200 {"status":"ok","dependencies":{"postgres":"ok","redis":"ok"}}`.                            |
| Isolated PostgreSQL version/catalog query                                                                                                                      | `18.7`; tables `book_translations` and `books` were present after migration.                    |
| `docker compose --project-name bluv-s0-compose-20261210-01 --env-file .env.compose.s0-20261210.local --file docker-compose.yml stop`                           | Services stopped without removing volumes.                                                      |

After stopping, `docker ps -a --filter label=com.docker.compose.project=bluv-s0-compose-20261210-01 --format '{{.Names}} {{.Status}}'` showed all four project containers exited, including `migrate` exit 0. `docker volume ls --filter label=com.docker.compose.project=bluv-s0-compose-20261210-01 --format '{{.Name}}'` showed the retained volume `bluv-s0-compose-20261210-01_postgres_data`. The temporary env file was removed; no credential or connection-string value is included here. The system PostgreSQL service was not used for this Compose run.

This verifies a local synthetic app/database/cache stack and migration. It does not verify remote CI, Caddy/edge, staging deployment, production access, backups, restore, or rollback.

## Compose image preflight and local Caddy edge check

The wrapper tests passed: `pnpm test:compose-image-refs` reported 8 tests, 8 passed, 0 failed. They cover valid digest-pinned refs for all five services, each missing ref, tag-only refs, malformed refs, env-file loading, rejection before Docker invocation (invalid refs and multiple env files), and successful argument forwarding. `pnpm test` includes this Node test command after Vitest so CI's existing test step runs the wrapper tests.

The approved Caddy `2.11.9` digest was not cached before this check, so the same ADR-approved image was pulled by digest:

```text
$ docker pull caddy:2.11.9@sha256:05d7be1eb161002c57802c6e55758fb833decec4de0ad085a91306d42c7dba41
Digest: sha256:05d7be1eb161002c57802c6e55758fb833decec4de0ad085a91306d42c7dba41
Status: Downloaded newer image for caddy@sha256:05d7be1eb161002c57802c6e55758fb833decec4de0ad085a91306d42c7dba41
```

The isolated project `bluv-s0-caddy-edge-20261210-01` used approved digest-pinned PostgreSQL, Redis, local runner/migration builds, and Caddy images. Its synthetic env file and port override are not retained. Caddy host ports mapped only to `127.0.0.1:18080` and `127.0.0.1:18443`.

| Command                                                                                                                                                                                                                                               | Result                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `pnpm compose -- --project-name bluv-s0-caddy-edge-20261210-01 --env-file /tmp/bluv-s0-caddy-20261210-2EB6Yf/compose.env --file docker-compose.yml --file /tmp/bluv-s0-caddy-20261210-2EB6Yf/ports.override.yml config --quiet`                       | Exit 0; no diagnostics.                                                                                           |
| `pnpm compose -- --project-name bluv-s0-caddy-edge-20261210-01 --env-file /tmp/bluv-s0-caddy-20261210-2EB6Yf/compose.env --file docker-compose.yml --file /tmp/bluv-s0-caddy-20261210-2EB6Yf/ports.override.yml up --detach postgres redis app caddy` | Exit 0; PostgreSQL became healthy, Redis became healthy, migration exited, app became healthy, and Caddy started. |
| `curl --silent --show-error --head --header 'Host: localhost' http://127.0.0.1:18080/en`                                                                                                                                                              | `HTTP/1.1 200 OK`; `Via: 1.1 Caddy`; no `Strict-Transport-Security` header.                                       |
| `curl --silent --show-error --head --insecure https://localhost:18443/en`                                                                                                                                                                             | `HTTP/2 200`; `via: 1.1 Caddy`; `strict-transport-security: max-age=31536000`.                                    |
| `pnpm compose -- --project-name bluv-s0-caddy-edge-20261210-01 --env-file /tmp/bluv-s0-caddy-20261210-2EB6Yf/compose.env --file docker-compose.yml --file /tmp/bluv-s0-caddy-20261210-2EB6Yf/ports.override.yml down`                                 | Exit 0; containers and project networks were removed; no `--volumes` option was used.                             |

After teardown, `docker volume ls --filter label=com.docker.compose.project=bluv-s0-caddy-edge-20261210-01 --format '{{.Name}}'` printed:

```text
bluv-s0-caddy-edge-20261210-01_caddy_config
bluv-s0-caddy-edge-20261210-01_caddy_data
bluv-s0-caddy-edge-20261210-01_postgres_data
```

`docker ps -a --filter label=com.docker.compose.project=bluv-s0-caddy-edge-20261210-01 --format '{{.Names}} {{.Status}}'` printed no rows. The smoke confirms the local Caddyfile's HTTP/no-HSTS and HTTPS/HSTS behavior only; it is not a staging HTTPS smoke and does not close the S0 release gate.

## 2026-12-20 current dirty-worktree Compose smoke

This smoke used the current local candidate at `HEAD` `4d34a6e07e0a0f9261a5c59973cda8c319adb98b` with a dirty worktree. It is synthetic local evidence; it does not claim a clean-checkout installation or remote CI for the dirty candidate. The Compose project was `bluv-s0-current-20261220`; its temporary env file was `/tmp/bluv-s0-current-compose-20261220-Ww6GHO/compose.env`. Synthetic credential values are intentionally omitted.

The local application and migration image tags and image digests were:

| Image              | Local tag                                   | Image digest                                                              |
| ------------------ | ------------------------------------------- | ------------------------------------------------------------------------- |
| Application runner | `bluv-learn-final-local:20261220`           | `sha256:dd13d218584472d0137f4e9c2d83ead50040df02fa6692504079198261d64893` |
| Migration runner   | `bluv-learn-migration-final-local:20261220` | `sha256:b78d36c8575c5e02ddeba316333beb337a6c152cd1479199f2e7513aef601617` |

Compose used PostgreSQL `18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` and Redis `8.12.2@sha256:ff2d5c1a874e9405c678240a9ba675906e78947d50cd564d34bcf6ba4c6125da`.

Exact wrapper commands and results:

```sh
pnpm compose -- --project-name bluv-s0-current-20261220 --env-file /tmp/bluv-s0-current-compose-20261220-Ww6GHO/compose.env config --quiet
# Exit 0; no diagnostics.

pnpm compose -- --project-name bluv-s0-current-20261220 --env-file /tmp/bluv-s0-current-compose-20261220-Ww6GHO/compose.env up --detach postgres redis app
# Exit 0; migration exited 0; PostgreSQL, Redis, and app became healthy.

pnpm compose -- --project-name bluv-s0-current-20261220 --env-file /tmp/bluv-s0-current-compose-20261220-Ww6GHO/compose.env down
# Exit 0; Compose reported no resource found.
```

From inside the app, `GET /api/health` returned HTTP 200 with `{"status":"ok","dependencies":{"postgres":"ok","redis":"ok"}}`. A PostgreSQL `DO` block enumerated every public table and counted its rows; the server notice confirmed that every public table was empty after migration. `docker inspect` reported `{}` host-port bindings for PostgreSQL, Redis, and the app. The database and cache used the private internal Compose network; no host ports were published.

An independent GET to `/api/auth/get-session` returned HTTP 500 with `trusted_client_address_source_required`. This was the expected fail-closed behavior because an approved trusted production client-address source is not configured. This probe does not establish production authentication readiness.

After `down`, follow-up inspection found no containers for the project and no listeners on ports 3100–3105 or 3210–3215. The PostgreSQL data volume was retained and contains only the synthetic empty database; `down` did not use `--volumes`. This does not verify staging, registry publication, backup/restore, rollback, production access, or release acceptance.

## 2026-12-20 clean candidate snapshot checks

To verify a clean installation for the current source candidate without committing or changing the main worktree, a temporary clone was assembled from the tracked diff and 972 non-ignored untracked files. Its isolated snapshot commit was `b794198d6bfb48f744ab494a21175a0aad28f7a9`; the clone's Git worktree was clean before and after verification. The snapshot is temporary local verification evidence, not a repository branch, release commit, or remote CI result.

Using Node.js `24.24.0` and pnpm `12.28.0` from the pinned toolchain, these commands passed in the clean snapshot:

| Command                                                | Result                                                                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `pnpm install --frozen-lockfile`                       | Exit 0; lockfile policy checks passed; 493 packages reused from the local content-addressed store; no package downloads. |
| `pnpm test`                                            | Exit 0; 57 Vitest files / 435 tests and 24 Node tests passed.                                                            |
| `pnpm typecheck`                                       | Exit 0.                                                                                                                  |
| `pnpm lint`                                            | Exit 0; one existing `@next/next/no-sync-scripts` warning at `src/components/theme-bootstrap.tsx:13`, no errors.         |
| `pnpm build`                                           | Exit 0; Next.js generated 21 static pages and emitted the application routes.                                            |
| `pnpm validate:content` and `pnpm validate:i18n`       | Exit 0; zero stale source hashes and matching English/Vietnamese keys.                                                   |
| `pnpm check:architecture` and `pnpm test:architecture` | Exit 0; 220 modules / 561 dependencies / 163 source files, with architecture and client-boundary fixtures passing.       |
| `pnpm format:check`                                    | Exit 0; all matched files passed Prettier.                                                                               |

The clean snapshot also built the local OCI images using `pnpm docker:build --tag bluv-learn-clean-snapshot-app:20261220` and `pnpm docker:build --target migration --tag bluv-learn-clean-snapshot-migration:20261220`. BuildKit reported manifest digests `sha256:d17c75bba492f70377134b2f5e986f4a54bce0395725e263f84d545c491b001e` and `sha256:d3b53130e6faece70caedc76ead0a521c752cc8e5d0853ec4c22cd34d2194569`, respectively. Content preparation found zero published books and zero stale source-hash warnings.

Those clean-snapshot images ran in Compose project `bluv-s0-clean-b794-20261220` against a new synthetic empty PostgreSQL volume, using a temporary mode-0600 env file whose credential values are omitted. The wrapper commands were:

```sh
pnpm compose -- --project-name bluv-s0-clean-b794-20261220 --env-file /private/tmp/bluv-s0-clean-compose-20261220-6jh75_uu/compose.env config --quiet
pnpm compose -- --project-name bluv-s0-clean-b794-20261220 --env-file /private/tmp/bluv-s0-clean-compose-20261220-6jh75_uu/compose.env up --detach postgres redis app
pnpm compose -- --project-name bluv-s0-clean-b794-20261220 --env-file /private/tmp/bluv-s0-clean-compose-20261220-6jh75_uu/compose.env down
```

Configuration and startup exited 0. Migration exited 0; PostgreSQL, Redis, and the app became healthy. The app's `/api/health` endpoint returned HTTP 200 with healthy PostgreSQL and Redis dependencies. An enumeration of all **24 public tables** counted zero rows. Docker inspection showed null host bindings for PostgreSQL 5432, Redis 6379, and app 3000; PostgreSQL and Redis stayed on the private network, the app was attached to the Compose edge network, and Caddy was not started. No host port was published. An anonymous `GET /api/auth/get-session` returned HTTP 500 with an empty body and logged `trusted_client_address_source_required`; this is the expected fail-closed behavior while no approved production client-address source exists, and it does not demonstrate production authentication readiness.

The exact `down` run removed the app, migration, PostgreSQL, and Redis containers and both project networks without `--volumes`; follow-up inspection found only the synthetic empty PostgreSQL volume, no project containers, and no listeners on 3100–3112 or 3210–3215. The temporary env file was cleared and its directory removed. The snapshot and its installed dependencies/build output were then removed. PostgreSQL integration and Playwright results are recorded separately for the same source candidate; they were not rerun in this temporary clone. No production data, production credentials, or external service was used.
