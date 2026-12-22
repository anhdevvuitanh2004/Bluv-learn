import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, primaryKey, text, timestamp, uuid, uniqueIndex } from 'drizzle-orm/pg-core';

export const lessonProgress = pgTable(
  'lesson_progress',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id').notNull(),
    lessonId: text('lesson_id').notNull(),
    contentRevisionHash: text('content_revision_hash').notNull(),
    contentVersionId: uuid('content_version_id'),
    completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('lesson_progress_user_completed_idx').on(table.userId, table.completedAt),
    index('lesson_progress_user_content_version_completed_idx').on(
      table.userId,
      table.contentVersionId,
      table.completedAt,
    ),
    uniqueIndex('lesson_progress_user_lesson_version_unique')
      .on(table.userId, table.lessonId, table.contentVersionId)
      .where(sql`${table.contentVersionId} is not null`),
    uniqueIndex('lesson_progress_legacy_revision_unique')
      .on(table.userId, table.lessonId, table.contentRevisionHash)
      .where(sql`${table.contentVersionId} is null`),
    check('lesson_progress_revision_hash_check', sql`${table.contentRevisionHash} ~ '^[a-f0-9]{64}$'`),
    check('lesson_progress_lesson_id_check', sql`${table.lessonId} ~ '^\\d{2}-[a-z0-9]+(-[a-z0-9]+)*$'`),
  ],
);

export const progressImports = pgTable(
  'progress_imports',
  {
    userId: text('user_id').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    payloadDigest: text('payload_digest').notNull(),
    acceptedCount: integer('accepted_count').notNull().default(0),
    alreadyCompleteCount: integer('already_complete_count').notNull().default(0),
    rejectedCount: integer('rejected_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'progress_imports_pkey',
      columns: [table.userId, table.idempotencyKey],
    }),
    index('progress_imports_user_created_idx').on(table.userId, table.createdAt),
    check('progress_imports_digest_check', sql`${table.payloadDigest} ~ '^[a-f0-9]{64}$'`),
    check('progress_imports_idempotency_key_check', sql`length(${table.idempotencyKey}) between 1 and 128`),
    check(
      'progress_imports_counts_check',
      sql`${table.acceptedCount} >= 0 and ${table.alreadyCompleteCount} >= 0 and ${table.rejectedCount} >= 0`,
    ),
  ],
);

export const lessonMastery = pgTable(
  'lesson_mastery',
  {
    userId: text('user_id').notNull(),
    lessonId: text('lesson_id').notNull(),
    contentVersionId: uuid('content_version_id').notNull(),
    qualifyingAttemptId: uuid('qualifying_attempt_id').notNull(),
    scoreNumerator: integer('score_numerator').notNull(),
    scoreDenominator: integer('score_denominator').notNull(),
    masteredAt: timestamp('mastered_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.lessonId, table.contentVersionId] }),
    uniqueIndex('lesson_mastery_qualifying_attempt_unique').on(table.qualifyingAttemptId),
    index('lesson_mastery_user_version_idx').on(table.userId, table.contentVersionId),
    check('lesson_mastery_lesson_id_check', sql`${table.lessonId} ~ '^\\d{2}-[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('lesson_mastery_numerator_check', sql`${table.scoreNumerator} >= 0`),
    check('lesson_mastery_denominator_check', sql`${table.scoreDenominator} > 0`),
    check(
      'lesson_mastery_qualifying_score_check',
      sql`${table.scoreNumerator} * 100 >= ${table.scoreDenominator} * 70`,
    ),
  ],
);
