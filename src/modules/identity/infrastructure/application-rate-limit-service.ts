import 'server-only';
import { Pool } from 'pg';
import { getAuthEnv, getEnv, systemClock } from '../../../shared';
import {
  createApplicationRateLimiter,
  type AccountRateLimitRoute,
  type TrustedAddressRateLimitRoute,
} from '../application/application-rate-limiter';
import { createPostgresApplicationRateLimitRepository } from './application-rate-limit-repository';
import { resolveAuthSecurityPolicy, trustedClientAddressHeaders } from './auth-security-policy';

let applicationRateLimiter: ReturnType<typeof createApplicationRateLimiter> | undefined;

export function consumeApplicationRateLimit(route: AccountRateLimitRoute, sessionAccountId: string) {
  return getRateLimiter().limiter.consumeAccountRoute(route, sessionAccountId);
}

export function consumeTrustedAddressRateLimit(route: TrustedAddressRateLimitRoute, sourceHeaders: Headers) {
  const { limiter, securityPolicy } = getRateLimiter();
  const trustedHeaders = trustedClientAddressHeaders(sourceHeaders, securityPolicy);
  const trustedClientAddress = trustedHeaders.get('x-real-ip');
  if (!trustedClientAddress) throw new Error('trusted_client_address_unavailable');
  return limiter.consumeTrustedAddressRoute(route, trustedClientAddress);
}

export function consumeDeletionCancellationRateLimit(request: Request, proofDigest: string) {
  const { limiter, securityPolicy } = getRateLimiter();
  const trustedHeaders = trustedClientAddressHeaders(request.headers, securityPolicy);
  const trustedClientAddress = trustedHeaders.get('x-real-ip');
  if (!trustedClientAddress) throw new Error('trusted_client_address_unavailable');

  return limiter.consumeDeletionCancellation({ proofDigest, trustedClientAddress });
}

function getRateLimiter() {
  if (applicationRateLimiter) {
    const authEnv = getAuthEnv();
    const { NODE_ENV } = getEnv();
    return {
      limiter: applicationRateLimiter,
      securityPolicy: resolveAuthSecurityPolicy(authEnv.BETTER_AUTH_URL, NODE_ENV),
    };
  }

  const authEnv = getAuthEnv();
  const { DATABASE_URL, NODE_ENV } = getEnv();
  const securityPolicy = resolveAuthSecurityPolicy(authEnv.BETTER_AUTH_URL, NODE_ENV);
  const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
  applicationRateLimiter = createApplicationRateLimiter({
    authSecret: authEnv.BETTER_AUTH_SECRET,
    clock: systemClock,
    repository: createPostgresApplicationRateLimitRepository(pool),
  });

  return { limiter: applicationRateLimiter, securityPolicy };
}
