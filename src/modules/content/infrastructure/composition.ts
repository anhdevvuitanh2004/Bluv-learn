import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { getEnv } from '../../../shared/env';
import * as schema from './schema';
import { createContentRepository } from './repository';
import { createPostgresAssessmentReader } from './assessment-repository';
import type { ContentReader } from '../application/content-reader';
import type { PublishedBookVersionContext } from '../application/published-book-version';
import { hashCanonicalEnglishLesson } from '../application/content-revision-hash';
import { readPublishedBook } from './content-files';
import type { SqlQueryExecutor } from '../../../shared';

let contentRepositoryInstance: ContentReader | undefined;
let assessmentReaderInstance: ReturnType<typeof createPostgresAssessmentReader> | undefined;
let poolInstance: Pool | undefined;

function getPool(): Pool {
  if (!poolInstance) {
    const { DATABASE_URL } = getEnv();
    poolInstance = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5_000 });
  }
  return poolInstance;
}

function getRepository(): ContentReader {
  if (!contentRepositoryInstance) {
    contentRepositoryInstance = createContentRepository(
      drizzle(getPool(), { schema }),
      resolve(process.cwd(), 'content/books'),
    );
  }
  return contentRepositoryInstance;
}

function getAssessmentReader() {
  if (!assessmentReaderInstance) assessmentReaderInstance = createPostgresAssessmentReader(getPool());
  return assessmentReaderInstance;
}

export const contentRepository: ContentReader = {
  listPublished(locale) {
    return getRepository().listPublished(locale);
  },
  getLesson(locale, slug, lessonId) {
    return getRepository().getLesson(locale, slug, lessonId);
  },
  listPublishedLessonPairs() {
    return getRepository().listPublishedLessonPairs();
  },
  getPublishedBook(locale, slug) {
    return getRepository().getPublishedBook(locale, slug);
  },
};

export async function getPublishedBookVersionContext(
  bookId: string,
  transaction?: SqlQueryExecutor,
): Promise<PublishedBookVersionContext | null> {
  const selectedQuery = `select b.id as book_id, b.slug, current_version.id as content_version_id
     from books b
     join lateral (
       select id from content_versions where book_id = b.id order by version desc limit 1
     ) current_version on true
     where b.id = $1 and b.status = 'published'${transaction ? ' for share of b' : ''}`;
  const selected = transaction
    ? await transaction.query<{
        book_id: string;
        slug: string;
        content_version_id: string;
      }>(selectedQuery, [bookId])
    : await getPool().query<{
        book_id: string;
        slug: string;
        content_version_id: string;
      }>(selectedQuery, [bookId]);
  const row = selected.rows[0];
  if (!row) return null;

  const contentRoot = resolve(process.cwd(), 'content/books');
  const manifest = await readPublishedBook(contentRoot, row.book_id, row.slug);
  if (!manifest) return null;

  const versionLessonsQuery = `select lesson_id, content_revision_hash
     from lesson_versions where content_version_id = $1 order by lesson_order${transaction ? ' for share' : ''}`;
  const versionLessons = transaction
    ? await transaction.query<{ lesson_id: string; content_revision_hash: string }>(versionLessonsQuery, [
        row.content_version_id,
      ])
    : await getPool().query<{ lesson_id: string; content_revision_hash: string }>(versionLessonsQuery, [
        row.content_version_id,
      ]);
  if (
    versionLessons.rows.length !== manifest.lessons.length ||
    versionLessons.rows.some((lesson, index) => lesson.lesson_id !== manifest.lessons[index])
  ) {
    return null;
  }

  const lessons: PublishedBookVersionContext['lessons'] = [];
  for (const versionLesson of versionLessons.rows) {
    const canonicalLesson = await getRepository().getLesson('en', row.slug, versionLesson.lesson_id);
    if (!canonicalLesson || hashCanonicalEnglishLesson(canonicalLesson) !== versionLesson.content_revision_hash) {
      return null;
    }
    lessons.push({ lessonId: versionLesson.lesson_id, contentRevisionHash: versionLesson.content_revision_hash });
  }

  return {
    bookId: row.book_id,
    slug: row.slug,
    contentVersionId: row.content_version_id,
    lessons,
  };
}

export async function getPublishedBookSlugsById(bookIds: readonly string[]): Promise<Record<string, string>> {
  if (bookIds.length === 0) return {};
  const requested = new Set(bookIds);
  const books = await getRepository().listPublished('en');
  return Object.fromEntries(books.filter((book) => requested.has(book.id)).map((book) => [book.id, book.slug]));
}

export const contentAssessmentReader: ReturnType<typeof createPostgresAssessmentReader> = {
  getCurrentPublishedAssessment(assessmentId, locale) {
    return getAssessmentReader().getCurrentPublishedAssessment(assessmentId, locale);
  },
  getCurrentPublishedLessonQuizId(bookSlug, lessonId) {
    return getAssessmentReader().getCurrentPublishedLessonQuizId(bookSlug, lessonId);
  },
  getCurrentPublishedFinalTestId(bookSlug) {
    return getAssessmentReader().getCurrentPublishedFinalTestId(bookSlug);
  },
  getPublishedAssessmentVersion(input, locale) {
    return getAssessmentReader().getPublishedAssessmentVersion(input, locale);
  },
};
