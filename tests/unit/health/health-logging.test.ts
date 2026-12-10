import { describe, expect, it, vi } from 'vitest';
import { createPlatformHealthService } from '../../../src/shared/health-service';
import { createLogger } from '../../../src/shared/logger';

const getPlatformHealth = vi.hoisted(() => vi.fn());

vi.mock('../../../src/shared', async (importOriginal) => {
  const shared = await importOriginal<typeof import('../../../src/shared')>();
  return { ...shared, getPlatformHealth };
});

import { GET } from '../../../src/app/api/health/route';

describe('health warning logging', () => {
  it('redacts PostgreSQL and Redis failure sentinels from structured Pino output and the health response', async () => {
    let output = '';
    const destination = {
      write(record: string) {
        output += record;
      },
    };
    const logger = createLogger(destination);
    const postgresSentinel = 'HEALTH_POSTGRES_SECRET_SENTINEL';
    const redisSentinel = 'HEALTH_REDIS_SECRET_SENTINEL';
    const health = createPlatformHealthService(
      async () => {
        throw new Error(postgresSentinel);
      },
      async () => {
        throw new Error(redisSentinel);
      },
      (record) => logger.warn(record),
    );

    getPlatformHealth.mockImplementation(health);
    const response = await GET();
    expect(response.status).toBe(503);
    const responseBody = JSON.stringify(await response.json());
    expect(responseBody).toContain('"postgres":"unavailable"');
    expect(responseBody).toContain('"redis":"unavailable"');
    logger.warn({ event: 'redaction_check', token: postgresSentinel });

    const records = output
      .trim()
      .split('\n')
      .map((record) => JSON.parse(record) as { event?: string; token?: string });
    expect(records[0]).toMatchObject({ event: 'postgres_probe_unavailable' });
    expect(records[1]).toMatchObject({ event: 'redis_probe_unavailable' });
    expect(records[2]).toMatchObject({ event: 'redaction_check', token: '[REDACTED]' });
    expect(output).not.toContain(postgresSentinel);
    expect(output).not.toContain(redisSentinel);
    expect(responseBody).not.toContain(postgresSentinel);
    expect(responseBody).not.toContain(redisSentinel);
  });
});
