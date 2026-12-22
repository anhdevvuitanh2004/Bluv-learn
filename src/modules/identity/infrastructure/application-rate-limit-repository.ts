import type { Pool } from 'pg';
import type {
  ApplicationRateLimitBucket,
  ApplicationRateLimitConsumption,
  ApplicationRateLimitRepository,
} from '../application/application-rate-limiter';

type OrderedBucket = { bucket: ApplicationRateLimitBucket; originalIndex: number };

export function createPostgresApplicationRateLimitRepository(pool: Pool): ApplicationRateLimitRepository {
  return {
    async consume(buckets: readonly ApplicationRateLimitBucket[], now: Date): Promise<ApplicationRateLimitConsumption> {
      if (buckets.length === 0) throw new Error('application_rate_limit_buckets_required');

      const client = await pool.connect();
      let transactionOpen = false;
      let releaseError: Error | undefined;

      try {
        await client.query('begin');
        transactionOpen = true;
        await client.query('delete from identity_application_rate_limit_buckets where expires_at <= $1', [now]);

        const orderedBuckets = orderBuckets(buckets);
        const counts = new Array<number>(buckets.length);
        const blockedBucketIndexes: number[] = [];

        for (const { bucket, originalIndex } of orderedBuckets) {
          const result = await client.query<{ count: number }>(
            `insert into identity_application_rate_limit_buckets
              (route_key, subject_hash, window_start, count, expires_at)
             values ($1, $2, $3, 1, $4)
             on conflict (route_key, subject_hash, window_start)
             do update set
               count = identity_application_rate_limit_buckets.count + 1,
               expires_at = excluded.expires_at
             where identity_application_rate_limit_buckets.count < $5
             returning count`,
            [bucket.routeKey, bucket.subjectHash, bucket.windowStart, bucket.expiresAt, bucket.maxRequests],
          );

          if (result.rows.length === 0) {
            blockedBucketIndexes.push(originalIndex);
            continue;
          }
          counts[originalIndex] = Number(result.rows[0].count);
        }

        if (blockedBucketIndexes.length > 0) {
          await client.query('rollback');
          transactionOpen = false;
          return { allowed: false, blockedBucketIndexes };
        }

        await client.query('commit');
        transactionOpen = false;
        return { allowed: true, counts };
      } catch (error) {
        if (transactionOpen) {
          try {
            await client.query('rollback');
          } catch (rollbackError) {
            releaseError = new Error('application_rate_limit_transaction_rollback_failed');
            throw new AggregateError([error, rollbackError], 'application_rate_limit_transaction_failed');
          }
        }
        throw error;
      } finally {
        client.release(releaseError);
      }
    },
  };
}

function orderBuckets(buckets: readonly ApplicationRateLimitBucket[]): OrderedBucket[] {
  return buckets
    .map((bucket, originalIndex) => ({ bucket, originalIndex }))
    .sort((left, right) => {
      const routeOrder = left.bucket.routeKey.localeCompare(right.bucket.routeKey);
      if (routeOrder !== 0) return routeOrder;
      const subjectOrder = left.bucket.subjectHash.localeCompare(right.bucket.subjectHash);
      if (subjectOrder !== 0) return subjectOrder;
      return left.bucket.windowStart.getTime() - right.bucket.windowStart.getTime();
    });
}
