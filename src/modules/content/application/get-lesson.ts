import type { ContentReader } from './content-reader';

export function getLesson(reader: ContentReader, locale: 'en' | 'vi', slug: string, lessonId: string) {
  return reader.getLesson(locale, slug, lessonId);
}
