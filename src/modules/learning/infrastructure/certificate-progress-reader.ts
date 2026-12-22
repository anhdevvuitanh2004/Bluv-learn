import type { Pool } from 'pg';
import type { SqlQueryExecutor } from '../../../shared';

export function createPostgresCertificateProgressReader(pool: Pool) {
  return {
    async listCertificateCompletions(
      input: {
        userId: string;
        contentVersionId: string;
        lessonIds: readonly string[];
      },
      transaction?: SqlQueryExecutor,
    ) {
      if (input.lessonIds.length === 0) return [];
      const query = `select lesson_id, content_version_id, content_revision_hash
         from lesson_progress
         where user_id = $1
           and content_version_id = $2
           and lesson_id = any($3::text[])
         order by lesson_id${transaction ? ' for share' : ''}`;
      const values = [input.userId, input.contentVersionId, [...input.lessonIds]];
      const result = transaction
        ? await transaction.query<{
            lesson_id: string;
            content_version_id: string;
            content_revision_hash: string;
          }>(query, values)
        : await pool.query<{
            lesson_id: string;
            content_version_id: string;
            content_revision_hash: string;
          }>(query, values);
      return result.rows.map(({ lesson_id, content_version_id, content_revision_hash }) => ({
        lessonId: lesson_id,
        contentVersionId: content_version_id,
        contentRevisionHash: content_revision_hash,
      }));
    },
  };
}
