import { z } from 'zod';

const healthStateSchema = z.enum(['ok', 'unavailable']);
export const healthResponseSchema = z
  .object({
    status: healthStateSchema,
    dependencies: z.object({ postgres: healthStateSchema, redis: healthStateSchema }).strict(),
  })
  .strict();
export type HealthState = z.infer<typeof healthStateSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;

type Probe = (signal: AbortSignal) => Promise<void>;
type SafeWarning = (event: string) => void;

async function probeWithTimeout(probe: Probe): Promise<HealthState> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      Promise.resolve()
        .then(() => probe(controller.signal))
        .then(
          () => 'success' as const,
          () => 'failure' as const,
        ),
      new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve('timeout');
        }, 1_000);
      }),
    ]);
    return result === 'success' ? 'ok' : 'unavailable';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function checkHealth(
  postgres: Probe,
  redis: Probe,
  warn: SafeWarning = () => undefined,
): Promise<HealthResponse> {
  const [postgresState, redisState] = await Promise.all([probeWithTimeout(postgres), probeWithTimeout(redis)]);
  if (postgresState === 'unavailable') warn('postgres_probe_unavailable');
  if (redisState === 'unavailable') warn('redis_probe_unavailable');
  const status = postgresState === 'ok' && redisState === 'ok' ? 'ok' : 'unavailable';
  return { status, dependencies: { postgres: postgresState, redis: redisState } };
}
