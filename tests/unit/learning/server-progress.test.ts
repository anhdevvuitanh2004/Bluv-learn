import { describe, expect, it, vi } from 'vitest';
import type { BookSummary, LessonRecord, PublishedLessonPair } from '../../../src/modules/content';
import {
  createServerProgressService,
  hashCanonicalEnglishLesson,
  ServerProgressError,
} from '../../../src/modules/learning/application/server-progress';

const book: BookSummary = {
  id: 'book-a',
  slug: 'book-a',
  firstLessonId: '01-introduction',
  title: 'English book title',
  description: 'English book description',
  contentLocale: 'en',
  availableLocales: ['en', 'vi'],
};

const englishLesson: LessonRecord = {
  ...book,
  lessonId: '01-introduction',
  lessonTitle: 'English lesson title',
  summary: 'English lesson summary',
  level: 'beginner',
  estimatedMinutes: 12,
  prerequisites: [],
  tags: ['foundation'],
  lastVerified: '2026-12-14',
  sectionOutline: [{ key: 'outcomes', title: 'Learning outcomes' }],
  content: '# English lesson body\n\nStable canonical lesson text.\n',
};

const pair: PublishedLessonPair = { bookId: book.id, lessonId: englishLesson.lessonId };
const contentVersionId = '00000000-0000-4000-8000-000000000017';
const fixedTime = new Date('2026-12-14T03:00:00.000Z');

function createHarness(options: { pairs?: PublishedLessonPair[]; books?: BookSummary[] } = {}) {
  const pairs = options.pairs ?? [pair];
  const books = options.books ?? [book];
  const rows = new Map<string, { completedAt: Date; updatedAt: Date }>();
  const repository = {
    findCompletion: vi.fn(
      async (userId: string, lessonId: string, versionId: string, contentRevisionHash: string) =>
        rows.get(`${userId}:${lessonId}:${versionId}:${contentRevisionHash}`) ?? null,
    ),
    complete: vi.fn(
      async (input: {
        userId: string;
        lessonId: string;
        contentVersionId: string;
        contentRevisionHash: string;
        completedAt: Date;
        updatedAt: Date;
      }) => {
        const key = `${input.userId}:${input.lessonId}:${input.contentVersionId}:${input.contentRevisionHash}`;
        const existing = rows.get(key);
        if (existing) return existing;
        const created = { completedAt: input.completedAt, updatedAt: input.updatedAt };
        rows.set(key, created);
        return created;
      },
    ),
  };
  const content = {
    listPublishedBooks: vi.fn(async () => books),
    listPublishedLessonPairs: vi.fn(async () => pairs),
    getLesson: vi.fn(async (locale: 'en' | 'vi', slug: string, lessonId: string) =>
      locale === 'en' && slug === book.slug && lessonId === englishLesson.lessonId ? englishLesson : null,
    ),
    getPublishedBookVersionContext: vi.fn(async (bookId: string) =>
      bookId === book.id
        ? {
            bookId,
            contentVersionId,
            lessons: [
              { lessonId: englishLesson.lessonId, contentRevisionHash: hashCanonicalEnglishLesson(englishLesson) },
            ],
          }
        : null,
    ),
  };
  return {
    service: createServerProgressService({ content, repository, clock: { now: () => new Date(fixedTime) } }),
    content,
    repository,
    rows,
  };
}

describe('server progress lesson identity', () => {
  it('rejects unknown and unpublished book/lesson pairs before touching progress storage', async () => {
    const { service, repository } = createHarness();

    await expect(
      service.getStatus({ userId: 'user-a', bookId: 'draft-book', lessonId: '01-introduction' }),
    ).rejects.toMatchObject({
      code: 'lesson_unavailable',
    });
    await expect(service.complete({ userId: 'user-a', bookId: book.id, lessonId: '99-unknown' })).rejects.toMatchObject(
      {
        code: 'lesson_unavailable',
      },
    );
    expect(repository.findCompletion).not.toHaveBeenCalled();
    expect(repository.complete).not.toHaveBeenCalled();
  });

  it('rejects a runtime-ambiguous global lesson ID even when the submitted book pair is listed', async () => {
    const otherBook = { ...book, id: 'book-b', slug: 'book-b' };
    const { service, repository } = createHarness({
      books: [book, otherBook],
      pairs: [pair, { bookId: otherBook.id, lessonId: pair.lessonId }],
    });

    await expect(
      service.complete({ userId: 'user-a', bookId: book.id, lessonId: pair.lessonId }),
    ).rejects.toBeInstanceOf(ServerProgressError);
    await expect(
      service.getStatus({ userId: 'user-a', bookId: otherBook.id, lessonId: pair.lessonId }),
    ).rejects.toMatchObject({
      code: 'lesson_id_ambiguous',
    });
    expect(repository.findCompletion).not.toHaveBeenCalled();
    expect(repository.complete).not.toHaveBeenCalled();
  });

  it('hashes the fixed English lesson DTO deterministically, including stable metadata and body', () => {
    const first = hashCanonicalEnglishLesson(englishLesson);
    const reorderedCopy = structuredClone(englishLesson);

    expect(hashCanonicalEnglishLesson(reorderedCopy)).toBe(first);
    expect(hashCanonicalEnglishLesson({ ...englishLesson, content: `${englishLesson.content}Changed body.` })).not.toBe(
      first,
    );
    expect(hashCanonicalEnglishLesson({ ...englishLesson, lessonTitle: 'Changed canonical metadata' })).not.toBe(first);
    expect(hashCanonicalEnglishLesson({ ...englishLesson, estimatedMinutes: 13 })).not.toBe(first);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('server progress completion', () => {
  it('reads incomplete status and completes idempotently for a user and current revision', async () => {
    const { service, repository } = createHarness();
    const input = { userId: 'user-a', bookId: book.id, lessonId: pair.lessonId };

    await expect(service.getStatus(input)).resolves.toEqual({
      lessonId: pair.lessonId,
      status: 'incomplete',
      completedAt: null,
    });
    const first = await service.complete(input);
    const repeated = await service.complete(input);

    expect(first).toEqual({ lessonId: pair.lessonId, status: 'complete', completedAt: fixedTime });
    expect(repeated).toEqual(first);
    expect(repository.complete).toHaveBeenCalledTimes(2);
    expect(repository.findCompletion).toHaveBeenCalledWith(
      'user-a',
      pair.lessonId,
      contentVersionId,
      expect.any(String),
    );
    await expect(service.getStatus(input)).resolves.toEqual(first);
  });

  it('keeps the session owner boundary when users share the same stable lesson and revision', async () => {
    const { service } = createHarness();
    const input = { bookId: book.id, lessonId: pair.lessonId };

    await service.complete({ ...input, userId: 'user-a' });
    await expect(service.getStatus({ ...input, userId: 'user-b' })).resolves.toEqual({
      lessonId: pair.lessonId,
      status: 'incomplete',
      completedAt: null,
    });
  });
});
