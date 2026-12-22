import 'server-only';
import type { Pool, PoolClient } from 'pg';
import { recordLessonQuizMasteryInTransaction } from '../../learning/index.ts';
import type { Clock } from '../../../shared/index.ts';
import {
  AssessmentServiceError,
  type AssessmentSession,
  type AssessmentSessionRepository,
  type AssessmentSubmissionRecord,
} from '../application/assessment-service';
import type { AssessmentKind } from '../application/assessment-engine';
import { decideAssessmentAttemptAcceptance } from '../application/assessment-attempt-policy';

type SessionRow = {
  session_id: string;
  user_id: string;
  assessment_id: string;
  assessment_kind: AssessmentKind;
  book_id: string;
  lesson_id: string | null;
  content_version_id: string;
  question_order: unknown;
  option_order: unknown;
  state: 'ready' | 'consumed' | 'expired';
  expires_at: Date;
  last_activity_at: Date;
};

type AttemptRow = {
  attempt_id: string;
  user_id: string;
  idempotency_key: string;
  session_id: string;
  assessment_id: string;
  assessment_kind: AssessmentKind;
  book_id: string;
  lesson_id: string | null;
  content_version_id: string;
  answer_digest: string;
  submitted_at: Date;
  score_numerator: number;
  score_denominator: number;
  passed: boolean;
  mastery_recorded: boolean;
};

type AttemptAnswerRow = {
  question_id: string;
  selected_option_id: string;
  correct_option_id: string;
  is_correct: boolean;
};

