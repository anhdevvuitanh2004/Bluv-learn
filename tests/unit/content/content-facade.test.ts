import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  listPublished: vi.fn(),
  listPublishedLessonPairs: vi.fn(),
  getPublishedBook: vi.fn(),
  getLesson: vi.fn(),
}));
const assessmentReader = vi.hoisted(() => ({
  getCurrentPublishedAssessment: vi.fn(),
  getCurrentPublishedLessonQuizId: vi.fn(),
  getCurrentPublishedFinalTestId: vi.fn(),
  getPublishedAssessmentVersion: vi.fn(),
}));
const getPublishedBookVersionContext = vi.hoisted(() => vi.fn());
const getPublishedBookSlugsById = vi.hoisted(() => vi.fn());

vi.mock('../../../src/modules/content/infrastructure/composition', () => ({
  contentAssessmentReader: assessmentReader,
  contentRepository: repository,
  getPublishedBookVersionContext,
  getPublishedBookSlugsById,
}));

import * as contentFacade from '../../../src/modules/content';

describe('content public query facade', () => {
  beforeEach(() => {
    repository.getLesson.mockResolvedValue({
      id: 'book-1',
      slug: 'approved-book',
      firstLessonId: '01-introduction',
      title: 'Approved book',
      description: 'Repository owned content.',
      lessonId: '01-introduction',
      lessonTitle: 'Introduction',
      content: '# Introduction\n\nRepository-owned **MDX** source.',
      contentLocale: 'en',
      availableLocales: ['en'],
      summary: 'A learner summary.',
      level: 'beginner',
      estimatedMinutes: 5,
      prerequisites: [],
      tags: ['intro'],
      lastVerified: '2026-12-10',
      sectionOutline: [{ key: 'outcomes', title: 'Outcomes' }],
      sourceHash: 'private-source-hash',
      answerKey: 'private-answer-key',
      repositoryPath: '/private/content/lesson.mdx',
    });
  });

  it('returns source and metadata as a query DTO without rendered markup', async () => {
    const lesson = await contentFacade.getLesson('en', 'approved-book', '01-introduction');

    expect(lesson).toMatchObject({
      lessonTitle: 'Introduction',
      content: '# Introduction\n\nRepository-owned **MDX** source.',
      contentLocale: 'en',
      availableLocales: ['en'],
    });
    expect(lesson).not.toHaveProperty('body');
    expect(lesson).not.toHaveProperty('sourceHash');
    expect(lesson).not.toHaveProperty('answerKey');
    expect(lesson).not.toHaveProperty('repositoryPath');
    expect(repository.getLesson).toHaveBeenCalledWith('en', 'approved-book', '01-introduction');
    expect(contentFacade).not.toHaveProperty('validatePrerequisites');
  });

  it('exposes an injected public query composition that validates route identifiers', async () => {
    const reader = {
      listPublished: vi.fn(async () => []),
      listPublishedLessonPairs: vi.fn(async () => [{ bookId: 'book', lessonId: '01-introduction' }]),
      getPublishedBook: vi.fn(async () => null),
      getLesson: vi.fn(async () => null),
    };
    const queries = contentFacade.createContentQueries(reader);

    await queries.listPublishedBooks('en');
    await expect(queries.listPublishedLessonPairs()).resolves.toEqual([
      { bookId: 'book', lessonId: '01-introduction' },
    ]);
    await expect(queries.getPublishedBook('en', 'database')).resolves.toBeNull();
    await expect(queries.getLesson('en', '../outside', '01-introduction')).resolves.toBeNull();
    expect(reader.listPublished).toHaveBeenCalledWith('en');
    expect(reader.listPublishedLessonPairs).toHaveBeenCalledOnce();
    expect(reader.getPublishedBook).toHaveBeenCalledWith('en', 'database');
    expect(reader.getLesson).not.toHaveBeenCalled();
  });

  it('resolves prerequisite IDs to localized lesson titles and suppresses the none sentinel', async () => {
    const lessons = {
      'database/01-relational-foundations': {
        lessonId: '01-relational-foundations',
        lessonTitle: 'Nền tảng quan hệ',
        contentLocale: 'vi' as const,
      },
      'testing/03-unit-tests': {
        lessonId: '03-unit-tests',
        lessonTitle: 'Unit tests',
        contentLocale: 'en' as const,
      },
      'testing/07-weak-or-flaky-tests-and-ci-diagnosis': {
        lessonId: '07-weak-or-flaky-tests-and-ci-diagnosis',
        lessonTitle: 'Chẩn đoán kiểm thử yếu, chập chờn và CI',
        contentLocale: 'vi' as const,
      },
    };
    const publishedBooks = [
      {
        id: 'database-id',
        slug: 'database',
        firstLessonId: '01-relational-foundations',
        title: 'Database',
        description: 'Database foundations.',
        contentLocale: 'en' as const,
        availableLocales: ['en', 'vi'] as ('en' | 'vi')[],
      },
      {
        id: 'testing-id',
        slug: 'testing',
        firstLessonId: '03-unit-tests',
        title: 'Testing',
        description: 'Testing foundations.',
        contentLocale: 'en' as const,
        availableLocales: ['en', 'vi'] as ('en' | 'vi')[],
      },
    ];
    const reader = {
      listPublished: vi.fn(async () => publishedBooks),
      listPublishedLessonPairs: vi.fn(async () => [
        { bookId: 'database-id', lessonId: '01-relational-foundations' },
        { bookId: 'testing-id', lessonId: '03-unit-tests' },
        { bookId: 'testing-id', lessonId: '07-weak-or-flaky-tests-and-ci-diagnosis' },
      ]),
      getPublishedBook: vi.fn(async () => null),
      getLesson: vi.fn(async (_locale: 'en' | 'vi', slug: string, lessonId: string) => {
        const lesson = lessons[`${slug}/${lessonId}` as keyof typeof lessons];
        return lesson
          ? {
              ...lesson,
              id: slug === 'database' ? 'database-id' : 'testing-id',
              slug,
              firstLessonId: slug === 'database' ? '01-relational-foundations' : '03-unit-tests',
              title: slug === 'database' ? 'Database' : 'Testing',
              description: `${slug} foundations.`,
              summary: 'A lesson.',
              level: 'beginner' as const,
              estimatedMinutes: 10,
              prerequisites: [],
              tags: [],
              lastVerified: '2026-12-17',
              sectionOutline: [],
              content: 'Lesson content.',
              availableLocales: ['en', 'vi'] as ('en' | 'vi')[],
            }
          : null;
      }),
    };
    const queries = contentFacade.createContentQueries(reader);

    await expect(
      queries.resolvePrerequisiteTitles('vi', 'database', [
        'none',
        '01-relational-foundations',
        '03-unit-tests',
        '01-relational-foundations',
        '07-weak-or-flaky-tests-and-ci-diagnosis',
        '03-unit-tests',
      ]),
    ).resolves.toEqual([
      { lessonId: '01-relational-foundations', lessonTitle: 'Nền tảng quan hệ', contentLocale: 'vi' },
      { lessonId: '03-unit-tests', lessonTitle: 'Unit tests', contentLocale: 'en' },
      {
        lessonId: '07-weak-or-flaky-tests-and-ci-diagnosis',
        lessonTitle: 'Chẩn đoán kiểm thử yếu, chập chờn và CI',
        contentLocale: 'vi',
      },
    ]);
    expect(reader.getLesson).toHaveBeenNthCalledWith(1, 'vi', 'database', '01-relational-foundations');
    expect(reader.getLesson).toHaveBeenNthCalledWith(2, 'vi', 'testing', '03-unit-tests');
    expect(reader.getLesson).toHaveBeenNthCalledWith(3, 'vi', 'testing', '07-weak-or-flaky-tests-and-ci-diagnosis');

    reader.getLesson.mockClear();
    reader.listPublished.mockResolvedValueOnce([publishedBooks[0]]);
    await expect(queries.resolvePrerequisiteTitles('vi', 'working-with-ai-agents', ['03-unit-tests'])).resolves.toEqual(
      [],
    );
    expect(reader.getLesson).not.toHaveBeenCalled();

    reader.listPublished.mockClear();
    await expect(queries.resolvePrerequisiteTitles('en', 'database', ['none'])).resolves.toEqual([]);
    expect(reader.getLesson).not.toHaveBeenCalled();
  });

  it('omits a prerequisite ID when multiple published books claim its ownership', async () => {
    const reader = {
      listPublished: vi.fn(async () => [
        {
          id: 'book-a-id',
          slug: 'book-a',
          firstLessonId: '01-introduction',
          title: 'Book A',
          description: 'A published book.',
          contentLocale: 'en' as const,
          availableLocales: ['en'] as ('en' | 'vi')[],
        },
        {
          id: 'book-b-id',
          slug: 'book-b',
          firstLessonId: '01-introduction',
          title: 'Book B',
          description: 'Another published book.',
          contentLocale: 'en' as const,
          availableLocales: ['en'] as ('en' | 'vi')[],
        },
      ]),
      listPublishedLessonPairs: vi.fn(async () => [
        { bookId: 'book-a-id', lessonId: '03-unit-tests' },
        { bookId: 'book-b-id', lessonId: '03-unit-tests' },
      ]),
      getPublishedBook: vi.fn(async () => null),
      getLesson: vi.fn(async () => null),
    };
    const queries = contentFacade.createContentQueries(reader);

    await expect(queries.resolvePrerequisiteTitles('vi', 'working-with-ai-agents', ['03-unit-tests'])).resolves.toEqual(
      [],
    );
    expect(reader.getLesson).not.toHaveBeenCalled();
  });

  it('exposes only a learner-safe published overview DTO', async () => {
    repository.getPublishedBook.mockResolvedValue({
      id: 'book-1',
      slug: 'approved-book',
      title: 'Approved book',
      description: 'For learners.',
      level: 'beginner',
      prerequisites: [],
      roadmap: '# Roadmap',
      contentLocale: 'en',
      availableLocales: ['en'],
      lessons: [
        {
          id: '01-introduction',
          title: 'Introduction',
          summary: 'Start here.',
          estimatedMinutes: 5,
          tags: ['intro', 'safe-topic'],
          contentLocale: 'en',
          availableLocales: ['en'],
        },
      ],
      repositoryPath: '/private/content',
      status: 'published',
    });

    const book = await contentFacade.getPublishedBook('en', 'approved-book');

    expect(book).toMatchObject({
      id: 'book-1',
      slug: 'approved-book',
      roadmap: '# Roadmap',
      lessons: [{ id: '01-introduction', title: 'Introduction', tags: ['intro', 'safe-topic'] }],
    });
    expect(book).not.toHaveProperty('repositoryPath');
    expect(book).not.toHaveProperty('status');
  });

  it('exposes the published lesson-quiz lookup through the public facade', async () => {
    assessmentReader.getCurrentPublishedLessonQuizId.mockResolvedValue('01-introduction-quiz');

    await expect(contentFacade.getCurrentPublishedLessonQuizId('approved-book', '01-introduction')).resolves.toBe(
      '01-introduction-quiz',
    );
    expect(assessmentReader.getCurrentPublishedLessonQuizId).toHaveBeenCalledWith('approved-book', '01-introduction');
  });

  it('exposes the published book-final lookup through the public facade', async () => {
    assessmentReader.getCurrentPublishedFinalTestId.mockResolvedValue('approved-book-final');

    await expect(contentFacade.getCurrentPublishedFinalTestId('approved-book')).resolves.toBe('approved-book-final');
    expect(assessmentReader.getCurrentPublishedFinalTestId).toHaveBeenCalledWith('approved-book');
  });
});
