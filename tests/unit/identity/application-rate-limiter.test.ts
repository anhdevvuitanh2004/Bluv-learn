import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  APPLICATION_RATE_LIMIT_BUDGETS,
  createApplicationRateLimiter,
  type AccountRateLimitRoute,
  type ApplicationRateLimitBucket,
  type ApplicationRateLimitRepository,
  type TrustedAddressRateLimitRoute,
} from '../../../src/modules/identity/application/application-rate-limiter';

const authSecret = 'synthetic-auth-secret-for-rate-limit-tests-0123456789';
const fixedNow = new Date('2026-12-14T12:00:00.000Z');

class MemoryRateLimitRepository implements ApplicationRateLimitRepository {
  readonly counts = new Map<string, number>();

  async consume(buckets: readonly ApplicationRateLimitBucket[]) {
    const keys = buckets.map((bucket) => this.key(bucket));
    const currentCounts = keys.map((key) => this.counts.get(key) ?? 0);
    const blockedBucketIndexes = buckets.flatMap((bucket, index) =>
      currentCounts[index] >= bucket.maxRequests ? [index] : [],
    );
    if (blockedBucketIndexes.length > 0) return { allowed: false as const, blockedBucketIndexes };

    const nextCounts = currentCounts.map((count) => count + 1);
    for (const [index, key] of keys.entries()) this.counts.set(key, nextCounts[index]);
    return { allowed: true as const, counts: nextCounts };
  }

  private key(bucket: ApplicationRateLimitBucket): string {
    return `${bucket.routeKey}\u0000${bucket.subjectHash}\u0000${bucket.windowStart.toISOString()}`;
  }
}

function createTestLimiter(now = fixedNow) {
  const repository = new MemoryRateLimitRepository();
  let currentTime = new Date(now);
  const limiter = createApplicationRateLimiter({
    authSecret,
    clock: { now: () => new Date(currentTime) },
    repository,
  });

  return {
    limiter,
    repository,
    setNow(value: Date) {
      currentTime = new Date(value);
    },
  };
}

function expectedSubjectHash(routeKey: string, subjectKind: string, subject: string): string {
  return createHmac('sha256', authSecret)
    .update(`bluv-learn:application-rate-limit:v1\u0000${routeKey}\u0000${subjectKind}\u0000${subject}`, 'utf8')
    .digest('hex');
}

const accountRoutes = Object.keys(APPLICATION_RATE_LIMIT_BUDGETS).filter(
  (route): route is AccountRateLimitRoute =>
    route !== 'POST /api/account/deletion/cancel' && route !== 'GET /api/certificates/verify/[code]',
);

