import { beforeEach, describe, expect, it, vi } from 'vitest';

const repository = vi.hoisted(() => ({
  listPublished: vi.fn(),
  getLesson: vi.fn(),
}));

vi.mock('../../../src/modules/content/infrastructure/composition', () => ({ contentRepository: repository }));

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
    expect(repository.getLesson).toHaveBeenCalledWith('en', 'approved-book', '01-introduction');
    expect(contentFacade).not.toHaveProperty('validatePrerequisites');
  });

  it('exposes an injected public query composition that validates route identifiers', async () => {
    const reader = {
      listPublished: vi.fn(async () => []),
      getLesson: vi.fn(async () => null),
    };
    const queries = contentFacade.createContentQueries(reader);

    await queries.listPublishedBooks('en');
    await expect(queries.getLesson('en', '../outside', '01-introduction')).resolves.toBeNull();
    expect(reader.listPublished).toHaveBeenCalledWith('en');
    expect(reader.getLesson).not.toHaveBeenCalled();
  });
});
