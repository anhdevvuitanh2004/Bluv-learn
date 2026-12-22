# Current local integration rerun — 2026-12-20

## Result

The full integration suite passed **8 files and 48 tests** with Node.js 24.24.0 and pnpm 12.28.0. Vitest completed in 4.41 seconds after startup.

## Isolated database

The tests used the retained PostgreSQL 17.4 cluster at `/tmp/bluv-goal-audit-pg.MMc8Km`, database `bluv_s0_test_goal_audit`, through Unix socket `/tmp/bluv-goal-audit-pg.MMc8Km/socket` on port 57451. `listen_addresses` was empty, so PostgreSQL accepted no TCP connections. The integration suite's shared database guard checked the effective parsed target and verified the connected server endpoint before migrations; a Unix-socket connection returned a null `inet_server_addr()`.

The suite used a synthetic unreachable Redis URL at `127.0.0.1:1`; no Redis service was started or contacted. No production data, credentials, or external services were used.

## Command

```sh
PATH=/tmp/bluv-s0-toolchain/node-v24.24.0-darwin-arm64/bin:/usr/local/bin:/usr/bin:/bin \
DATABASE_URL='postgresql://postgres@localhost:57451/bluv_s0_test_goal_audit?host=%2Ftmp%2Fbluv-goal-audit-pg.MMc8Km%2Fsocket' \
REDIS_URL='redis://127.0.0.1:1/synthetic-test' \
NODE_ENV=test \
/tmp/bluv-s0-toolchain/corepack/v1/pnpm/12.28.0/pnpm-native test:integration
```

The command exited 0. The exact temporary cluster was stopped with `pg_ctl -m fast -w stop`. Follow-up checks reported `pg_ctl status` exit 3 (“no server running”), `pg_isready` exit 2 (“no response”), no TCP listener on 57451, and no Unix socket file. Its temporary data and log directory remains retained and offline at `/tmp/bluv-goal-audit-pg.MMc8Km`.
