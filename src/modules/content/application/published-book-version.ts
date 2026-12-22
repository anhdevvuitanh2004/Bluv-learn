export type PublishedBookVersionContext = {
  bookId: string;
  slug: string;
  contentVersionId: string;
  lessons: Array<{ lessonId: string; contentRevisionHash: string }>;
};
