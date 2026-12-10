import { Client } from 'pg';
import { createClient } from 'redis';
import { getEnv } from '../shared/env';
import { logger } from '../shared/logger';

export async function probePostgres(signal: AbortSignal): Promise<void> {
  const { DATABASE_URL } = getEnv();
  const client = new Client({
    connectionString: DATABASE_URL,
    connectionTimeoutMillis: 1_000,
    query_timeout: 1_000,
    statement_timeout: 1_000,
  });
  let closing: Promise<void> | undefined;
  const close = () => {
    closing ??= client.end();
    return closing;
  };
  const onAbort = () => {
    void close().catch(() => logger.warn({ event: 'postgres_health_cleanup_error' }));
  };
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    if (signal.aborted) throw new Error('PostgreSQL health probe aborted.');
    await client.connect();
    if (signal.aborted) throw new Error('PostgreSQL health probe aborted.');
    await client.query('select 1');
  } finally {
    signal.removeEventListener('abort', onAbort);
    await close();
  }
}

export async function probeRedis(signal: AbortSignal): Promise<void> {
  const { REDIS_URL } = getEnv();
  const client = createClient({ url: REDIS_URL, socket: { connectTimeout: 1_000 } });
  client.on('error', () => logger.warn({ event: 'redis_health_client_error' }));
  let destroyed = false;
  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    try {
      client.destroy();
    } catch {
      logger.warn({ event: 'redis_health_cleanup_error' });
    }
  };
  const onAbort = () => destroy();
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    if (signal.aborted) throw new Error('Redis health probe aborted.');
    await client.connect();
    if (signal.aborted) throw new Error('Redis health probe aborted.');
    await client.ping();
  } finally {
    signal.removeEventListener('abort', onAbort);
    destroy();
  }
}
