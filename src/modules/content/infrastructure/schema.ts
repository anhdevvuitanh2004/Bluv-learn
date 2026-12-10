import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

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
