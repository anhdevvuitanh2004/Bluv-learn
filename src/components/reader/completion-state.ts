import type { LessonPair } from '../../modules/learning/client';

export function hasLessonCompletion(completedLessons: readonly LessonPair[], pair: LessonPair): boolean {
  return completedLessons.some((completed) => completed.bookId === pair.bookId && completed.lessonId === pair.lessonId);
}
