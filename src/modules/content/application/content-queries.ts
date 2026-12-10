import { getLesson as getLessonUseCase } from './get-lesson';
import { listPublishedBooks as listPublishedBooksUseCase } from './list-published-books';
import type { ContentReader } from './content-reader';
import { bookSlugSchema, lessonIdSchema } from '../schemas';

export function createContentQueries(reader: ContentReader) {
  return {
    listPublishedBooks(locale: 'en' | 'vi') {
      return listPublishedBooksUseCase(reader, locale);
    },
    getLesson(locale: 'en' | 'vi', slug: string, lessonId: string) {
      if (!bookSlugSchema.safeParse(slug).success || !lessonIdSchema.safeParse(lessonId).success) {
        return Promise.resolve(null);
      }
      return getLessonUseCase(reader, locale, slug, lessonId);
    },
  };
}
