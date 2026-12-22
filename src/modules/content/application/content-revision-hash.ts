import { createHash } from 'node:crypto';
import type { LessonRecord } from './content-reader';

export function hashCanonicalEnglishLesson(lesson: LessonRecord): string {
  const canonical = {
    bookId: lesson.id,
    bookSlug: lesson.slug,
    firstLessonId: lesson.firstLessonId,
    bookTitle: lesson.title,
    bookDescription: lesson.description,
    bookContentLocale: lesson.contentLocale,
    bookAvailableLocales: [...lesson.availableLocales],
    lessonId: lesson.lessonId,
    lessonTitle: lesson.lessonTitle,
    summary: lesson.summary,
    level: lesson.level,
    estimatedMinutes: lesson.estimatedMinutes,
    prerequisites: [...lesson.prerequisites],
    tags: [...lesson.tags],
    lastVerified: lesson.lastVerified,
    sectionOutline: lesson.sectionOutline.map(({ key, title }) => ({ key, title })),
    content: lesson.content,
    contentLocale: lesson.contentLocale,
    availableLocales: [...lesson.availableLocales],
  };
  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}
