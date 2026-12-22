import type { Pool } from 'pg';
import type { SqlQueryExecutor } from '../../../shared';

type FinalTestAttemptRow = {
  attempt_id: string;
  book_id: string;
  content_version_id: string;
  assessment_kind: 'lesson_quiz' | 'book_final';
  score_numerator: number;
  score_denominator: number;
  submitted_at: Date;
};

const finalTestAttemptsQuery = `select attempt_id, book_id, content_version_id, assessment_kind,
       score_numerator, score_denominator, submitted_at
     from quiz_attempts
     where user_id = $1 and book_id = $2 and content_version_id = $3
       and assessment_kind = 'book_final'
     order by submitted_at, attempt_id`;

export function createPostgresCertificateFinalTestAttemptReader(pool: Pool) {
  return {
    async listFinalTestAttempts(
      input: { userId: string; bookId: string; contentVersionId: string },
      transaction?: SqlQueryExecutor,
    ) {
      const query = transaction ? `${finalTestAttemptsQuery} for share` : finalTestAttemptsQuery;
      const values = [input.userId, input.bookId, input.contentVersionId];
      const result = transaction
        ? await transaction.query<FinalTestAttemptRow>(query, values)
        : await pool.query<FinalTestAttemptRow>(query, values);
      return result.rows.map((row) => ({
        attemptId: row.attempt_id,
        bookId: row.book_id,
        contentVersionId: row.content_version_id,
        kind: row.assessment_kind,
        scoreNumerator: row.score_numerator,
        scoreDenominator: row.score_denominator,
        submittedAt: row.submitted_at,
      }));
    },
  };
}
