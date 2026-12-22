import type { Pool, PoolClient } from 'pg';
import type {
  ProgressImportCompletion,
  ProgressImportRepository,
  ProgressImportSummary,
  ProgressImportTransaction,
  ProgressImportTransactionRunner,
} from '../application/progress-transfer';

type StoredImport = {
  payload_digest: string;
  accepted_count: number;
  already_complete_count: number;
  rejected_count: number;
};

function summaryFromRow(row: StoredImport): ProgressImportSummary {
  return {
    acceptedCount: row.accepted_count,
    alreadyCompleteCount: row.already_complete_count,
    rejectedCount: row.rejected_count,
  };
}

export function createPostgresProgressTransferAdapter(pool: Pool): {
  repository: ProgressImportRepository;
  transactionRunner: ProgressImportTransactionRunner;
} {
  const clients = new WeakMap<ProgressImportTransaction, PoolClient>();

  const transactionRunner: ProgressImportTransactionRunner = {
    async run(operation) {
      const client = await pool.connect();
      const transaction = Object.freeze({ kind: 'progress-import' as const });
      clients.set(transaction, client);
      let transactionOpen = false;
      let released = false;
      try {
        await client.query('begin');
        transactionOpen = true;
        const result = await operation(transaction);
        await client.query('commit');
        transactionOpen = false;
        return result;
      } catch (error) {
        if (transactionOpen) {
          try {
            await client.query('rollback');
            transactionOpen = false;
          } catch (rollbackError) {
            const releaseError =
              rollbackError instanceof Error ? rollbackError : new Error('progress_import_rollback_failed');
            client.release(releaseError);
            released = true;
            throw new AggregateError([error, rollbackError], 'progress_import_transaction_rollback_failed');
          }
        }
        throw error;
      } finally {
        clients.delete(transaction);
        if (!released) client.release();
      }
    },
  };

  const repository: ProgressImportRepository = {
    async findImport(userId, idempotencyKey) {
      const result = await pool.query<StoredImport>(
        `select payload_digest, accepted_count, already_complete_count, rejected_count
         from progress_imports where user_id = $1 and idempotency_key = $2`,
        [userId, idempotencyKey],
      );
      const row = result.rows[0];
      return row ? { payloadDigest: row.payload_digest, summary: summaryFromRow(row) } : null;
    },

    async applyImport(transaction, input) {
      const client = clients.get(transaction);
      if (!client) throw new Error('progress_import_transaction_required');

      const insertedMarker = await client.query<StoredImport>(
        `insert into progress_imports (user_id, idempotency_key, payload_digest, rejected_count)
         values ($1, $2, $3, $4)
         on conflict (user_id, idempotency_key) do nothing
         returning payload_digest, accepted_count, already_complete_count, rejected_count`,
        [input.userId, input.idempotencyKey, input.payloadDigest, input.rejectedCount],
      );

      if (insertedMarker.rows.length === 0) {
        const existing = await client.query<StoredImport>(
          `select payload_digest, accepted_count, already_complete_count, rejected_count
           from progress_imports where user_id = $1 and idempotency_key = $2 for update`,
          [input.userId, input.idempotencyKey],
        );
        const row = existing.rows[0];
        if (!row) throw new Error('progress_import_conflict_row_missing');
        if (row.payload_digest !== input.payloadDigest) return { status: 'conflict' };
        return { status: 'replayed', summary: summaryFromRow(row) };
      }

      let acceptedCount = 0;
      for (const completion of input.completedLessons) {
        const inserted = await client.query(
          `insert into lesson_progress
             (user_id, lesson_id, content_revision_hash, completed_at, updated_at)
           values ($1, $2, $3, $4, $5)
           on conflict (user_id, lesson_id, content_revision_hash)
             where content_version_id is null do nothing
           returning lesson_id`,
          [
            input.userId,
            completion.lessonId,
            completion.contentRevisionHash,
            completion.completedAt,
            completion.updatedAt,
          ],
        );
        acceptedCount += inserted.rowCount ?? 0;
      }

      const alreadyCompleteCount = input.completedLessons.length - acceptedCount;
      const updatedMarker = await client.query<StoredImport>(
        `update progress_imports
         set accepted_count = $3, already_complete_count = $4, rejected_count = $5
         where user_id = $1 and idempotency_key = $2
         returning payload_digest, accepted_count, already_complete_count, rejected_count`,
        [input.userId, input.idempotencyKey, acceptedCount, alreadyCompleteCount, input.rejectedCount],
      );
      const marker = updatedMarker.rows[0];
      if (!marker) throw new Error('progress_import_summary_missing');
      return { status: 'imported', summary: summaryFromRow(marker) };
    },

    async listCompletions(userId): Promise<ProgressImportCompletion[]> {
      const result = await pool.query<{
        lesson_id: string;
        content_revision_hash: string;
        completed_at: Date;
        updated_at: Date;
      }>(
        `select lesson_id, content_revision_hash, completed_at, updated_at
         from lesson_progress where user_id = $1
         order by completed_at, lesson_id, content_revision_hash`,
        [userId],
      );
      return result.rows.map((row) => ({
        lessonId: row.lesson_id,
        contentRevisionHash: row.content_revision_hash,
        completedAt: row.completed_at,
        updatedAt: row.updated_at,
      }));
    },
  };

  return { repository, transactionRunner };
}
