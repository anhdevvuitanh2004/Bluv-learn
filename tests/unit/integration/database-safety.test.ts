import { afterEach, describe, expect, it, vi } from 'vitest';
import { Client } from 'pg';
import {
  connectAndAssertLocalPostgresServer,
  createIntegrationDatabaseClient,
} from '../../integration/database-safety';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('integration database target safety', () => {
  it.each([
    [
      'localhost authority with a remote host override',
      'postgresql://tester@localhost:57432/bluv_s0_test_unit?host=remote.example',
    ],
    [
      'mixed local and remote host alternatives',
      'postgresql://tester@localhost:57432/bluv_s0_test_unit?host=localhost%2Cremote.example',
    ],
  ])('rejects %s before opening a connection', (_description, databaseURL) => {
    const connect = vi.spyOn(Client.prototype, 'connect');

    expect(() => createIntegrationDatabaseClient(databaseURL)).toThrow(
      'local_postgres_operations_require_a_local_test_database',
    );
    expect(connect).not.toHaveBeenCalled();
  });

  it.each([
    [
      'the approved private Unix socket override',
      'postgresql://tester@localhost:57432/bluv_s0_test_unit?host=%2Ftmp%2Fbluv-s0-pg17-socket-final-20261210-01',
    ],
    ['the approved IPv4 loopback target', 'postgresql://tester@127.0.0.1:57432/bluv_s0_test_unit'],
    ['the approved localhost CI target', 'postgresql://tester@localhost:5432/bluv_learn_test'],
  ])('preserves %s', (_description, databaseURL) => {
    expect(createIntegrationDatabaseClient(databaseURL)).toBeInstanceOf(Client);
  });

  it.each([null, '127.0.0.1', '127.0.0.1/32', '::1', '::1/128'])(
    'accepts a local PostgreSQL server address: %s',
    async (serverAddress) => {
      const client = new Client({ connectionString: 'postgresql://tester@127.0.0.1/bluv_s0_test_unit' });
      const connect = vi.spyOn(client, 'connect').mockResolvedValue();
      const query = vi
        .spyOn(client, 'query')
        .mockImplementationOnce(async () => ({ rows: [{ server_address: serverAddress }] }) as never);

      await expect(connectAndAssertLocalPostgresServer(client)).resolves.toBeUndefined();
      expect(connect).toHaveBeenCalledOnce();
      expect(query).toHaveBeenCalledWith('select inet_server_addr()::text as server_address');
      expect(connect.mock.invocationCallOrder[0]).toBeLessThan(query.mock.invocationCallOrder[0]);
    },
  );

  it('closes and rejects a connection to a non-loopback PostgreSQL server', async () => {
    const client = new Client({ connectionString: 'postgresql://tester@127.0.0.1/bluv_s0_test_unit' });
    vi.spyOn(client, 'connect').mockResolvedValue();
    vi.spyOn(client, 'query').mockImplementationOnce(
      async () => ({ rows: [{ server_address: '192.0.2.10' }] }) as never,
    );
    const end = vi.spyOn(client, 'end').mockResolvedValue();

    await expect(connectAndAssertLocalPostgresServer(client)).rejects.toThrow(
      'local_postgres_operations_require_a_unix_socket_or_loopback_server',
    );
    expect(end).toHaveBeenCalledOnce();
  });
});
