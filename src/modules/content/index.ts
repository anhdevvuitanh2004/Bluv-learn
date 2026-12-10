import { contentRepository } from './infrastructure/composition';
import { createContentQueries as createQueries } from './application/content-queries';

export type { BookSummary, ContentReader, LessonRecord } from './application/content-reader';
export { createContentQueries } from './application/content-queries';
export {
  bookManifestSchema,
  bookMetadataSchema,
  finalTestSchema,
  lessonFrontmatterSchema,
  quizSchema,
} from './schemas';
const contentQueries = createQueries(contentRepository);
export const listPublishedBooks = contentQueries.listPublishedBooks;
export const getLesson = contentQueries.getLesson;
