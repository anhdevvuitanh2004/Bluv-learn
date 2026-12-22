import { hashCanonicalEnglishLesson } from '../../content/index.ts';
import type { BookSummary, LessonRecord, PublishedLessonPair } from '../../content/index.ts';
import type { Clock } from '../../../shared/index.ts';

export { hashCanonicalEnglishLesson } from '../../content/index.ts';

export type ServerProgressStatus = {
  lessonId: string;
  status: 'complete' | 'incomplete';
  completedAt: Date | null;
};

type CompletionRecord = { completedAt: Date; updatedAt: Date };

export type ProgressRepository = {
  findCompletion(
    userId: string,
    lessonId: string,
    contentVersionId: string,
    contentRevisionHash: string,
  ): Promise<CompletionRecord | null>;
  complete(input: {
    userId: string;
    lessonId: string;
    contentVersionId: string;
    contentRevisionHash: string;
    completedAt: Date;
    updatedAt: Date;
  }): Promise<CompletionRecord>;
};

type PublishedContent = {
  listPublishedBooks(locale: 'en' | 'vi'): Promise<BookSummary[]>;
  listPublishedLessonPairs(): Promise<PublishedLessonPair[]>;
  getLesson(locale: 'en' | 'vi', slug: string, lessonId: string): Promise<LessonRecord | null>;
  getPublishedBookVersionContext(bookId: string): Promise<{
    bookId: string;
    contentVersionId: string;
    lessons: Array<{ lessonId: string; contentRevisionHash: string }>;
  } | null>;
};

export class ServerProgressError extends Error {
  constructor(readonly code: 'lesson_unavailable' | 'lesson_id_ambiguous' | 'session_required') {
    super(code);
    this.name = 'ServerProgressError';
  }
}

export function createServerProgressService(dependencies: {
  content: PublishedContent;
  repository: ProgressRepository;
  clock: Clock;
}) {
  const { content, repository, clock } = dependencies;

  return {
    async getStatus(input: { userId: string; bookId: string; lessonId: string }): Promise<ServerProgressStatus> {
      if (!input.userId) throw new ServerProgressError('session_required');
      const identity = await resolveLesson(content, input.bookId, input.lessonId);
      const completion = await repository.findCompletion(
        input.userId,
        input.lessonId,
        identity.contentVersionId,
        identity.contentRevisionHash,
      );
      return completion
        ? { lessonId: input.lessonId, status: 'complete', completedAt: completion.completedAt }
        : { lessonId: input.lessonId, status: 'incomplete', completedAt: null };
    },

    async complete(input: { userId: string; bookId: string; lessonId: string }): Promise<ServerProgressStatus> {
      if (!input.userId) throw new ServerProgressError('session_required');
      const identity = await resolveLesson(content, input.bookId, input.lessonId);
      const now = clock.now();
      const completion = await repository.complete({
        userId: input.userId,
        lessonId: input.lessonId,
        contentVersionId: identity.contentVersionId,
        contentRevisionHash: identity.contentRevisionHash,
        completedAt: now,
        updatedAt: now,
      });
      return { lessonId: input.lessonId, status: 'complete', completedAt: completion.completedAt };
    },
  };
}

async function resolveLesson(
  content: PublishedContent,
  bookId: string,
  lessonId: string,
): Promise<{ lesson: LessonRecord; contentVersionId: string; contentRevisionHash: string }> {
  const pairs = await content.listPublishedLessonPairs();
  const sameIdPairs = pairs.filter((pair) => pair.lessonId === lessonId);
  if (sameIdPairs.length > 1) throw new ServerProgressError('lesson_id_ambiguous');
  if (sameIdPairs.length !== 1 || sameIdPairs[0].bookId !== bookId) {
    throw new ServerProgressError('lesson_unavailable');
  }

  const book = (await content.listPublishedBooks('en')).find((candidate) => candidate.id === bookId);
  if (!book) throw new ServerProgressError('lesson_unavailable');
  const lesson = await content.getLesson('en', book.slug, lessonId);
  if (!lesson || lesson.id !== bookId || lesson.lessonId !== lessonId || lesson.contentLocale !== 'en') {
    throw new ServerProgressError('lesson_unavailable');
  }
  const version = await content.getPublishedBookVersionContext(bookId);
  const versionLesson = version?.lessons.find((candidate) => candidate.lessonId === lessonId);
  const liveRevisionHash = hashCanonicalEnglishLesson(lesson);
  if (
    !version ||
    version.bookId !== bookId ||
    !versionLesson ||
    versionLesson.contentRevisionHash !== liveRevisionHash
  ) {
    throw new ServerProgressError('lesson_unavailable');
  }
  return {
    lesson,
    contentVersionId: version.contentVersionId,
    contentRevisionHash: versionLesson.contentRevisionHash,
  };
}