describe('shared application fixed-window rate limiter', () => {
  it('publishes the exact approved custom-route budgets in fixed-window seconds', () => {
    expect(APPLICATION_RATE_LIMIT_BUDGETS).toEqual({
      'GET /api/progress': { maxRequests: 120, windowSeconds: 60 },
      'PUT /api/progress/[lessonId]': { maxRequests: 30, windowSeconds: 60 },
      'POST /api/progress/import': { maxRequests: 5, windowSeconds: 3_600 },
      'GET /api/account/export': { maxRequests: 3, windowSeconds: 3_600 },
      'PATCH /api/account/profile': { maxRequests: 10, windowSeconds: 3_600 },
      'POST /api/account/deletion': { maxRequests: 3, windowSeconds: 3_600 },
      'POST /api/assessments/[assessmentId]/sessions': { maxRequests: 10, windowSeconds: 60 },
      'POST /api/assessment-sessions/[sessionId]/submit': { maxRequests: 10, windowSeconds: 60 },
      'GET /api/assessments/[assessmentId]/history': { maxRequests: 120, windowSeconds: 60 },
      'GET /api/certificates': { maxRequests: 60, windowSeconds: 60 },
      'GET /api/certificates/[certificateId]/download': { maxRequests: 30, windowSeconds: 60 },
      'POST /api/certificates/[bookId]': { maxRequests: 5, windowSeconds: 3_600 },
      'POST /api/certificates/[certificateId]/share': { maxRequests: 10, windowSeconds: 3_600 },
      'POST /api/certificates/[certificateId]/consent/withdraw': { maxRequests: 10, windowSeconds: 3_600 },
      'POST /api/certificates/[certificateId]/revoke': { maxRequests: 10, windowSeconds: 3_600 },
      'GET /api/certificates/verify/[code]': { maxRequests: 30, windowSeconds: 60 },
      'POST /api/account/deletion/cancel': {
        proofDigest: { maxRequests: 5, windowSeconds: 3_600 },
        trustedClientAddress: { maxRequests: 20, windowSeconds: 900 },
      },
    });
  });

  it.each(accountRoutes)('allows the exact threshold and denies the next request for %s', async (route) => {
    const { limiter } = createTestLimiter();
    const budget = APPLICATION_RATE_LIMIT_BUDGETS[route];
    const allowed = await Promise.all(
      Array.from({ length: budget.maxRequests }, () => limiter.consumeAccountRoute(route, `user-${route}`)),
    );
    const denied = await limiter.consumeAccountRoute(route, `user-${route}`);
    const expectedResetAt = new Date(fixedNow.getTime() + budget.windowSeconds * 1_000);

    expect(allowed.every((result) => result.allowed)).toBe(true);
    expect(allowed.at(-1)?.remaining).toBe(0);
    expect(denied).toEqual({
      allowed: false,
      remaining: 0,
      resetAt: expectedResetAt,
      retryAfterSeconds: budget.windowSeconds,
    });
  });

  it('resets a bucket at the next fixed-window boundary', async () => {
    const { limiter, setNow } = createTestLimiter(new Date('2026-12-14T12:00:59.999Z'));

    const lastWindowRequests = await Promise.all(
      Array.from({ length: 30 }, () =>
        limiter.consumeAccountRoute('PUT /api/progress/[lessonId]', 'user-window-reset'),
      ),
    );
    const finalDeniedRequest = await limiter.consumeAccountRoute('PUT /api/progress/[lessonId]', 'user-window-reset');
    setNow(new Date('2026-12-14T12:01:00.000Z'));
    const resetRequest = await limiter.consumeAccountRoute('PUT /api/progress/[lessonId]', 'user-window-reset');

    expect(lastWindowRequests.every(({ allowed }) => allowed)).toBe(true);
    expect(finalDeniedRequest).toEqual({
      allowed: false,
      remaining: 0,
      resetAt: new Date('2026-12-14T12:01:00.000Z'),
      retryAfterSeconds: 1,
    });
    expect(resetRequest).toEqual({
      allowed: true,
      remaining: 29,
      resetAt: new Date('2026-12-14T12:02:00.000Z'),
      retryAfterSeconds: 0,
    });
  });

  it('keeps route and account subjects in independent buckets', async () => {
    const { limiter } = createTestLimiter();

    for (let request = 0; request < 10; request += 1) {
      await limiter.consumeAccountRoute('PATCH /api/account/profile', 'user-independent-a');
    }
    const profileA = await limiter.consumeAccountRoute('PATCH /api/account/profile', 'user-independent-a');
    const profileB = await limiter.consumeAccountRoute('PATCH /api/account/profile', 'user-independent-b');
    const progressA = await limiter.consumeAccountRoute('GET /api/progress', 'user-independent-a');

    expect(profileA.allowed).toBe(false);
    expect(profileB.allowed).toBe(true);
    expect(progressA.allowed).toBe(true);
  });

  it('uses atomic in-process consumption for concurrent requests at the threshold', async () => {
    const { limiter } = createTestLimiter();

    const results = await Promise.all(
      Array.from({ length: 45 }, () =>
        limiter.consumeAccountRoute('PUT /api/progress/[lessonId]', 'user-concurrent-unit'),
      ),
    );

    expect(results.filter((result) => result.allowed)).toHaveLength(30);
    expect(results.filter((result) => !result.allowed)).toHaveLength(15);
  });

  it('persists only an HMAC-derived subject key, never the account ID or auth secret', async () => {
    const { limiter, repository } = createTestLimiter();
    const accountId = 'synthetic-account-id-that-must-not-be-stored';
    await limiter.consumeAccountRoute('GET /api/progress', accountId);
    const storedSubjectHash = expectedSubjectHash('GET /api/progress', 'account', accountId);

    expect(repository.counts.has(`GET /api/progress\u0000${storedSubjectHash}\u0000${fixedNow.toISOString()}`)).toBe(
      true,
    );
    expect(storedSubjectHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedSubjectHash).not.toBe(accountId);
    expect([...repository.counts.keys()].join('\n')).not.toContain(accountId);
    expect([...repository.counts.keys()].join('\n')).not.toContain(authSecret);
  });

  it('consumes deletion-cancellation proof and trusted-address buckets atomically', async () => {
    const { limiter, repository } = createTestLimiter();
    const proofDigest = 'a'.repeat(64);
    const firstRequest = await limiter.consumeDeletionCancellation({
      proofDigest,
      trustedClientAddress: '127.0.0.1',
    });

    expect(firstRequest).toEqual({
      allowed: true,
      remaining: 4,
      resetAt: new Date('2026-12-14T13:00:00.000Z'),
      retryAfterSeconds: 0,
    });

    for (let attempt = 1; attempt < 5; attempt += 1) {
      const result = await limiter.consumeDeletionCancellation({
        proofDigest,
        trustedClientAddress: `127.0.0.${attempt + 1}`,
      });
      expect(result.allowed).toBe(true);
    }

    const rejectedAddress = '127.0.0.99';
    const rejected = await limiter.consumeDeletionCancellation({
      proofDigest,
      trustedClientAddress: rejectedAddress,
    });
    const proofHash = expectedSubjectHash('POST /api/account/deletion/cancel', 'proofDigest', proofDigest);
    const rejectedAddressHash = expectedSubjectHash(
      'POST /api/account/deletion/cancel',
      'trustedClientAddress',
      rejectedAddress,
    );

    expect(rejected.allowed).toBe(false);
    expect(
      repository.counts.get(`POST /api/account/deletion/cancel\u0000${proofHash}\u0000${fixedNow.toISOString()}`),
    ).toBe(5);
    expect(
      repository.counts.has(
        `POST /api/account/deletion/cancel\u0000${rejectedAddressHash}\u0000${fixedNow.toISOString()}`,
      ),
    ).toBe(false);
    expect([...repository.counts.keys()].join('\n')).not.toContain(proofDigest);
    expect([...repository.counts.keys()].join('\n')).not.toContain(rejectedAddress);
    expect([...repository.counts.keys()].join('\n')).not.toContain(authSecret);
  });

  it('enforces the cancellation trusted-address threshold independently of proof digests', async () => {
    const { limiter } = createTestLimiter();
    const trustedClientAddress = '127.0.0.1';
    const attempts = await Promise.all(
      Array.from({ length: 21 }, (_, index) =>
        limiter.consumeDeletionCancellation({
          proofDigest: index.toString(16).padStart(64, '0'),
          trustedClientAddress,
        }),
      ),
    );

    expect(attempts.filter(({ allowed }) => allowed)).toHaveLength(20);
    expect(attempts.filter(({ allowed }) => !allowed)).toHaveLength(1);
    expect(attempts.filter(({ allowed }) => !allowed)[0].retryAfterSeconds).toBe(900);
  });

  it('applies the public-verification budget per HMAC-protected trusted address', async () => {
    const { limiter, repository } = createTestLimiter();
    const route: TrustedAddressRateLimitRoute = 'GET /api/certificates/verify/[code]';
    const address = '127.0.0.7';
    const attempts = await Promise.all(
      Array.from({ length: 31 }, () => limiter.consumeTrustedAddressRoute(route, address)),
    );
    const otherAddress = await limiter.consumeTrustedAddressRoute(route, '127.0.0.8');
    const addressHash = expectedSubjectHash(route, 'trustedClientAddress', address);

    expect(attempts.filter(({ allowed }) => allowed)).toHaveLength(30);
    expect(attempts.filter(({ allowed }) => !allowed)[0]).toMatchObject({
      allowed: false,
      retryAfterSeconds: 60,
    });
    expect(otherAddress.allowed).toBe(true);
    expect([...repository.counts.keys()].join('\n')).not.toContain(address);
    expect([...repository.counts.keys()].join('\n')).not.toContain(authSecret);
    expect(repository.counts.has(`${route}\u0000${addressHash}\u0000${fixedNow.toISOString()}`)).toBe(true);
  });
});
