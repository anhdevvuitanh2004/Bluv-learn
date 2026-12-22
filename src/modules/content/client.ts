import type { RequiredLessonSectionKey } from './domain/lesson-sections';
export { BOOK_MAX_LESSONS } from './domain/constants.ts';

export type Locale = 'en' | 'vi';
export type LessonSectionKey = RequiredLessonSectionKey;
export type LessonSection = { key: LessonSectionKey; title: string; sourceId?: string };
export type LessonIndexItem = {
  id: string;
  title: string;
  summary: string;
  content: string;
  estimatedMinutes: number;
  tags?: string[];
  contentLocale: Locale;
  availableLocales: Locale[];
};
