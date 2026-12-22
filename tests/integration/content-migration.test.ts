import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { ReactElement, ReactNode } from 'react';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../../src/shared';
import { connectAndAssertLocalPostgresServer, createIntegrationDatabaseClient } from './database-safety';
import { createContentQueries } from '../../src/modules/content';
import { createContentRepository } from '../../src/modules/content/infrastructure/repository';
import * as contentSchema from '../../src/modules/content/infrastructure/schema';

const databaseURL = getEnv().DATABASE_URL;
const client = createIntegrationDatabaseClient(databaseURL);
let connected = false;
let fixtureParent = '';
let fixtureContentRoot = '';

beforeAll(async () => {
  await connectAndAssertLocalPostgresServer(client);
  connected = true;
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
  fixtureParent = await mkdtemp(join(tmpdir(), 'bluv-s0-content-read-path-'));
  fixtureContentRoot = join(fixtureParent, 'books');
  await cp(resolve('tests/fixtures/content/reader'), join(fixtureContentRoot, 'e2e-sample-book'), {
    recursive: true,
  });
  const manifestPath = join(fixtureContentRoot, 'e2e-sample-book/book.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  await writeFile(manifestPath, JSON.stringify({ ...manifest, status: 'published' }));
});

afterAll(async () => {
  if (connected) await client.end();
  if (fixtureParent) await rm(fixtureParent, { recursive: true, force: true });
});

describe('initial content migration', () => {
  it('creates the two empty content tables with their documented keys', async () => {
    const tables = await client.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' and tablename in ('books', 'book_translations') order by tablename",
    );
    expect(tables.rows.map((row) => row.tablename)).toEqual(['book_translations', 'books']);
    const counts = await client.query<{ books: string; translations: string }>(
      'select (select count(*) from books) as books, (select count(*) from book_translations) as translations',
    );
    expect(counts.rows[0]).toEqual({ books: '0', translations: '0' });
  });

  it('creates the books status and sort-order index for the catalog query', async () => {
    const result = await client.query<{ indexdef: string }>(
      "select indexdef from pg_indexes where schemaname = 'public' and tablename = 'books' and indexname = 'books_status_sort_order_idx'",
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].indexdef).toMatch(/\(status, sort_order\)/);
  });

  it('enforces translation locale constraints and foreign keys', async () => {
    await expect(
      client.query(
        "insert into book_translations (book_id, locale, title, description, roadmap) values ('missing-book', 'en', 'x', 'x', 'x')",
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await client.query(
      "insert into books (id, slug, sort_order, level, status) values ('migration-test', 'migration-test', 1, 'beginner', 'draft')",
    );
    await expect(
      client.query(
        "insert into book_translations (book_id, locale, title, description, roadmap) values ('migration-test', 'fr', 'x', 'x', 'x')",
      ),
    ).rejects.toMatchObject({ code: '23514' });
    await client.query("delete from books where id = 'migration-test'");
  });

  it('enforces unique slugs, positive order, and allowed book level and status', async () => {
    await client.query(
      "insert into books (id, slug, sort_order, level, status) values ('constraint-owner', 'unique-synthetic-slug', 1, 'beginner', 'draft')",
    );
    try {
      await expect(
        client.query(
          "insert into books (id, slug, sort_order, level, status) values ('duplicate-slug', 'unique-synthetic-slug', 2, 'beginner', 'draft')",
        ),
      ).rejects.toMatchObject({ code: '23505' });
      await expect(
        client.query(
          "insert into books (id, slug, sort_order, level, status) values ('invalid-order', 'invalid-order', 0, 'beginner', 'draft')",
        ),
      ).rejects.toMatchObject({ code: '23514' });
      await expect(
        client.query(
          "insert into books (id, slug, sort_order, level, status) values ('invalid-level', 'invalid-level', 1, 'expert', 'draft')",
        ),
      ).rejects.toMatchObject({ code: '23514' });
      await expect(
        client.query(
          "insert into books (id, slug, sort_order, level, status) values ('invalid-status', 'invalid-status', 1, 'beginner', 'published-without-validation')",
        ),
      ).rejects.toMatchObject({ code: '23514' });
    } finally {
      await client.query("delete from books where id = 'constraint-owner'");
    }
  });

  it('returns a seeded published book and English translation through the Drizzle read path', async () => {
    await client.query(
      "insert into books (id, slug, sort_order, level, status) values ('s0-fixture-book', 'e2e-sample-book', 1, 'beginner', 'published')",
    );
    await client.query(
      "insert into book_translations (book_id, locale, title, description, roadmap) values ('s0-fixture-book', 'en', 'Synthetic book', 'Synthetic description', '<script>database source is not evaluated</script>')",
    );
    try {
      const repository = createContentRepository(
        drizzle(client, { schema: contentSchema }),
        fixtureContentRoot,
        fixtureParent,
      );
      const content = createContentQueries(repository);
      await expect(content.listPublishedBooks('en')).resolves.toContainEqual({
        id: 's0-fixture-book',
        slug: 'e2e-sample-book',
        firstLessonId: '01-introduction',
        title: 'Synthetic book',
        description: 'Synthetic description',
        contentLocale: 'en',
        availableLocales: ['en'],
      });
      await expect(content.listPublishedBooks('vi')).resolves.toContainEqual({
        id: 's0-fixture-book',
        slug: 'e2e-sample-book',
        firstLessonId: '01-introduction',
        title: 'Synthetic book',
        description: 'Synthetic description',
        contentLocale: 'en',
        availableLocales: ['en'],
      });
      const englishLesson = await content.getLesson('en', 'e2e-sample-book', '01-introduction');
      expect(englishLesson).not.toBeNull();
      expect(englishLesson?.contentLocale).toBe('en');
      expect(englishLesson?.content).toContain('## Read the lesson');
      expect(englishLesson?.content).toContain('<Callout>Repository-owned **callout**.</Callout>');
      expect(englishLesson?.content).not.toContain('database source is not evaluated');
      const vietnameseLesson = await content.getLesson('vi', 'e2e-sample-book', '01-introduction');
      expect(vietnameseLesson?.contentLocale).toBe('en');
      await expect(content.getLesson('en', '../outside', '01-introduction')).resolves.toBeNull();
    } finally {
      await client.query("delete from books where id = 's0-fixture-book'");
    }
  });

  it('excludes draft books from every public content reader query', async () => {
    const draftBookId = `draft-reader-regression-${randomUUID()}`;
    const draftBookSlug = `draft-reader-regression-${randomUUID()}`;
    const draftFixtureRoot = join(fixtureContentRoot, draftBookSlug);
    const draftManifestPath = join(draftFixtureRoot, 'book.json');
    await cp(resolve('tests/fixtures/content/reader'), draftFixtureRoot, { recursive: true });
    const manifest = JSON.parse(await readFile(draftManifestPath, 'utf8'));
    await writeFile(
      draftManifestPath,
      JSON.stringify({ ...manifest, id: draftBookId, slug: draftBookSlug, status: 'published' }),
    );

    const repository = createContentRepository(
      drizzle(client, { schema: contentSchema }),
      fixtureContentRoot,
      fixtureParent,
    );
    const content = createContentQueries(repository);

    try {
      await client.query('insert into books (id, slug, sort_order, level, status) values ($1, $2, 9999, $3, $4)', [
        draftBookId,
        draftBookSlug,
        'beginner',
        'draft',
      ]);
      await client.query(
        'insert into book_translations (book_id, locale, title, description, roadmap) values ($1, $2, $3, $4, $5), ($1, $6, $7, $8, $9)',
        [
          draftBookId,
          'en',
          'Draft reader regression',
          'English draft description',
          'English draft roadmap',
          'vi',
          'Bản đọc nháp kiểm thử',
          'Mô tả bản nháp tiếng Việt',
          'Lộ trình bản nháp tiếng Việt',
        ],
      );

      const englishBooks = await content.listPublishedBooks('en');
      expect(englishBooks.map(({ id }) => id)).not.toContain(draftBookId);
      const vietnameseBooks = await content.listPublishedBooks('vi');
      expect(vietnameseBooks.map(({ id }) => id)).not.toContain(draftBookId);
      await expect(content.getPublishedBook('en', draftBookSlug)).resolves.toBeNull();
      await expect(content.getLesson('en', draftBookSlug, '01-introduction')).resolves.toBeNull();
      const lessonPairs = await content.listPublishedLessonPairs();
      expect(lessonPairs.some(({ bookId }) => bookId === draftBookId)).toBe(false);
    } finally {
      await client.query('delete from books where id = $1', [draftBookId]);
    }
  });

  it('serves a seeded lesson through the public content facade and app route', async () => {
    await client.query(
      "insert into books (id, slug, sort_order, level, status) values ('s0-fixture-book', 'e2e-sample-book', 1, 'beginner', 'published')",
    );
    await client.query(
      "insert into book_translations (book_id, locale, title, description, roadmap) values ('s0-fixture-book', 'en', 'Route fixture', 'Route description', 'Synthetic roadmap')",
    );
    const repository = createContentRepository(
      drizzle(client, { schema: contentSchema }),
      fixtureContentRoot,
      fixtureParent,
    );
    const content = createContentQueries(repository);
    const getLesson = vi.fn(content.getLesson);
    const listPublishedLessonPairs = vi.fn(content.listPublishedLessonPairs);
    const getCurrentPublishedLessonQuizId = vi.fn(async () => null);
    const resolvePrerequisiteTitles = vi.fn(async () => []);
    try {
      vi.doMock('../../src/modules/content', () => ({
        getCurrentPublishedLessonQuizId,
        getLesson,
        listPublishedLessonPairs,
        resolvePrerequisiteTitles,
      }));
      vi.doMock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }));
      vi.doMock('next/navigation', () => ({
        notFound: () => {
          throw new Error('Unexpected not-found route.');
        },
      }));
      vi.doMock('next/link', () => ({ default: 'a' }));
      const { default: LessonPage } = await import('../../src/app/[locale]/books/[slug]/lessons/[lesson]/page');
      const page = await LessonPage({
        params: Promise.resolve({ locale: 'en', slug: 'e2e-sample-book', lesson: '01-introduction' }),
      });
      const pageChildren = (page as ReactElement<{ children: ReactNode[] }>).props.children;
      expect(JSON.stringify(pageChildren)).not.toContain('reader.quizHeading');
      const main = pageChildren[1] as ReactElement<{ children: ReactNode[] }>;
      const article = main.props.children[2] as ReactElement<{ lang: string; children: ReactNode }>;

      expect(article.props.lang).toBe('en');
      expect(JSON.stringify(article.props.children)).toContain('## Read the lesson');
      expect(JSON.stringify(article.props.children)).toContain('Repository-owned **callout**');
      expect(getLesson).toHaveBeenCalledWith('en', 'e2e-sample-book', '01-introduction');
      expect(listPublishedLessonPairs).toHaveBeenCalledOnce();
      expect(getCurrentPublishedLessonQuizId).toHaveBeenCalledWith('e2e-sample-book', '01-introduction');
      expect(resolvePrerequisiteTitles).toHaveBeenCalledWith('en', 'e2e-sample-book', []);
      await expect(content.getLesson('en', 'e2e-sample-book', '01-introduction')).resolves.toMatchObject({
        id: 's0-fixture-book',
        lessonId: '01-introduction',
      });
    } finally {
      vi.doUnmock('../../src/modules/content');
      vi.doUnmock('next-intl/server');
      vi.doUnmock('next/navigation');
      vi.doUnmock('next/link');
      await client.query("delete from books where id = 's0-fixture-book'");
    }
  });
});
