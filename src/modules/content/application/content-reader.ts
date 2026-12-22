import type { LessonIndexItem, LessonSection, Locale } from '../client';

export type { LessonIndexItem, LessonSection, LessonSectionKey, Locale } from '../client';

export type BookSummary = {
  id: string;
  slug: string;
  firstLessonId: string;
  title: string;
  description: string;
  contentLocale: Locale;
  availableLocales: Locale[];
};

export type PublishedBook = BookSummary & {
  level: 'beginner' | 'intermediate' | 'advanced';
  prerequisites: string[];
  roadmap: string;
  lessons: LessonIndexItem[];
};
export type PublishedLessonPair = { bookId: string; lessonId: string };

export type LessonRecord = BookSummary & {
  lessonId: string;
  lessonTitle: string;
  summary: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  estimatedMinutes: number;
  prerequisites: string[];
  tags: string[];
  lastVerified: string;
  sectionOutline: LessonSection[];
  content: string;
  contentLocale: Locale;
  availableLocales: Locale[];
};

export type PrerequisiteTitle = Pick<LessonRecord, 'lessonId' | 'lessonTitle' | 'contentLocale'>;

export type ContentReader = {
  listPublished(locale: Locale): Promise<BookSummary[]>;
  listPublishedLessonPairs(): Promise<PublishedLessonPair[]>;
  getPublishedBook(locale: Locale, slug: string): Promise<PublishedBook | null>;
  getLesson(locale: Locale, slug: string, lessonId: string): Promise<LessonRecord | null>;
};
