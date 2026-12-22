import 'server-only';
import type { PoolClient } from 'pg';
import { createLessonMasteryRecorder, type LessonQuizMasteryInput } from '../application/lesson-mastery';

export function recordLessonQuizMasteryInTransaction(
  transaction: Pick<PoolClient, 'query'>,
  input: LessonQuizMasteryInput,
): Promise<boolean> {
  const recorder = createLessonMasteryRecorder({
    async recordFirstQualifying(record) {
      const result = await transaction.query(
        `insert into lesson_mastery
          (user_id, lesson_id, content_version_id, qualifying_attempt_id, score_numerator, score_denominator, mastered_at)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (user_id, lesson_id, content_version_id) do nothing
         returning qualifying_attempt_id`,
        [
          record.userId,
          record.lessonId,
          record.contentVersionId,
          record.attemptId,
          record.scoreNumerator,
          record.scoreDenominator,
          record.masteredAt,
        ],
      );
      return result.rowCount === 1;
    },
  });
  return recorder.record(input);
}
