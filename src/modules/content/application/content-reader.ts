export type BookSummary = {
  id: string;
  slug: string;
  firstLessonId: string;
  title: string;
  description: string;
  contentLocale: 'en' | 'vi';
  availableLocales: Array<'en' | 'vi'>;
};

export type LessonRecord = BookSummary & {
  lessonId: string;
  lessonTitle: string;
  content: string;
  contentLocale: 'en' | 'vi';
  availableLocales: Array<'en' | 'vi'>;
};

export type ContentReader = {
  listPublished(locale: 'en' | 'vi'): Promise<BookSummary[]>;
  getLesson(locale: 'en' | 'vi', slug: string, lessonId: string): Promise<LessonRecord | null>;
};
