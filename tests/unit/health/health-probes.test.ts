import { beforeEach, describe, expect, it, vi } from 'vitest';

const createClient = vi.hoisted(() => vi.fn());
const PostgresClient = vi.hoisted(() => vi.fn());

vi.mock('redis', () => ({ createClient }));
vi.mock('pg', () => ({ Client: PostgresClient }));
vi.mock('../../../src/shared/env', () => ({
  getEnv: () => ({
    DATABASE_URL: 'postgresql://synthetic:synthetic@127.0.0.1:5432/s0_test',
    REDIS_URL: 'redis://127.0.0.1:6379',
  }),
}));
vi.mock('../../../src/shared/logger', () => ({ logger: { warn: vi.fn() } }));

import { probePostgres, probeRedis } from '../../../src/platform/health-probes';
import { checkHealth } from '../../../src/shared/health';

describe('Redis health probe cleanup', () => {
  beforeEach(() => createClient.mockReset());

  it('destroys the client when a hanging connection is aborted', async () => {
    let rejectConnect: ((error: Error) => void) | undefined;
    const client = {
      isOpen: false,
      on: vi.fn(),
      connect: vi.fn(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectConnect = reject;
          }),
      ),
      ping: vi.fn(),
      destroy: vi.fn(() => rejectConnect?.(new Error('synthetic disconnect'))),
    };
    createClient.mockReturnValue(client);
    const controller = new AbortController();
    const probe = probeRedis(controller.signal);

    controller.abort();

    await expect(probe).rejects.toThrow('synthetic disconnect');
    expect(client.destroy).toHaveBeenCalledTimes(1);
    expect(client.ping).not.toHaveBeenCalled();
  });

  it('destroys a connected client after success and after probe failure', async () => {
    for (const fails of [false, true]) {
      const client = {
        isOpen: true,
        on: vi.fn(),
        connect: vi.fn(async () => undefined),
        ping: vi.fn(async () => {
          if (fails) throw new Error('synthetic ping failure');
          return 'PONG';
        }),
        destroy: vi.fn(),
      };
      createClient.mockReturnValueOnce(client);
      const controller = new AbortController();

      if (fails) await expect(probeRedis(controller.signal)).rejects.toThrow('synthetic ping failure');
      else await expect(probeRedis(controller.signal)).resolves.toBeUndefined();
      expect(client.destroy).toHaveBeenCalledTimes(1);
    }
  });

  it('cancels a hanging Redis connection and cleans it up when the health deadline expires', async () => {
    vi.useFakeTimers();
    try {
      let rejectConnect: ((error: Error) => void) | undefined;
      const client = {
        isOpen: false,
        on: vi.fn(),
        connect: vi.fn(
          () =>
            new Promise<void>((_resolve, reject) => {
              rejectConnect = reject;
            }),
        ),
        ping: vi.fn(),
        destroy: vi.fn(() => rejectConnect?.(new Error('synthetic Redis timeout'))),
      };
      createClient.mockReturnValue(client);

      const resultPromise = checkHealth(async () => undefined, probeRedis);
      await vi.advanceTimersByTimeAsync(1_000);

      await expect(resultPromise).resolves.toEqual({
        status: 'unavailable',
        dependencies: { postgres: 'ok', redis: 'unavailable' },
      });
      expect(client.destroy).toHaveBeenCalledTimes(1);
      expect(client.ping).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('PostgreSQL health probe cleanup', () => {
  beforeEach(() => PostgresClient.mockReset());

  it.each(['connect', 'query'] as const)(
    'cancels a stalled %s and closes exactly once at the one-second deadline',
    async (stage) => {
      vi.useFakeTimers();
      try {
        let rejectStalledOperation: ((error: Error) => void) | undefined;
        const stalledOperation = () =>
          new Promise<never>((_resolve, reject) => {
            rejectStalledOperation = reject;
          });
        const client = {
          connect:
            stage === 'connect'
              ? vi.fn(async function connect() {
                  return stalledOperation();
                })
              : vi.fn(async () => undefined),
          query:
            stage === 'query'
              ? vi.fn(async function query() {
                  return stalledOperation();
                })
              : vi.fn(async () => ({ rows: [] })),
          end: vi.fn(async () => {
            rejectStalledOperation?.(new Error('synthetic PostgreSQL cancellation'));
          }),
        };
        PostgresClient.mockImplementation(function PostgresClientMock() {
          return client;
        });

        const resultPromise = checkHealth(probePostgres, async () => undefined);
        await Promise.resolve();
        await Promise.resolve();
        await vi.advanceTimersByTimeAsync(1_000);

        await expect(resultPromise).resolves.toEqual({
          status: 'unavailable',
          dependencies: { postgres: 'unavailable', redis: 'ok' },
        });
        expect(PostgresClient).toHaveBeenCalledTimes(1);
        expect(client.end).toHaveBeenCalledTimes(1);
        if (stage === 'connect') expect(client.query).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    },
  );
});