export function createPostgresAssessmentSessionRepository(pool: Pool, clock: Clock): AssessmentSessionRepository {
  return {
    async startOrResumeSession(input) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
          `quiz-session:${input.userId}:${input.assessmentId}:${input.contentVersionId}`,
        ]);
        await client.query(
          `update quiz_attempt_sessions set state = 'expired'
           where user_id = $1 and assessment_id = $2 and content_version_id = $3
             and state = 'ready' and expires_at <= $4`,
          [input.userId, input.assessmentId, input.contentVersionId, input.now],
        );
        const existing = await client.query<SessionRow>(
          `select session_id, user_id, assessment_id, assessment_kind, book_id, lesson_id,
                  content_version_id, question_order, option_order, state, expires_at, last_activity_at
           from quiz_attempt_sessions
           where user_id = $1 and assessment_id = $2 and content_version_id = $3
             and state = 'ready' and expires_at > $4
           for update`,
          [input.userId, input.assessmentId, input.contentVersionId, input.now],
        );
        if (existing.rows[0]) {
          const refreshed = await client.query<SessionRow>(
            `update quiz_attempt_sessions set last_activity_at = $2, expires_at = $3
             where session_id = $1
             returning session_id, user_id, assessment_id, assessment_kind, book_id, lesson_id,
                       content_version_id, question_order, option_order, state, expires_at, last_activity_at`,
            [existing.rows[0].session_id, input.now, input.expiresAt],
          );
          await client.query('commit');
          return { session: mapSession(refreshed.rows[0]!), resumed: true };
        }

        const inserted = await client.query<SessionRow>(
          `insert into quiz_attempt_sessions
            (session_id, user_id, assessment_id, assessment_kind, book_id, lesson_id,
             content_version_id, question_order, option_order, state, created_at, last_activity_at, expires_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, 'ready', $10, $10, $11)
           returning session_id, user_id, assessment_id, assessment_kind, book_id, lesson_id,
                     content_version_id, question_order, option_order, state, expires_at, last_activity_at`,
          [
            input.sessionId,
            input.userId,
            input.assessmentId,
            input.kind,
            input.bookId,
            input.lessonId ?? null,
            input.contentVersionId,
            JSON.stringify(input.questionOrder),
            JSON.stringify(input.optionOrder),
            input.now,
            input.expiresAt,
          ],
        );
        await client.query('commit');
        return { session: mapSession(inserted.rows[0]!), resumed: false };
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },

    async findSessionForUser(userId, sessionId) {
      const result = await pool.query<SessionRow>(
        `select session_id, user_id, assessment_id, assessment_kind, book_id, lesson_id,
                content_version_id, question_order, option_order, state, expires_at, last_activity_at
         from quiz_attempt_sessions where user_id = $1 and session_id = $2`,
        [userId, sessionId],
      );
      return result.rows[0] ? mapSession(result.rows[0]) : null;
    },

    async listAttemptHistory(userId, assessmentId, limit) {
      const client = await pool.connect();
      try {
        const result = await client.query<AttemptRow>(
          `select attempt_id, user_id, idempotency_key, session_id, assessment_id, assessment_kind,
                  book_id, lesson_id, content_version_id, answer_digest, submitted_at,
                  score_numerator, score_denominator, passed, mastery_recorded
           from quiz_attempts where user_id = $1 and assessment_id = $2
           order by submitted_at desc, attempt_id desc limit $3`,
          [userId, assessmentId, Math.min(Math.max(limit, 1), 50)],
        );
        return Promise.all(result.rows.map((row) => readAttemptRecord(client, row)));
      } finally {
        client.release();
      }
    },

    async submitAtomically(input) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
          `quiz-idempotency:${input.userId}:${input.idempotencyKey}`,
        ]);
        const existing = await client.query<AttemptRow>(
          `select attempt_id, user_id, idempotency_key, session_id, assessment_id, assessment_kind,
                  book_id, lesson_id, content_version_id, answer_digest, submitted_at,
                  score_numerator, score_denominator, passed, mastery_recorded
           from quiz_attempts where user_id = $1 and idempotency_key = $2 for update`,
          [input.userId, input.idempotencyKey],
        );
        if (existing.rows[0]) {
          const row = existing.rows[0];
          const identityMatches =
            row.session_id === input.session.id &&
            row.assessment_id === input.session.assessmentId &&
            row.assessment_kind === input.session.kind &&
            row.content_version_id === input.session.contentVersionId &&
            row.answer_digest === input.answerDigest;
          if (!identityMatches) throw new AssessmentServiceError('submission_conflict');
          const record = await readAttemptRecord(client, row);
          await client.query('commit');
          return { outcome: 'replayed' as const, record };
        }

        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
          `quiz-attempt-policy:${input.userId}:${input.session.assessmentId}:${input.session.contentVersionId}`,
        ]);
        const session = await client.query<SessionRow>(
          `select session_id, user_id, assessment_id, assessment_kind, book_id, lesson_id,
                  content_version_id, question_order, option_order, state, expires_at, last_activity_at
           from quiz_attempt_sessions where user_id = $1 and session_id = $2 for update`,
          [input.userId, input.session.id],
        );
        const storedSession = session.rows[0];
        const transactionNow = clock.now();
        if (
          !storedSession ||
          storedSession.state !== 'ready' ||
          storedSession.expires_at.getTime() <= transactionNow.getTime() ||
          storedSession.assessment_id !== input.session.assessmentId ||
          storedSession.assessment_kind !== input.session.kind ||
          storedSession.content_version_id !== input.session.contentVersionId
        ) {
          throw new AssessmentServiceError('session_unavailable');
        }

        const cutoff = new Date(transactionNow.getTime() - 24 * 60 * 60 * 1_000);
        const previous = await client.query<{ submitted_at: Date }>(
          `select submitted_at from quiz_attempts
           where user_id = $1 and assessment_id = $2 and content_version_id = $3 and submitted_at > $4
           order by submitted_at`,
          [input.userId, input.session.assessmentId, input.session.contentVersionId, cutoff],
        );
        const decision = decideAssessmentAttemptAcceptance(
          previous.rows.map(({ submitted_at }) => submitted_at),
          transactionNow,
        );
        if (!decision.allowed) {
          await client.query('commit');
          return {
            outcome: 'rate_limited' as const,
            remainingAttempts: decision.remainingAttempts,
            retryAfterSeconds: decision.retryAfterSeconds,
          };
        }

        const grade = input.grade();
        const inserted = await client.query<AttemptRow>(
          `insert into quiz_attempts
            (session_id, user_id, content_version_id, assessment_kind, assessment_id, book_id, lesson_id,
             idempotency_key, answer_digest, submitted_at, score_numerator, score_denominator, passed, mastery_recorded)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, false)
           returning attempt_id, user_id, idempotency_key, session_id, assessment_id, assessment_kind,
                     book_id, lesson_id, content_version_id, answer_digest, submitted_at,
                     score_numerator, score_denominator, passed, mastery_recorded`,
          [
            input.session.id,
            input.userId,
            input.session.contentVersionId,
            input.session.kind,
            input.session.assessmentId,
            input.session.bookId,
            input.session.lessonId ?? null,
            input.idempotencyKey,
            input.answerDigest,
            transactionNow,
            grade.scoreNumerator,
            grade.scoreDenominator,
            grade.passed,
          ],
        );
        const attempt = inserted.rows[0]!;
        for (const answer of grade.answers) {
          await client.query(
            `insert into quiz_attempt_answers
              (attempt_id, content_version_id, assessment_kind, assessment_id,
               question_id, selected_option_id, correct_option_id, is_correct)
             values ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              attempt.attempt_id,
              input.session.contentVersionId,
              input.session.kind,
              input.session.assessmentId,
              answer.questionId,
              answer.selectedOptionId,
              answer.correctOptionId,
              answer.isCorrect,
            ],
          );
        }

        const masteryRecorded =
          input.session.kind === 'lesson_quiz' && input.session.lessonId
            ? await recordLessonQuizMasteryInTransaction(client, {
                userId: input.userId,
                attemptId: attempt.attempt_id,
                contentVersionId: input.session.contentVersionId,
                lessonId: input.session.lessonId,
                assessment: {
                  id: input.session.assessmentId,
                  kind: input.session.kind,
                  lessonId: input.session.lessonId,
                },
                scoreNumerator: grade.scoreNumerator,
                scoreDenominator: grade.scoreDenominator,
                masteredAt: transactionNow,
              })
            : false;
        if (masteryRecorded) {
          await client.query('update quiz_attempts set mastery_recorded = true where attempt_id = $1', [
            attempt.attempt_id,
          ]);
        }
        await client.query(
          `update quiz_attempt_sessions set state = 'consumed', consumed_at = $2, last_activity_at = $2
           where session_id = $1 and state = 'ready'`,
          [input.session.id, transactionNow],
        );
        const persisted = await readAttemptRecord(client, { ...attempt, mastery_recorded: masteryRecorded });
        await client.query('commit');
        return { outcome: 'accepted' as const, record: persisted };
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

function mapSession(row: SessionRow): AssessmentSession {
  if (
    !Array.isArray(row.question_order) ||
    !row.question_order.every((value) => typeof value === 'string') ||
    row.option_order === null ||
    typeof row.option_order !== 'object' ||
    Array.isArray(row.option_order)
  ) {
    throw new Error('quiz_session_permutation_storage_invalid');
  }
  const optionOrder = row.option_order as Record<string, unknown>;
  if (
    Object.values(optionOrder).some(
      (value) => !Array.isArray(value) || !value.every((item) => typeof item === 'string'),
    )
  ) {
    throw new Error('quiz_session_permutation_storage_invalid');
  }
  return {
    id: row.session_id,
    userId: row.user_id,
    assessmentId: row.assessment_id,
    kind: row.assessment_kind,
    bookId: row.book_id,
    ...(row.lesson_id ? { lessonId: row.lesson_id } : {}),
    contentVersionId: row.content_version_id,
    questionOrder: row.question_order,
    optionOrder: optionOrder as Record<string, string[]>,
    state: row.state,
    expiresAt: row.expires_at,
    lastActivityAt: row.last_activity_at,
  };
}

async function readAttemptRecord(client: PoolClient, row: AttemptRow): Promise<AssessmentSubmissionRecord> {
  const answerRows = await client.query<AttemptAnswerRow>(
    `select question_id, selected_option_id, correct_option_id, is_correct
     from quiz_attempt_answers where attempt_id = $1 order by question_id`,
    [row.attempt_id],
  );
  return {
    attemptId: row.attempt_id,
    userId: row.user_id,
    idempotencyKey: row.idempotency_key,
    sessionId: row.session_id,
    assessmentId: row.assessment_id,
    kind: row.assessment_kind,
    bookId: row.book_id,
    ...(row.lesson_id ? { lessonId: row.lesson_id } : {}),
    contentVersionId: row.content_version_id,
    answerDigest: row.answer_digest,
    submittedAt: row.submitted_at,
    scoreNumerator: row.score_numerator,
    scoreDenominator: row.score_denominator,
    passed: row.passed,
    masteryRecorded: row.mastery_recorded,
    answers: answerRows.rows.map((answer) => ({
      questionId: answer.question_id,
      selectedOptionId: answer.selected_option_id,
      correctOptionId: answer.correct_option_id,
      isCorrect: answer.is_correct,
    })),
  };
}
