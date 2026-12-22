import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const books = pgTable(
  'books',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    sortOrder: integer('sort_order').notNull(),
    level: text('level').notNull(),
    status: text('status').notNull(),
    prerequisites: jsonb('prerequisites').$type<string[]>().notNull().default([]),
  },
  (table) => [
    index('books_status_sort_order_idx').on(table.status, table.sortOrder),
    check('books_order_positive', sql`${table.sortOrder} > 0`),
    check('books_level_check', sql`${table.level} in ('beginner', 'intermediate', 'advanced')`),
    check('books_status_check', sql`${table.status} in ('draft', 'published')`),
  ],
);

export const bookTranslations = pgTable(
  'book_translations',
  {
    bookId: text('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    roadmap: text('roadmap').notNull(),
    isFallback: boolean('is_fallback').notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.bookId, table.locale] }),
    check('book_translations_locale_check', sql`${table.locale} in ('en', 'vi')`),
  ],
);

export const contentVersions = pgTable(
  'content_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookId: text('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
    contentHash: text('content_hash').notNull(),
    sourceRevision: text('source_revision').notNull(),
    snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('content_versions_book_version_unique').on(table.bookId, table.version),
    uniqueIndex('content_versions_book_hash_unique').on(table.bookId, table.contentHash),
    check('content_versions_version_check', sql`${table.version} > 0`),
    check('content_versions_hash_check', sql`${table.contentHash} ~ '^[a-f0-9]{64}$'`),
  ],
);

export const lessonVersions = pgTable(
  'lesson_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    contentVersionId: uuid('content_version_id')
      .notNull()
      .references(() => contentVersions.id, { onDelete: 'restrict' }),
    lessonId: text('lesson_id').notNull(),
    lessonOrder: integer('lesson_order').notNull(),
    sourceHash: text('source_hash').notNull(),
    contentRevisionHash: text('content_revision_hash').notNull(),
  },
  (table) => [
    uniqueIndex('lesson_versions_content_lesson_unique').on(table.contentVersionId, table.lessonId),
    uniqueIndex('lesson_versions_content_order_unique').on(table.contentVersionId, table.lessonOrder),
    uniqueIndex('lesson_versions_id_content_lesson_unique').on(table.id, table.contentVersionId, table.lessonId),
    index('lesson_versions_revision_hash_idx').on(table.lessonId, table.contentRevisionHash),
    check('lesson_versions_order_positive', sql`${table.lessonOrder} > 0`),
    check('lesson_versions_lesson_id_check', sql`${table.lessonId} ~ '^\\d{2}-[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('lesson_versions_source_hash_check', sql`${table.sourceHash} ~ '^[a-f0-9]{64}$'`),
    check('lesson_versions_revision_hash_check', sql`${table.contentRevisionHash} ~ '^[a-f0-9]{64}$'`),
  ],
);

export const lessonTranslations = pgTable(
  'lesson_translations',
  {
    lessonVersionId: uuid('lesson_version_id')
      .notNull()
      .references(() => lessonVersions.id, { onDelete: 'restrict' }),
    locale: text('locale').notNull(),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    content: text('content').notNull(),
    frontmatter: jsonb('frontmatter').$type<Record<string, unknown>>().notNull(),
    sourceHash: text('source_hash').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.lessonVersionId, table.locale] }),
    check('lesson_translations_locale_check', sql`${table.locale} in ('en', 'vi')`),
    check('lesson_translations_source_hash_check', sql`${table.sourceHash} ~ '^[a-f0-9]{64}$'`),
  ],
);

export const quizQuestionVersions = pgTable(
  'quiz_question_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    contentVersionId: uuid('content_version_id')
      .notNull()
      .references(() => contentVersions.id, { onDelete: 'restrict' }),
    questionId: text('question_id').notNull(),
    assessmentId: text('assessment_id').notNull(),
    assessmentKind: text('assessment_kind').notNull(),
    bookId: text('book_id').notNull(),
    lessonId: text('lesson_id').notNull(),
    questionOrder: integer('question_order').notNull(),
    questionType: text('question_type').notNull(),
  },
  (table) => [
    uniqueIndex('quiz_question_versions_version_question_unique').on(table.contentVersionId, table.questionId),
    uniqueIndex('quiz_question_versions_order_unique').on(
      table.contentVersionId,
      table.assessmentId,
      table.questionOrder,
    ),
    uniqueIndex('quiz_question_versions_identity_unique').on(
      table.id,
      table.contentVersionId,
      table.assessmentId,
      table.assessmentKind,
    ),
    uniqueIndex('quiz_question_versions_content_assessment_question_unique').on(
      table.contentVersionId,
      table.assessmentId,
      table.assessmentKind,
      table.questionId,
    ),
    index('quiz_question_versions_assessment_idx').on(table.assessmentId, table.contentVersionId, table.questionOrder),
    check('quiz_question_versions_kind_check', sql`${table.assessmentKind} in ('lesson_quiz', 'book_final')`),
    check('quiz_question_versions_order_check', sql`${table.questionOrder} > 0`),
    check('quiz_question_versions_type_check', sql`${table.questionType} in ('knowledge', 'scenario')`),
    check('quiz_question_versions_question_id_check', sql`length(${table.questionId}) between 1 and 160`),
    check('quiz_question_versions_assessment_id_check', sql`length(${table.assessmentId}) between 1 and 160`),
  ],
);

export const quizQuestionTranslations = pgTable(
  'quiz_question_translations',
  {
    questionVersionId: uuid('question_version_id')
      .notNull()
      .references(() => quizQuestionVersions.id, { onDelete: 'restrict' }),
    locale: text('locale').notNull(),
    prompt: text('prompt').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.questionVersionId, table.locale] }),
    check('quiz_question_translations_locale_check', sql`${table.locale} in ('en', 'vi')`),
  ],
);

export const quizOptionVersions = pgTable(
  'quiz_option_versions',
  {
    questionVersionId: uuid('question_version_id')
      .notNull()
      .references(() => quizQuestionVersions.id, { onDelete: 'restrict' }),
    locale: text('locale').notNull(),
    optionId: text('option_id').notNull(),
    text: text('text').notNull(),
    isCorrect: boolean('is_correct').notNull(),
    explanation: text('explanation').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.questionVersionId, table.locale, table.optionId] }),
    check('quiz_option_versions_locale_check', sql`${table.locale} in ('en', 'vi')`),
    check('quiz_option_versions_id_check', sql`length(${table.optionId}) between 1 and 160`),
    check('quiz_option_versions_text_check', sql`length(btrim(${table.text})) > 0`),
    check('quiz_option_versions_explanation_check', sql`length(btrim(${table.explanation})) > 0`),
  ],
);
