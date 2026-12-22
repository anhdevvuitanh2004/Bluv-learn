import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import type { Clock } from '../../../shared';

export const APPLICATION_RATE_LIMIT_BUDGETS = {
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
} as const;

export type ApplicationRateLimitRoute = keyof typeof APPLICATION_RATE_LIMIT_BUDGETS;
export type DeletionCancellationRateLimitRoute = 'POST /api/account/deletion/cancel';
export type TrustedAddressRateLimitRoute = 'GET /api/certificates/verify/[code]';
export type AccountRateLimitRoute = Exclude<
  ApplicationRateLimitRoute,
  DeletionCancellationRateLimitRoute | TrustedAddressRateLimitRoute
>;

export type ApplicationRateLimitBucket = {
  routeKey: ApplicationRateLimitRoute;
  subjectHash: string;
  windowStart: Date;
  maxRequests: number;
  expiresAt: Date;
};

export type ApplicationRateLimitConsumption =
  { allowed: true; counts: readonly number[] } | { allowed: false; blockedBucketIndexes: readonly number[] };

export type ApplicationRateLimitRepository = {
  consume(buckets: readonly ApplicationRateLimitBucket[], now: Date): Promise<ApplicationRateLimitConsumption>;
};

export type ApplicationRateLimitDecision = {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  retryAfterSeconds: number;
};

type SubjectKind = 'account' | 'proofDigest' | 'trustedClientAddress';

export function createApplicationRateLimiter(dependencies: {
  authSecret: string;
  clock: Clock;
  repository: ApplicationRateLimitRepository;
}) {
  const { authSecret, clock, repository } = dependencies;

  if (authSecret.length < 32) throw new Error('application_rate_limit_auth_secret_invalid');

  return {
    consumeAccountRoute(route: AccountRateLimitRoute, accountId: string): Promise<ApplicationRateLimitDecision> {
      if (!accountId) throw new Error('application_rate_limit_account_subject_required');
      const budget = APPLICATION_RATE_LIMIT_BUDGETS[route];
      const now = clock.now();
      const buckets = [
        createBucket({
          routeKey: route,
          subjectKind: 'account',
          subject: accountId,
          maxRequests: budget.maxRequests,
          windowSeconds: budget.windowSeconds,
          now,
          authSecret,
        }),
      ];

      return consumeBuckets(repository, buckets, now);
    },

    consumeTrustedAddressRoute(
      route: TrustedAddressRateLimitRoute,
      trustedClientAddress: string,
    ): Promise<ApplicationRateLimitDecision> {
      if (isIP(trustedClientAddress) === 0) {
        throw new Error('application_rate_limit_trusted_client_address_invalid');
      }
      const budget = APPLICATION_RATE_LIMIT_BUDGETS[route];
      const now = clock.now();
      const buckets = [
        createBucket({
          routeKey: route,
          subjectKind: 'trustedClientAddress',
          subject: trustedClientAddress,
          maxRequests: budget.maxRequests,
          windowSeconds: budget.windowSeconds,
          now,
          authSecret,
        }),
      ];
      return consumeBuckets(repository, buckets, now);
    },

    consumeDeletionCancellation(input: {
      proofDigest: string;
      trustedClientAddress: string;
    }): Promise<ApplicationRateLimitDecision> {
      if (!/^[a-f0-9]{64}$/.test(input.proofDigest)) {
        throw new Error('application_rate_limit_proof_digest_invalid');
      }
      if (isIP(input.trustedClientAddress) === 0) {
        throw new Error('application_rate_limit_trusted_client_address_invalid');
      }

      const routeKey: DeletionCancellationRateLimitRoute = 'POST /api/account/deletion/cancel';
      const budget = APPLICATION_RATE_LIMIT_BUDGETS[routeKey];
      const now = clock.now();
      const buckets = [
        createBucket({
          routeKey,
          subjectKind: 'proofDigest',
          subject: input.proofDigest,
          maxRequests: budget.proofDigest.maxRequests,
          windowSeconds: budget.proofDigest.windowSeconds,
          now,
          authSecret,
        }),
        createBucket({
          routeKey,
          subjectKind: 'trustedClientAddress',
          subject: input.trustedClientAddress,
          maxRequests: budget.trustedClientAddress.maxRequests,
          windowSeconds: budget.trustedClientAddress.windowSeconds,
          now,
          authSecret,
        }),
      ];

      return consumeBuckets(repository, buckets, now);
    },
  };
}

function createBucket(input: {
  routeKey: ApplicationRateLimitRoute;
  subjectKind: SubjectKind;
  subject: string;
  maxRequests: number;
  windowSeconds: number;
  now: Date;
  authSecret: string;
}): ApplicationRateLimitBucket {
  const windowMilliseconds = input.windowSeconds * 1_000;
  const windowStartMilliseconds = Math.floor(input.now.getTime() / windowMilliseconds) * windowMilliseconds;

  return {
    routeKey: input.routeKey,
    subjectHash: createHmac('sha256', input.authSecret)
      .update(
        `bluv-learn:application-rate-limit:v1\u0000${input.routeKey}\u0000${input.subjectKind}\u0000${input.subject}`,
        'utf8',
      )
      .digest('hex'),
    windowStart: new Date(windowStartMilliseconds),
    maxRequests: input.maxRequests,
    expiresAt: new Date(windowStartMilliseconds + windowMilliseconds),
  };
}

async function consumeBuckets(
  repository: ApplicationRateLimitRepository,
  buckets: readonly ApplicationRateLimitBucket[],
  now: Date,
): Promise<ApplicationRateLimitDecision> {
  const result = await repository.consume(buckets, now);
  if (result.allowed) {
    const remainingByBucket = result.counts.map((count, index) => buckets[index].maxRequests - count);
    const remaining = Math.min(...remainingByBucket);
    const resetAtMilliseconds = Math.min(
      ...remainingByBucket.flatMap((value, index) => (value === remaining ? [buckets[index].expiresAt.getTime()] : [])),
    );

    return {
      allowed: true,
      remaining,
      resetAt: new Date(resetAtMilliseconds),
      retryAfterSeconds: 0,
    };
  }

  const blockedBuckets = result.blockedBucketIndexes.map((index) => buckets[index]);
  const resetAtMilliseconds = Math.max(...blockedBuckets.map(({ expiresAt }) => expiresAt.getTime()));
  return {
    allowed: false,
    remaining: 0,
    resetAt: new Date(resetAtMilliseconds),
    retryAfterSeconds: Math.max(0, Math.ceil((resetAtMilliseconds - now.getTime()) / 1_000)),
  };
}
