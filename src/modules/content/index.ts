import {
  contentAssessmentReader,
  contentRepository,
  getPublishedBookVersionContext,
  getPublishedBookSlugsById,
} from './infrastructure/composition';
import { createContentQueries as createQueries } from './application/content-queries';

export type {
  BookSummary,
  ContentReader,
  LessonIndexItem,
  LessonRecord,
  LessonSection,
  LessonSectionKey,
  Locale,
  PrerequisiteTitle,
  PublishedLessonPair,
  PublishedBook,
} from './application/content-reader';
export type { PublishedBookVersionContext } from './application/published-book-version';
export type {
  AssessmentLocale,
  AssessmentReader,
  SynchronizedAssessment,
  SynchronizedAssessmentKind,
} from './application/assessment-reader';
export { BOOK_MAX_LESSONS } from './domain/constants.ts';
export { createContentQueries } from './application/content-queries';
export { hashCanonicalEnglishLesson } from './application/content-revision-hash';
export {
  bookManifestSchema,
  bookMetadataSchema,
  finalTestSchema,
  lessonFrontmatterSchema,
  quizSchema,
} from './schemas';
const contentQueries = createQueries(contentRepository);
export const listPublishedBooks = contentQueries.listPublishedBooks;
export const listPublishedLessonPairs = contentQueries.listPublishedLessonPairs;
export const resolvePrerequisiteTitles = contentQueries.resolvePrerequisiteTitles;
export const getPublishedBook = contentQueries.getPublishedBook;
export const getLesson = contentQueries.getLesson;
export { getPublishedBookVersionContext, getPublishedBookSlugsById };
export const getCurrentPublishedAssessment = contentAssessmentReader.getCurrentPublishedAssessment;
export const getCurrentPublishedLessonQuizId = contentAssessmentReader.getCurrentPublishedLessonQuizId;
export const getCurrentPublishedFinalTestId = contentAssessmentReader.getCurrentPublishedFinalTestId;
export const getPublishedAssessmentVersion = contentAssessmentReader.getPublishedAssessmentVersion;
