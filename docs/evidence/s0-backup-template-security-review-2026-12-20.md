# S0 backup-template security correction — 2026-12-20

## Independent review result

A clean-context static review initially found a Major issue and two Minor issues:

- The encryption adapter path was not protected against replacement through a symlink or writable file/directory.
- The output directory was not required to be trusted-owned and protected from other writers.
- A caught signal between publishing the encrypted archive and checksum could leave one final hard link behind.

The first regression run failed all three new adapter/output path cases. The correction now requires canonical non-symlink paths, trusted ownership, and protected permissions for the adapter, PostgreSQL tools, output directory, passfile, and TLS root certificate. The validator checks every directory component and allows a group/other-writable component only when a trusted-owned sticky directory protects its entries. Cleanup removes a final path only when it is the same inode as this run's private temporary file, until both final links have been published. The checksum-collision test verifies that it removes the archive link and preserves a pre-existing checksum file.

A second review found a Major passfile permission issue and a Minor diagnostic-leak issue. The script now requires `PGPASSFILE` to have no group/other access and suppresses `psql`, `pg_dump`, and encryption-adapter stderr before scheduler output. It also protects the TLS root certificate from group/other writes. The passfile/log regressions were red before those fixes. A subsequent unsafe-ancestor regression was red before the full ancestry check and green after it.

The final independent static rereview found no remaining findings. It did not run scripts or tests, connect to a database, create a backup, restore data, or use external services. No exact-timing test signals between the two final hard-link operations; coverage includes process-group SIGTERM during dump and the deterministic first-link/checksum-collision cleanup case.

## Local verification

With Node.js 24.24.0 and pnpm 12.28.0:

- `pnpm test` passed 58 Vitest files/452 tests and 37 Node tests: 29 backup-template cases and 8 Compose-wrapper tests.
- `pnpm format:check` passed.
- `pnpm lint` exited 0 with one existing `@next/next/no-sync-scripts` warning in `src/components/theme-bootstrap.tsx` and no errors.
- `bash -n ops/scripts/backup-postgres.sh` exited 0.
- `git diff --check` exited 0.

The mock encryption adapter uses a reversible test transformation, not cryptography. No real database, PostgreSQL client, encryption implementation, backup, off-host transfer, or restore was exercised. Adapter choice, database and backup destinations, secrets/access, schedule, retention, RPO/RTO, and approved recovery execution remain owner-supplied or owner-gated.
