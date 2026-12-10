import { probePostgres, probeRedis } from '../platform/health-probes';
import { checkHealth } from './health';
import { logger } from './logger';

type HealthProbe = (signal: AbortSignal) => Promise<void>;
type HealthWarning = { event: string };

export function createPlatformHealthService(
  postgres: HealthProbe,
  redis: HealthProbe,
  warn: (record: HealthWarning) => void,
) {
  return () => checkHealth(postgres, redis, (event) => warn({ event }));
}

export function getPlatformHealth() {
  return createPlatformHealthService(probePostgres, probeRedis, (record) => logger.warn(record))();
}
