import { isIP } from 'node:net';
import { Client } from 'pg';

export function createLocalPostgresClient(databaseURL: string): Client {
  const client = new Client({ connectionString: databaseURL, connectionTimeoutMillis: 1_000 });
  const { host, database } = (client as Client & { connectionParameters: { host: string; database?: string } })
    .connectionParameters;
  const approvedDatabase = database === 'bluv_learn_test' || database?.startsWith('bluv_s0_test_') === true;
  if (!isLocalDatabaseHost(host) || !approvedDatabase) {
    throw new Error('local_postgres_operations_require_a_local_test_database');
  }
  return client;
}

export async function connectAndAssertLocalPostgresServer(client: Client): Promise<void> {
  await client.connect();
  try {
    const result = await client.query<{ server_address: string | null }>(
      'select inet_server_addr()::text as server_address',
    );
    const serverAddress = result.rows[0]?.server_address;
    if (serverAddress === undefined || (serverAddress !== null && !isLocalPostgresServerAddress(serverAddress))) {
      throw new Error('local_postgres_operations_require_a_unix_socket_or_loopback_server');
    }
  } catch (error) {
    try {
      await client.end();
    } catch (closeError) {
      throw new AggregateError([error, closeError], 'local_postgres_endpoint_verification_failed_and_close_failed');
    }
    throw error;
  }
}

function isLocalDatabaseHost(host: string): boolean {
  if (host.startsWith('/')) return true;
  const alternatives = host.split(',');
  return alternatives.length > 0 && alternatives.every(isLocalDatabaseHostAlternative);
}

function isLocalDatabaseHostAlternative(host: string): boolean {
  const normalizedHost = host.trim().toLowerCase();
  if (normalizedHost === 'localhost') return true;
  if (isIP(normalizedHost) === 4) return Number(normalizedHost.split('.')[0]) === 127;
  return normalizedHost === '::1';
}

export function isLocalPostgresServerAddress(address: string): boolean {
  const normalizedAddress = address.toLowerCase();
  const [host, rawPrefix, ...extra] = normalizedAddress.split('/');
  if (host === undefined || extra.length > 0) return false;
  const family = isIP(host);
  if (family === 0) return false;
  if (rawPrefix !== undefined) {
    if (!/^\d+$/.test(rawPrefix)) return false;
    const prefix = Number(rawPrefix);
    if (prefix > (family === 4 ? 32 : 128)) return false;
  }
  if (family === 4) return Number(host.split('.')[0]) === 127;
  if (host === '::1') return true;
  const mappedIpv4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(host)?.[1];
  return mappedIpv4 !== undefined && isIP(mappedIpv4) === 4 && Number(mappedIpv4.split('.')[0]) === 127;
}
