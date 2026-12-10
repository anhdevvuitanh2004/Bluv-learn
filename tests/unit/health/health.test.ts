import { describe, expect, it, vi } from 'vitest';
import { checkHealth, healthResponseSchema } from '../../../src/shared/health';

describe('public health result', () => {
  it('returns healthy only when both dependencies respond', async () => {
    const result = await checkHealth(
      async () => undefined,
      async () => undefined,
    );
    expect(healthResponseSchema.parse(result)).toEqual(result);
    expect(result).toEqual({
      status: 'ok',
      dependencies: { postgres: 'ok', redis: 'ok' },
    });
  });

  it('degrades each failing dependency independently without exposing errors', async () => {
    const secret = 'health-secret-sentinel';
    const warn = vi.fn();
    const result = await checkHealth(
      async () => {
        throw new Error(secret);
      },
      async () => undefined,
      warn,
    );
    expect(result).toEqual({ status: 'unavailable', dependencies: { postgres: 'unavailable', redis: 'ok' } });
    expect(healthResponseSchema.parse(result)).toEqual(result);
    expect(JSON.stringify(result)).not.toContain(secret);
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining(secret));
  });

  it('marks a failing Redis probe unavailable while preserving PostgreSQL success', async () => {
    const result = await checkHealth(
      async () => undefined,
      async () => {
        throw new Error('synthetic redis probe failure');
      },
    );
    expect(result).toEqual({ status: 'unavailable', dependencies: { postgres: 'ok', redis: 'unavailable' } });
  });

  it('times out a stalled dependency after one second while retaining the other state', async () => {
    vi.useFakeTimers();
    try {
      const resultPromise = checkHealth(
        () => new Promise<void>(() => undefined),
        async () => undefined,
      );
      await vi.advanceTimersByTimeAsync(1_000);
      const result = await resultPromise;
      expect(healthResponseSchema.parse(result)).toEqual({
        status: 'unavailable',
        dependencies: { postgres: 'unavailable', redis: 'ok' },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('times out a stalled Redis probe after one second while retaining PostgreSQL success', async () => {
    vi.useFakeTimers();
    try {
      let probeSignal: AbortSignal | undefined;
      const resultPromise = checkHealth(
        async () => undefined,
        (signal?: AbortSignal) => {
          probeSignal = signal;
          return new Promise<void>(() => undefined);
        },
      );
      await vi.advanceTimersByTimeAsync(1_000);
      await expect(resultPromise).resolves.toEqual({
        status: 'unavailable',
        dependencies: { postgres: 'ok', redis: 'unavailable' },
      });
      expect(probeSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('creates and aborts a fresh signal for every repeated timed-out probe', async () => {
    vi.useFakeTimers();
    try {
      const signals: AbortSignal[] = [];
      const runProbe = () =>
        checkHealth(
          async () => undefined,
          (signal?: AbortSignal) => {
            if (signal) signals.push(signal);
            return new Promise<void>(() => undefined);
          },
        );

      const first = runProbe();
      await vi.advanceTimersByTimeAsync(1_000);
      await first;
      const second = runProbe();
      await vi.advanceTimersByTimeAsync(1_000);
      await second;

      expect(signals).toHaveLength(2);
      expect(signals[0]).not.toBe(signals[1]);
      expect(signals.every((signal) => signal.aborted)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
