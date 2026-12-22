import { createHmac, createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../../src/shared';
import { connectAndAssertLocalPostgresServer, createIntegrationDatabaseClient } from './database-safety';
import {
  createApplicationRateLimiter,
  type ApplicationRateLimitRoute,
} from '../../src/modules/identity/application/application-rate-limiter';
import { createPostgresApplicationRateLimitRepository } from '../../src/modules/identity/infrastructure/application-rate-limit-repository';

const databaseURL = getEnv().DATABASE_URL;
const client = createIntegrationDatabaseClient(databaseURL);
const rateLimitPool = new Pool({ connectionString: databaseURL, connectionTimeoutMillis: 1_000, max: 40 });
let connected = false;

const rateLimitTestSecret = 'synthetic-integration-auth-secret-0123456789abcdef';
const rateLimitTestNow = new Date('2026-12-14T12:00:00.000Z');

function testSubjectHash(routeKey: string, subjectKind: string, subject: string): string {
  return createHmac('sha256', rateLimitTestSecret)
    .update(`bluv-learn:application-rate-limit:v1\u0000${routeKey}\u0000${subjectKind}\u0000${subject}`, 'utf8')
    .digest('hex');
}

function createIntegrationLimiter() {
  return createApplicationRateLimiter({
    authSecret: rateLimitTestSecret,
    clock: { now: () => new Date(rateLimitTestNow) },
    repository: createPostgresApplicationRateLimitRepository(rateLimitPool),
  });
}

beforeAll(async () => {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
});

afterAll(async () => {
  await rateLimitPool.end();
  if (connected) await client.end();
});

describe('identity application rate-limit migration and PostgreSQL behavior', () => {
  it('stores only the approved application bucket fields', async () => {
    const columns = await client.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'identity_application_rate_limit_buckets' order by ordinal_position",
    );

    expect(columns.rows.map(({ column_name }) => column_name)).toEqual([
      'route_key',
      'subject_hash',
      'window_start',
      'count',
      'expires_at',
    ]);
  });

  it('enforces the threshold under concurrent requests using real PostgreSQL', async () => {
    const limiter = createIntegrationLimiter();
    const route: ApplicationRateLimitRoute = 'PUT /api/progress/[lessonId]';
    const accountId = `integration-rate-limit-${randomUUID()}`;
    const subjectHash = testSubjectHash(route, 'account', accountId);

    try {
      const results = await Promise.all(
        Array.from({ length: 45 }, () => limiter.consumeAccountRoute(route, accountId)),
      );
      const stored = await client.query<{
        route_key: string;
        subject_hash: string;
        window_start: Date;
        count: number;
        expires_at: Date;
      }>(
        'select route_key, subject_hash, window_start, count, expires_at from identity_application_rate_limit_buckets where route_key = $1 and subject_hash = $2',
        [route, subjectHash],
      );

      expect(results.filter(({ allowed }) => allowed)).toHaveLength(30);
      expect(results.filter(({ allowed }) => !allowed)).toHaveLength(15);
      expect(stored.rows).toHaveLength(1);
      expect(stored.rows[0]).toMatchObject({
        route_key: route,
        subject_hash: subjectHash,
        count: 30,
        window_start: rateLimitTestNow,
        expires_at: new Date(rateLimitTestNow.getTime() + 60_000),
      });
      expect(JSON.stringify(stored.rows)).not.toContain(accountId);
      expect(JSON.stringify(stored.rows)).not.toContain(rateLimitTestSecret);
    } finally {
      await client.query(
        'delete from identity_application_rate_limit_buckets where route_key = $1 and subject_hash = $2',
        [route, subjectHash],
      );
    }
  });

  it('rolls back the other cancellation bucket when the proof bucket is already full', async () => {
    const limiter = createIntegrationLimiter();
    const route: ApplicationRateLimitRoute = 'POST /api/account/deletion/cancel';
    const proofDigest = createHash('sha256').update(`synthetic-proof-${randomUUID()}`).digest('hex');
    const proofHash = testSubjectHash(route, 'proofDigest', proofDigest);
    const addresses = Array.from({ length: 6 }, (_, index) => `127.0.0.${index + 1}`);
    const addressHashes = addresses.map((address) => testSubjectHash(route, 'trustedClientAddress', address));

    try {
      const passed = await Promise.all(
        addresses
          .slice(0, 5)
          .map((trustedClientAddress) => limiter.consumeDeletionCancellation({ proofDigest, trustedClientAddress })),
      );
      const rejected = await limiter.consumeDeletionCancellation({
        proofDigest,
        trustedClientAddress: addresses[5],
      });
      const stored = await client.query<{ subject_hash: string; count: number }>(
        'select subject_hash, count from identity_application_rate_limit_buckets where route_key = $1 and subject_hash = any($2::text[])',
        [route, [proofHash, ...addressHashes]],
      );

      expect(passed.every(({ allowed }) => allowed)).toBe(true);
      expect(rejected.allowed).toBe(false);
      expect(stored.rows.find(({ subject_hash }) => subject_hash === proofHash)?.count).toBe(5);
      expect(stored.rows.some(({ subject_hash }) => subject_hash === addressHashes[5])).toBe(false);
      expect(stored.rows.map(({ subject_hash }) => subject_hash)).not.toContain(proofDigest);
      expect(JSON.stringify(stored.rows)).not.toContain(proofDigest);
      for (const address of addresses) expect(JSON.stringify(stored.rows)).not.toContain(address);
    } finally {
      await client.query(
        'delete from identity_application_rate_limit_buckets where route_key = $1 and subject_hash = any($2::text[])',
        [route, [proofHash, ...addressHashes]],
      );
    }
  });

  it('rolls back a new proof bucket when the trusted-address bucket is already full', async () => {
    const limiter = createIntegrationLimiter();
    const route: ApplicationRateLimitRoute = 'POST /api/account/deletion/cancel';
    const trustedClientAddress = '127.0.0.200';
    const addressHash = testSubjectHash(route, 'trustedClientAddress', trustedClientAddress);
    const proofDigests = Array.from({ length: 21 }, (_, index) =>
      createHash('sha256').update(`synthetic-address-full-proof-${index}-${randomUUID()}`).digest('hex'),
    );
    const proofHashes = proofDigests.map((proofDigest) => testSubjectHash(route, 'proofDigest', proofDigest));

    try {
      const passed = await Promise.all(
        proofDigests
          .slice(0, 20)
          .map((proofDigest) => limiter.consumeDeletionCancellation({ proofDigest, trustedClientAddress })),
      );
      const rejected = await limiter.consumeDeletionCancellation({
        proofDigest: proofDigests[20],
        trustedClientAddress,
      });
      const stored = await client.query<{ subject_hash: string; count: number; expires_at: Date }>(
        'select subject_hash, count, expires_at from identity_application_rate_limit_buckets where route_key = $1 and subject_hash = any($2::text[])',
        [route, [addressHash, ...proofHashes]],
      );
      const addressBucket = stored.rows.find(({ subject_hash }) => subject_hash === addressHash);
      const persistedProofHashes = stored.rows
        .filter(({ subject_hash }) => proofHashes.includes(subject_hash))
        .map(({ subject_hash }) => subject_hash)
        .sort();

      expect(passed).toHaveLength(20);
      expect(passed.every(({ allowed }) => allowed)).toBe(true);
      expect(rejected).toMatchObject({
        allowed: false,
        remaining: 0,
        resetAt: new Date('2026-12-14T12:15:00.000Z'),
        retryAfterSeconds: 900,
      });
      expect(stored.rows).toHaveLength(21);
      expect(addressBucket).toMatchObject({
        subject_hash: addressHash,
        count: 20,
        expires_at: new Date('2026-12-14T12:15:00.000Z'),
      });
      expect(persistedProofHashes).toEqual(proofHashes.slice(0, 20).sort());
      expect(persistedProofHashes).not.toContain(proofHashes[20]);
    } finally {
      await client.query(
        'delete from identity_application_rate_limit_buckets where route_key = $1 and subject_hash = any($2::text[])',
        [route, [addressHash, ...proofHashes]],
      );
    }
  });
});
