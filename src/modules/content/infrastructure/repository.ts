import { and, asc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { BookSummary, ContentReader, PublishedBook } from '../application/content-reader';
import { books, bookTranslations } from './schema';
import * as schema from './schema';
import { readPublishedBook, readRepositoryLesson } from './content-files';

type Database = NodePgDatabase<typeof schema>;
const englishTranslations = alias(bookTranslations, 'english_translations');
const vietnameseTranslations = alias(bookTranslations, 'vietnamese_translations');

function createSummary(
  row: {
    id: string;
    slug: string;
    firstLessonId: string;
    enTitle: string;
    enDescription: string;
    viTitle: string | null;
    viDescription: string | null;
    viIsFallback: boolean | null;
    enRoadmap: string;
    viRoadmap: string | null;
  },
  locale: 'en' | 'vi',
): BookSummary {
  const hasVietnamese = row.viTitle !== null && row.viDescription !== null && row.viIsFallback === false;
  const useVietnamese = locale === 'vi' && hasVietnamese;
  return {
    id: row.id,
    slug: row.slug,
    firstLessonId: row.firstLessonId,
    title: useVietnamese ? row.viTitle! : row.enTitle,
    description: useVietnamese ? row.viDescription! : row.enDescription,
    contentLocale: useVietnamese ? 'vi' : 'en',
    availableLocales: hasVietnamese ? ['en', 'vi'] : ['en'],
  };
}

export function createContentRepository(
  database: Database,
  contentRoot: string,
  trustedRoot = process.cwd(),
): ContentReader {
  async function selectPublished(slug?: string) {
    const conditions = slug ? and(eq(books.status, 'published'), eq(books.slug, slug)) : eq(books.status, 'published');
    return database
      .select({
        id: books.id,
        slug: books.slug,
        level: books.level,
        prerequisites: books.prerequisites,
        enTitle: englishTranslations.title,
        enDescription: englishTranslations.description,
        enRoadmap: englishTranslations.roadmap,
        viTitle: vietnameseTranslations.title,
        viDescription: vietnameseTranslations.description,
        viRoadmap: vietnameseTranslations.roadmap,
        viIsFallback: vietnameseTranslations.isFallback,
      })
      .from(books)
      .innerJoin(
        englishTranslations,
        and(eq(englishTranslations.bookId, books.id), eq(englishTranslations.locale, 'en')),
      )
      .leftJoin(
        vietnameseTranslations,
        and(eq(vietnameseTranslations.bookId, books.id), eq(vietnameseTranslations.locale, 'vi')),
      )
      .where(conditions)
      .orderBy(asc(books.sortOrder));
  }

  return {
    async listPublished(locale) {
      const rows = await selectPublished();
      const summaries: BookSummary[] = [];
      for (const row of rows) {
        const manifest = await readPublishedBook(contentRoot, row.id, row.slug, trustedRoot);
        if (!manifest) continue;
        const firstLessonId = manifest.lessons[0];
        summaries.push(createSummary({ ...row, firstLessonId }, locale));
      }
      return summaries;
    },

    async listPublishedLessonPairs() {
      const rows = await selectPublished();
      const pairs: Array<{ bookId: string; lessonId: string }> = [];
      for (const row of rows) {
        const manifest = await readPublishedBook(contentRoot, row.id, row.slug, trustedRoot);
        if (manifest) pairs.push(...manifest.lessons.map((lessonId) => ({ bookId: row.id, lessonId })));
      }
      return pairs;
    },

    async getPublishedBook(locale, slug) {
      const rows = await selectPublished(slug);
      const row = rows[0];
      if (!row) return null;
      const manifest = await readPublishedBook(contentRoot, row.id, row.slug, trustedRoot);
      if (!manifest) return null;
      const firstLessonId = manifest.lessons[0];
      const summary = createSummary({ ...row, firstLessonId }, locale);
      const lessonRecords = await Promise.all(
        manifest.lessons.map((lessonId) => readRepositoryLesson(contentRoot, summary, locale, lessonId, trustedRoot)),
      );
      if (lessonRecords.some((lesson) => lesson === null)) return null;
      const lessons = lessonRecords.map((lesson) => ({
        id: lesson!.lessonId,
        title: lesson!.lessonTitle,
        summary: lesson!.summary,
        content: lesson!.content,
        estimatedMinutes: lesson!.estimatedMinutes,
        tags: [...lesson!.tags],
        contentLocale: lesson!.contentLocale,
        availableLocales: lesson!.availableLocales,
      }));
      return {
        ...summary,
        level: row.level as 'beginner' | 'intermediate' | 'advanced',
        prerequisites: [...row.prerequisites],
        roadmap: summary.contentLocale === 'vi' && row.viRoadmap ? row.viRoadmap : row.enRoadmap,
        lessons,
      } satisfies PublishedBook;
    },

    async getLesson(locale, slug, lessonId) {
      const rows = await selectPublished(slug);
      const row = rows[0];
      if (!row) return null;
      const manifest = await readPublishedBook(contentRoot, row.id, row.slug, trustedRoot);
      if (!manifest) return null;
      const firstLessonId = manifest.lessons[0];
      const summary = createSummary({ ...row, firstLessonId }, locale);
      const lesson = await readRepositoryLesson(contentRoot, summary, locale, lessonId, trustedRoot);
      return lesson ? { ...summary, ...lesson } : null;
    },
  };
}
