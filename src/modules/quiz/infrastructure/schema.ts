import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const quizAttemptSessions = pgTable(
  'quiz_attempt_sessions',
  {
    sessionId: uuid('session_id').defaultRandom().primaryKey(),
    userId: text('user_id').notNull(),
    contentVersionId: uuid('content_version_id').notNull(),
    assessmentKind: text('assessment_kind').notNull(),
    assessmentId: text('assessment_id').notNull(),
    bookId: text('book_id').notNull(),
    lessonId: text('lesson_id'),
    questionOrder: jsonb('question_order').$type<string[]>().notNull(),
    optionOrder: jsonb('option_order').$type<Record<string, string[]>>().notNull(),
    state: text('state').notNull().default('ready'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('quiz_attempt_sessions_one_ready_unique')
      .on(table.userId, table.assessmentId, table.contentVersionId)
      .where(sql`${table.state} = 'ready'`),
    uniqueIndex('quiz_attempt_sessions_identity_unique').on(
      table.sessionId,
      table.userId,
      table.contentVersionId,
      table.assessmentId,
      table.assessmentKind,
    ),
    index('quiz_attempt_sessions_expiry_idx').on(table.state, table.expiresAt),
    index('quiz_attempt_sessions_user_activity_idx').on(table.userId, table.lastActivityAt),
    check('quiz_attempt_sessions_kind_check', sql`${table.assessmentKind} in ('lesson_quiz', 'book_final')`),
    check('quiz_attempt_sessions_state_check', sql`${table.state} in ('ready', 'consumed', 'expired')`),
    check(
      'quiz_attempt_sessions_lifecycle_check',
      sql`(${table.state} = 'ready' and ${table.consumedAt} is null) or (${table.state} = 'consumed' and ${table.consumedAt} is not null) or ${table.state} = 'expired'`,
    ),
  ],
);

export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    attemptId: uuid('attempt_id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => quizAttemptSessions.sessionId, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    contentVersionId: uuid('content_version_id').notNull(),
    assessmentKind: text('assessment_kind').notNull(),
    assessmentId: text('assessment_id').notNull(),
    bookId: text('book_id').notNull(),
    lessonId: text('lesson_id'),
    idempotencyKey: uuid('idempotency_key').notNull(),
    answerDigest: text('answer_digest').notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull(),
    scoreNumerator: integer('score_numerator').notNull(),
    scoreDenominator: integer('score_denominator').notNull(),
    passed: boolean('passed').notNull(),
    masteryRecorded: boolean('mastery_recorded').notNull().default(false),
  },
  (table) => [
    uniqueIndex('quiz_attempts_session_unique').on(table.sessionId),
    uniqueIndex('quiz_attempts_user_idempotency_unique').on(table.userId, table.idempotencyKey),
    uniqueIndex('quiz_attempts_attempt_user_version_unique').on(table.attemptId, table.userId, table.contentVersionId),
    index('quiz_attempts_user_assessment_version_time_idx').on(
      table.userId,
      table.assessmentId,
      table.contentVersionId,
      table.submittedAt,
    ),
    index('quiz_attempts_user_book_time_idx').on(table.userId, table.bookId, table.submittedAt),
    check('quiz_attempts_kind_check', sql`${table.assessmentKind} in ('lesson_quiz', 'book_final')`),
    check('quiz_attempts_digest_check', sql`${table.answerDigest} ~ '^[a-f0-9]{64}$'`),
    check('quiz_attempts_score_denominator_check', sql`${table.scoreDenominator} > 0`),
    check(
      'quiz_attempts_score_numerator_check',
      sql`${table.scoreNumerator} >= 0 and ${table.scoreNumerator} <= ${table.scoreDenominator}`,
    ),
  ],
);

export const quizAttemptAnswers = pgTable(
  'quiz_attempt_answers',
  {
    attemptId: uuid('attempt_id')
      .notNull()
      .references(() => quizAttempts.attemptId, { onDelete: 'cascade' }),
    contentVersionId: uuid('content_version_id').notNull(),
    assessmentKind: text('assessment_kind').notNull(),
    assessmentId: text('assessment_id').notNull(),
    questionId: text('question_id').notNull(),
    selectedOptionId: text('selected_option_id').notNull(),
    correctOptionId: text('correct_option_id').notNull(),
    isCorrect: boolean('is_correct').notNull(),
  },
  (table) => [
    uniqueIndex('quiz_attempt_answers_attempt_question_unique').on(table.attemptId, table.questionId),
    check('quiz_attempt_answers_kind_check', sql`${table.assessmentKind} in ('lesson_quiz', 'book_final')`),
    check('quiz_attempt_answers_assessment_id_check', sql`length(${table.assessmentId}) between 1 and 160`),
    check('quiz_attempt_answers_question_id_check', sql`length(${table.questionId}) between 1 and 160`),
    check('quiz_attempt_answers_selected_id_check', sql`length(${table.selectedOptionId}) between 1 and 160`),
    check('quiz_attempt_answers_correct_id_check', sql`length(${table.correctOptionId}) between 1 and 160`),
  ],
);
