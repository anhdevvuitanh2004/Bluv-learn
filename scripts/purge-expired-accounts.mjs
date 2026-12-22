import { isIP } from 'node:net';
import { pathToFileURL } from 'node:url';
import { Client, Pool } from 'pg';
import { createPostgresAccountDeletionAdapter } from '../src/modules/identity/infrastructure/account-deletion-postgres.mjs';
import { getConfiguredRuntimeMode, getRequiredDatabaseUrl } from '../src/shared/env.ts';
import { isLocalPostgresServerAddress } from './local-postgres-target.ts';

const confirmationFlag = '--confirm-local-purge';

export async function runPurgeExpiredAccounts({ runtimeMode, args, targetVerifier, purgeAdapter, clock }) {
  if (runtimeMode !== 'development' && runtimeMode !== 'test') {
    throw new Error('purge_requires_nonproduction_runtime');
  }
  if (!Array.isArray(args) || args.length > 1 || args.some((argument) => argument !== confirmationFlag)) {
    throw new Error('purge_arguments_invalid');
  }

  const apply = args.length === 1;
  await targetVerifier();
  const now = clock.now();
  const candidates = await purgeAdapter.listExpiredAccounts(now);
  if (!apply) return { mode: 'dry-run', eligibleCount: candidates.length, purgedCount: 0 };

  let purgedCount = 0;
  for (const candidate of candidates) {
    if (await purgeAdapter.purgeExpiredAccount(candidate.userId, now)) purgedCount += 1;
  }
  return { mode: 'applied', eligibleCount: candidates.length, purgedCount };
}

export function assertLocalPurgeHost(host) {
  if (typeof host !== 'string' || host.length === 0) throw new Error('purge_target_host_invalid');
  const alternatives = host.split(',');
  if (!alternatives.every(isLocalHostAlternative)) throw new Error('purge_target_not_local');
}

export function assertLocalPurgeServerAddress(address) {
  if (address === null) return;
  if (typeof address !== 'string' || !isLocalPostgresServerAddress(address)) {
    throw new Error('purge_server_not_local');
  }
}

export async function verifyLocalPurgeTarget(databaseURL) {
  const client = new Client({ connectionString: databaseURL, connectionTimeoutMillis: 1_000 });
  const parsed = client.connectionParameters;
  assertLocalPurgeHost(parsed.host);

  let connected = false;
  let primaryError;
  try {
    await client.connect();
    connected = true;
    const result = await client.query('select inet_server_addr()::text as server_address');
    assertLocalPurgeServerAddress(result.rows[0]?.server_address);
  } catch (error) {
    primaryError = error;
  }

  if (connected) {
    try {
      await client.end();
    } catch (closeError) {
      if (primaryError) throw new AggregateError([primaryError, closeError], 'purge_target_check_and_close_failed');
      throw closeError;
    }
  }
  if (primaryError) throw primaryError;
}

function isLocalHostAlternative(host) {
  const normalized = host.trim().toLowerCase();
  if (normalized.startsWith('/')) return true;
  if (normalized === 'localhost') return true;
  if (isIP(normalized) === 4) return Number(normalized.split('.')[0]) === 127;
  return normalized === '::1';
}

async function main() {
  const runtimeMode = getConfiguredRuntimeMode();
  const databaseURL = getRequiredDatabaseUrl();

  const pool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 4 });
  try {
    const adapter = createPostgresAccountDeletionAdapter(pool);
    const result = await runPurgeExpiredAccounts({
      runtimeMode,
      args: process.argv.slice(2),
      targetVerifier: () => verifyLocalPurgeTarget(databaseURL),
      purgeAdapter: adapter.purgeAdapter,
      clock: { now: () => new Date() },
    });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    const message = error instanceof Error && error.message.startsWith('purge_') ? error.message : 'purge_failed';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
