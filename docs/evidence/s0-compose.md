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
