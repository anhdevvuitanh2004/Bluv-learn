import { getLesson as getLessonUseCase } from './get-lesson';
import { listPublishedBooks as listPublishedBooksUseCase } from './list-published-books';
import type { ContentReader } from './content-reader';
import type { BookSummary, LessonRecord, PublishedBook } from './content-reader';
import { bookSlugSchema, lessonIdSchema } from '../schemas';

function publicSummary(book: BookSummary): BookSummary {
  return {
    id: book.id,
    slug: book.slug,
    firstLessonId: book.firstLessonId,
    title: book.title,
    description: book.description,
    contentLocale: book.contentLocale,
    availableLocales: [...book.availableLocales],
  };
}

function publicBook(book: PublishedBook): PublishedBook {
  return {
    ...publicSummary(book),
    level: book.level,
    prerequisites: [...book.prerequisites],
    roadmap: book.roadmap,
    lessons: book.lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      summary: lesson.summary,
      content: lesson.content,
      estimatedMinutes: lesson.estimatedMinutes,
      tags: [...(lesson.tags ?? [])],
      contentLocale: lesson.contentLocale,
      availableLocales: [...lesson.availableLocales],
    })),
  };
}

function publicLesson(lesson: LessonRecord): LessonRecord {
  return {
    ...publicSummary(lesson),
    lessonId: lesson.lessonId,
    lessonTitle: lesson.lessonTitle,
    summary: lesson.summary,
    level: lesson.level,
    estimatedMinutes: lesson.estimatedMinutes,
    prerequisites: [...lesson.prerequisites],
    tags: [...lesson.tags],
    lastVerified: lesson.lastVerified,
    sectionOutline: lesson.sectionOutline.map((section) => ({ ...section })),
    content: lesson.content,
    contentLocale: lesson.contentLocale,
    availableLocales: [...lesson.availableLocales],
  };
}

export function createContentQueries(reader: ContentReader) {
  return {
    listPublishedBooks(locale: 'en' | 'vi') {
      return listPublishedBooksUseCase(reader, locale).then((books) => books.map(publicSummary));
    },
    listPublishedLessonPairs() {
      return reader
        .listPublishedLessonPairs()
        .then((pairs) => pairs.map(({ bookId, lessonId }) => ({ bookId, lessonId })));
    },
    async resolvePrerequisiteTitles(locale: 'en' | 'vi', slug: string, prerequisiteIds: string[]) {
      if (!bookSlugSchema.safeParse(slug).success) return [];
      const lessonIds = [
        ...new Set(
          prerequisiteIds.filter(
            (lessonId) => lessonId.trim().toLowerCase() !== 'none' && lessonIdSchema.safeParse(lessonId).success,
          ),
        ),
      ];
      if (lessonIds.length === 0) return [];

      const [publishedBooks, publishedLessonPairs] = await Promise.all([
        listPublishedBooksUseCase(reader, locale),
        reader.listPublishedLessonPairs(),
      ]);
      const bookSlugsById = new Map(publishedBooks.map((book) => [book.id, book.slug]));
      const bookIdsByLessonId = new Map<string, string | null>();
      for (const { bookId, lessonId } of publishedLessonPairs) {
        if (!bookSlugsById.has(bookId)) continue;
        if (bookIdsByLessonId.has(lessonId)) {
          bookIdsByLessonId.set(lessonId, null);
        } else {
          bookIdsByLessonId.set(lessonId, bookId);
        }
      }

      const lessons = await Promise.all(
        lessonIds.map(async (lessonId) => {
          const bookId = bookIdsByLessonId.get(lessonId);
          const ownerSlug = bookId ? bookSlugsById.get(bookId) : undefined;
          return ownerSlug ? reader.getLesson(locale, ownerSlug, lessonId) : null;
        }),
      );
      return lessons.flatMap((lesson) =>
        lesson
          ? [
              {
                lessonId: lesson.lessonId,
                lessonTitle: lesson.lessonTitle,
                contentLocale: lesson.contentLocale,
              },
            ]
          : [],
      );
    },
    async getPublishedBook(locale: 'en' | 'vi', slug: string) {
      if (!bookSlugSchema.safeParse(slug).success) return Promise.resolve(null);
      const book = await reader.getPublishedBook(locale, slug);
      if (!book) return null;
      const lessons = await Promise.all(
        book.lessons.map(async (lesson) => {
          const content =
            typeof lesson.content === 'string'
              ? lesson.content
              : (await reader.getLesson(locale, slug, lesson.id))?.content;
          return content === undefined ? null : { ...lesson, content };
        }),
      );
      if (lessons.some((lesson) => lesson === null)) return null;
      return publicBook({
        ...book,
        lessons: lessons.filter((lesson) => lesson !== null),
      });
    },
    getLesson(locale: 'en' | 'vi', slug: string, lessonId: string) {
      if (!bookSlugSchema.safeParse(slug).success || !lessonIdSchema.safeParse(lessonId).success) {
        return Promise.resolve(null);
      }
      return getLessonUseCase(reader, locale, slug, lessonId).then((lesson) => (lesson ? publicLesson(lesson) : null));
    },
  };
}
