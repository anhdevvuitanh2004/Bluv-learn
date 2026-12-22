export type AssessmentLocale = 'en' | 'vi';
export type SynchronizedAssessmentKind = 'lesson_quiz' | 'book_final';

export type SynchronizedAssessment = {
  id: string;
  kind: SynchronizedAssessmentKind;
  bookId: string;
  contentVersionId: string;
  lessonId?: string;
  questions: Array<{
    id: string;
    lessonId: string;
    type: 'knowledge' | 'scenario';
    prompt: string;
    correctOptionId: string;
    options: Array<{ id: string; text: string; explanation: string }>;
  }>;
};

export type AssessmentReader = {
  getCurrentPublishedAssessment(assessmentId: string, locale: AssessmentLocale): Promise<SynchronizedAssessment | null>;
  getCurrentPublishedLessonQuizId(bookSlug: string, lessonId: string): Promise<string | null>;
  getCurrentPublishedFinalTestId(bookSlug: string): Promise<string | null>;
  getPublishedAssessmentVersion(
    input: { assessmentId: string; kind: SynchronizedAssessmentKind; contentVersionId: string },
    locale: AssessmentLocale,
  ): Promise<SynchronizedAssessment | null>;
};
