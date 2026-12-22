import { describe, expect, it, vi } from 'vitest';
import type { Pool, PoolClient } from 'pg';
import { createPostgresProgressTransferAdapter } from '../../../src/modules/learning/infrastructure/progress-transfer-repository';

describe('PostgreSQL progress transfer transaction cleanup', () => {
  it('discards a client when rollback fails and preserves both errors', async () => {
    const workError = new Error('work failed');
    const rollbackError = new Error('rollback failed');
    const query = vi.fn().mockResolvedValueOnce({ rows: [], rowCount: null }).mockRejectedValueOnce(rollbackError);
    const release = vi.fn();
    const client = { query, release } as unknown as PoolClient;
    const pool = { connect: vi.fn().mockResolvedValue(client) } as unknown as Pool;
    const { transactionRunner } = createPostgresProgressTransferAdapter(pool);

    let actualError: unknown;
    try {
      await transactionRunner.run(async () => {
        throw workError;
      });
    } catch (error) {
      actualError = error;
    }

    expect(actualError).toBeInstanceOf(AggregateError);
    expect((actualError as AggregateError).errors).toEqual([workError, rollbackError]);
    expect(release).toHaveBeenCalledExactlyOnceWith(rollbackError);
  });
});
