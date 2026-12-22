import { describe, expect, it, vi } from 'vitest';
import { Client } from 'pg';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  assertLocalPurgeHost,
  assertLocalPurgeServerAddress,
  runPurgeExpiredAccounts,
} from '../../../scripts/purge-expired-accounts.mjs';

const fixedNow = new Date('2026-12-14T05:00:00.000Z');
const syntheticAccounts = [
  { userId: 'synthetic-purge-user-a', email: 'synthetic-purge-a@example.test' },
  { userId: 'synthetic-purge-user-b', email: 'synthetic-purge-b@example.test' },
];

function createPurgeHarness(options: { runtimeMode?: string; verifierError?: Error } = {}) {
  const calls: string[] = [];
  const targetVerifier = vi.fn(async () => {
    calls.push('verify-target');
    if (options.verifierError) throw options.verifierError;
  });
  const purgeAdapter = {
    async listExpiredAccounts(now: Date) {
      calls.push('list-expired');
      expect(now).toEqual(fixedNow);
      return syntheticAccounts;
    },
    async purgeExpiredAccount(userId: string, now: Date) {
      calls.push(`purge:${userId}`);
      expect(now).toEqual(fixedNow);
      return true;
    },
  };

  return {
    calls,
    targetVerifier,
    purgeAdapter,
    run(args: string[] = []) {
      return runPurgeExpiredAccounts({
        runtimeMode: options.runtimeMode ?? 'test',
        args,
        targetVerifier,
        purgeAdapter,
        clock: { now: () => new Date(fixedNow) },
      });
    },
  };
}

describe('local account purge CLI orchestration', () => {
  it('fails closed when NODE_ENV is missing before checking or mutating the database', () => {
    const scriptPath = fileURLToPath(new URL('../../../scripts/purge-expired-accounts.mjs', import.meta.url));
    const environment = {
      DATABASE_URL: 'postgresql://synthetic@remote.example/bluv_local',
    } as unknown as NodeJS.ProcessEnv;
    const result = spawnSync(process.execPath, [scriptPath, '--confirm-local-purge'], {
      encoding: 'utf8',
      env: environment,
    });

    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toBe('purge_runtime_mode_required');
  });

  it('checks the effective parsed host, including PostgreSQL URL host overrides', () => {
    const localClient = new Client({
      connectionString: 'postgresql://synthetic@localhost/bluv_local?host=%2Ftmp%2Fbluv-private-socket',
    });
    const remoteClient = new Client({
      connectionString: 'postgresql://synthetic@localhost/bluv_local?host=remote.example',
    });
    const mixedClient = new Client({ connectionString: 'postgresql://synthetic@127.0.0.1,remote.example/bluv_local' });
    const hostOf = (client: Client) =>
      (client as Client & { connectionParameters: { host: string } }).connectionParameters.host;

    expect(() => assertLocalPurgeHost(hostOf(localClient))).not.toThrow();
    expect(() => assertLocalPurgeHost('localhost,127.0.0.1,::1')).not.toThrow();
    expect(() => assertLocalPurgeHost(hostOf(remoteClient))).toThrow('purge_target_not_local');
    expect(() => assertLocalPurgeHost(hostOf(mixedClient))).toThrow('purge_target_not_local');
  });

  it('accepts Unix sockets and loopback PostgreSQL endpoints only', () => {
    expect(() => assertLocalPurgeServerAddress(null)).not.toThrow();
    expect(() => assertLocalPurgeServerAddress('127.0.0.1')).not.toThrow();
    expect(() => assertLocalPurgeServerAddress('127.23.45.67')).not.toThrow();
    expect(() => assertLocalPurgeServerAddress('127.0.0.1/32')).not.toThrow();
    expect(() => assertLocalPurgeServerAddress('::1')).not.toThrow();
    expect(() => assertLocalPurgeServerAddress('::1/128')).not.toThrow();
    expect(() => assertLocalPurgeServerAddress('::ffff:127.0.0.1')).not.toThrow();
    expect(() => assertLocalPurgeServerAddress('192.0.2.20/24')).toThrow('purge_server_not_local');
    expect(() => assertLocalPurgeServerAddress('127.0.0.1/invalid')).toThrow('purge_server_not_local');
    expect(() => assertLocalPurgeServerAddress('192.0.2.20')).toThrow('purge_server_not_local');
    expect(() => assertLocalPurgeServerAddress('2001:db8::1')).toThrow('purge_server_not_local');
    expect(() => assertLocalPurgeServerAddress(undefined)).toThrow('purge_server_not_local');
  });

  it('defaults to dry-run, returns aggregate counts, and omits account identifiers and emails', async () => {
    const harness = createPurgeHarness();

    const result = await harness.run();

    expect(harness.calls).toEqual(['verify-target', 'list-expired']);
    expect(result).toMatchObject({ mode: 'dry-run', eligibleCount: 2, purgedCount: 0 });
    expect(JSON.stringify(result)).not.toContain('synthetic-purge-user');
    expect(JSON.stringify(result)).not.toContain('@example.test');
  });

  it('purges only with the exact confirmation flag and verifies the target before any query or deletion', async () => {
    const harness = createPurgeHarness();

    const result = await harness.run(['--confirm-local-purge']);

    expect(harness.calls[0]).toBe('verify-target');
    expect(harness.calls).toEqual([
      'verify-target',
      'list-expired',
      'purge:synthetic-purge-user-a',
      'purge:synthetic-purge-user-b',
    ]);
    expect(result).toMatchObject({ mode: 'applied', eligibleCount: 2, purgedCount: 2 });
    expect(JSON.stringify(result)).not.toContain('synthetic-purge-user');
    expect(JSON.stringify(result)).not.toContain('@example.test');
  });

  it('rejects production mode before any adapter query or deletion', async () => {
    const harness = createPurgeHarness({ runtimeMode: 'production' });

    await expect(harness.run(['--confirm-local-purge'])).rejects.toThrow();

    expect(harness.calls).not.toContain('list-expired');
    expect(harness.calls.some((call) => call.startsWith('purge:'))).toBe(false);
  });

  it.each([
    ['parsed PostgreSQL host is not local', new Error('purge_target_not_local')],
    ['connected PostgreSQL server address is not loopback', new Error('purge_server_not_local')],
  ])('rejects when target verification fails: %s, before any adapter query', async (_caseName, verifierError) => {
    const harness = createPurgeHarness({ verifierError });

    await expect(harness.run(['--confirm-local-purge'])).rejects.toBe(verifierError);

    expect(harness.calls).toEqual(['verify-target']);
  });

  it('requires the exact local-purge confirmation flag', async () => {
    const harness = createPurgeHarness();

    await expect(harness.run(['--confirm-local-purge=true'])).rejects.toThrow();
    await expect(harness.run(['--force'])).rejects.toThrow();

    expect(harness.calls).toEqual([]);
  });
});
