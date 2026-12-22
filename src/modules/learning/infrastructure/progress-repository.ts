import type { Pool } from 'pg';
import type { ProgressRepository } from '../application/server-progress';

export function createPostgresProgressRepository(pool: Pool): ProgressRepository {
  return {
    async findCompletion(userId, lessonId, contentVersionId, contentRevisionHash) {
      const result = await pool.query<{ completed_at: Date; updated_at: Date }>(
        `select completed_at, updated_at from lesson_progress
         where user_id = $1 and lesson_id = $2 and content_version_id = $3 and content_revision_hash = $4`,
        [userId, lessonId, contentVersionId, contentRevisionHash],
      );
      const row = result.rows[0];
      return row ? { completedAt: row.completed_at, updatedAt: row.updated_at } : null;
    },

    async complete(input) {
      const client = await pool.connect();
      try {
        const inserted = await client.query<{ completed_at: Date; updated_at: Date }>(
          `insert into lesson_progress
             (user_id, lesson_id, content_revision_hash, content_version_id, completed_at, updated_at)
           values ($1, $2, $3, $4, $5, $6)
           on conflict (user_id, lesson_id, content_version_id)
             where content_version_id is not null do nothing
           returning completed_at, updated_at`,
          [
            input.userId,
            input.lessonId,
            input.contentRevisionHash,
            input.contentVersionId,
            input.completedAt,
            input.updatedAt,
          ],
        );
        if (inserted.rows[0]) {
          return { completedAt: inserted.rows[0].completed_at, updatedAt: inserted.rows[0].updated_at };
        }

        const existing = await client.query<{ content_revision_hash: string; completed_at: Date; updated_at: Date }>(
          `select content_revision_hash, completed_at, updated_at from lesson_progress
           where user_id = $1 and lesson_id = $2 and content_version_id = $3`,
          [input.userId, input.lessonId, input.contentVersionId],
        );
        const row = existing.rows[0];
        if (!row) throw new Error('lesson_progress_conflict_row_missing');
        if (row.content_revision_hash !== input.contentRevisionHash) {
          throw new Error('lesson_progress_version_conflict');
        }
        return { completedAt: row.completed_at, updatedAt: row.updated_at };
      } finally {
        client.release();
      }
    },
  };
}
