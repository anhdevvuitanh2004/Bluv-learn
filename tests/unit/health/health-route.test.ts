import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkHealth } from '../../../src/shared/health';

const getPlatformHealth = vi.hoisted(() => vi.fn());

vi.mock('../../../src/shared', async (importOriginal) => {
  const shared = await importOriginal<typeof import('../../../src/shared')>();
  return { ...shared, getPlatformHealth };
});

import { GET } from '../../../src/app/api/health/route';

describe('health route contract', () => {
  beforeEach(() => getPlatformHealth.mockReset());

  it('returns 200 with the bounded healthy dependency schema', async () => {
    getPlatformHealth.mockImplementation(() =>
      checkHealth(
        async () => undefined,
        async () => undefined,
      ),
    );

    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^application\/json/);
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      dependencies: { postgres: 'ok', redis: 'ok' },
    });
  });

  it.each([
    [
      'PostgreSQL fails',
      () =>
        checkHealth(
          async () => {
            throw new Error('private database failure');
          },
          async () => undefined,
        ),
      { postgres: 'unavailable', redis: 'ok' },
    ],
    [
      'Redis fails',
      () =>
        checkHealth(
          async () => undefined,
          async () => {
            throw new Error('private cache failure');
          },
        ),
      { postgres: 'ok', redis: 'unavailable' },
    ],
  ] as const)('returns 503 and only public fields when %s', async (_cause, health, dependencies) => {
    getPlatformHealth.mockImplementation(health);

    const response = await GET();
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ status: 'unavailable', dependencies });
  });

  it.each(['PostgreSQL', 'Redis'] as const)('returns 503 when the %s probe times out', async (dependency) => {
    vi.useFakeTimers();
    try {
      const postgres = dependency === 'PostgreSQL' ? () => new Promise<void>(() => undefined) : async () => undefined;
      const redis = dependency === 'Redis' ? () => new Promise<void>(() => undefined) : async () => undefined;
      getPlatformHealth.mockImplementation(() => checkHealth(postgres, redis));
      const responsePromise = GET();
      await vi.advanceTimersByTimeAsync(1_000);
      const response = await responsePromise;
      expect(response.status).toBe(503);
      await expect(response.json()).resolves.toEqual({
        status: 'unavailable',
        dependencies: {
          postgres: dependency === 'PostgreSQL' ? 'unavailable' : 'ok',
          redis: dependency === 'Redis' ? 'unavailable' : 'ok',
        },
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
