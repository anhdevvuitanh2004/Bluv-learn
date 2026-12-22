import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import { BookSearch } from '../../../src/components/reader/book-search';
import { OverviewLocaleSwitch } from '../../../src/components/reader/overview-locale-switch';
import { OverviewSearchProvider } from '../../../src/components/reader/overview-search-context';
import { BOOK_MAX_LESSONS, bookManifestSchema } from '../../../src/modules/content';
import {
  clearBookSearch,
  findBookLessons,
  isBookQueryWithinLimit,
  MAX_BOOK_QUERY_RAW_CODE_UNITS,
  lessonRoute,
  normalizeBookQuery,
  overviewLocaleRoute,
  searchFeedbackState,
  submitBookSearch,
} from '../../../src/components/reader/search';

const lessons = [
  {
    id: '01-relational-foundations',
    title: 'Relational foundations',
    summary: 'Model data with relations.',
    content: 'The lesson body explains locale-neutral identity across translations.',
    estimatedMinutes: 12,
    tags: ['database', 'postgresql'],
    contentLocale: 'en' as const,
    availableLocales: ['en' as const, 'vi' as const],
  },
  {
    id: '02-indexes',
    title: 'Indexes',
    summary: 'Find rows efficiently.',
    content: 'Bài viết mô tả ngôn ngữ hiển thị và cách tìm kiếm.',
    estimatedMinutes: 8,
    tags: ['indexing'],
    contentLocale: 'en' as const,
    availableLocales: ['en' as const],
  },
];

describe('book-local search', () => {
  it('accepts manifests at the shared per-book lesson maximum and rejects one over', () => {
    const manifest = {
      id: 'book',
      slug: 'book',
      order: 1,
      level: 'beginner',
      prerequisites: [],
      status: 'draft',
    } as const;
    const lessonIds = (count: number) =>
      Array.from({ length: count }, (_, index) => `${String(index + 1).padStart(2, '0')}-lesson-${index + 1}`);

    expect(BOOK_MAX_LESSONS).toBe(50);
    expect(bookManifestSchema.safeParse({ ...manifest, lessons: lessonIds(BOOK_MAX_LESSONS) }).success).toBe(true);
    expect(bookManifestSchema.safeParse({ ...manifest, lessons: lessonIds(BOOK_MAX_LESSONS + 1) }).success).toBe(false);
  });

  it('returns every match for a maximum-sized all-match search', () => {
    const maximumLessons = Array.from({ length: BOOK_MAX_LESSONS }, (_, index) => ({
      ...lessons[index % lessons.length],
      id: `${String(index + 1).padStart(2, '0')}-lesson-${index + 1}`,
      title: `Common topic ${index + 1}`,
      summary: 'Shared maximum topic',
      content: 'A lesson about the shared maximum topic.',
    }));

    const matches = findBookLessons(maximumLessons, 'shared maximum topic');

    expect(matches).toHaveLength(BOOK_MAX_LESSONS);
    expect(matches).toEqual(maximumLessons);
  });

  it('never returns more than the shared maximum for an oversized search index', () => {
    const oversizedLessons = Array.from({ length: BOOK_MAX_LESSONS + 1 }, (_, index) => ({
      ...lessons[index % lessons.length],
      id: `${String(index + 1).padStart(2, '0')}-lesson-${index + 1}`,
      title: `Common topic ${index + 1}`,
      summary: 'Shared maximum topic',
      content: 'A lesson about the shared maximum topic.',
    }));

    expect(findBookLessons(oversizedLessons, 'shared maximum topic')).toHaveLength(BOOK_MAX_LESSONS);
    expect(findBookLessons(oversizedLessons, '')).toHaveLength(BOOK_MAX_LESSONS);
  });

  it('uses locale-independent lowercase normalization', () => {
    const localeLowercase = vi.spyOn(String.prototype, 'toLocaleLowerCase');

    try {
      localeLowercase.mockImplementation(() => {
        throw new Error('Search normalization must not use locale-sensitive lowercasing');
      });

      expect(normalizeBookQuery('I İ ı')).toBe('i i ı');
    } finally {
      localeLowercase.mockRestore();
    }
  });

  it('normalizes without truncation, enforces 100 Unicode code points, and searches available lesson DTOs', () => {
    expect(normalizeBookQuery(`  RÉLATIONAL\n ${'x'.repeat(101)} `)).toBe(`relational ${'x'.repeat(101)}`);
    expect(isBookQueryWithinLimit('🧭'.repeat(100))).toBe(true);
    expect(isBookQueryWithinLimit('🧭'.repeat(101))).toBe(false);
    expect([...normalizeBookQuery('🧭'.repeat(101))]).toHaveLength(101);
    expect(findBookLessons(lessons, 'efficiently').map((lesson) => lesson.id)).toEqual(['02-indexes']);
    expect(findBookLessons(lessons, 'postgresql').map((lesson) => lesson.id)).toEqual(['01-relational-foundations']);
    expect(findBookLessons(lessons, '   ')).toEqual(lessons);
  });

  it('normalizes long indexed lesson content independently of the raw query limit', () => {
    const longContentLesson = {
      ...lessons[1],
      title: 'Long lesson',
      summary: 'Reference notes.',
      content: `${'x'.repeat(MAX_BOOK_QUERY_RAW_CODE_UNITS + 1)} RELATIONAL FOUNDATIONS and CƠ SỞ DỮ LIỆU`,
      tags: [],
    };

    expect(findBookLessons([longContentLesson], 'relational')).toEqual([longContentLesson]);
    expect(findBookLessons([longContentLesson], 'co so du lieu')).toEqual([longContentLesson]);
  });

  it('rejects oversized raw input before normalization or searching lessons', () => {
    const query = 'x'.repeat(MAX_BOOK_QUERY_RAW_CODE_UNITS + 1);
    const normalize = vi.spyOn(String.prototype, 'normalize');
    const unsearchableLessons = new Proxy(lessons, {
      get(target, property, receiver) {
        if (property === 'filter') throw new Error('Rejected queries must not search lesson data');
        return Reflect.get(target, property, receiver);
      },
    });

    try {
      expect(isBookQueryWithinLimit(query)).toBe(false);
      expect(findBookLessons(unsearchableLessons, query)).toEqual([]);
      expect(submitBookSearch(query, true)).toEqual({ input: query, query, hasSubmitted: false });
      expect(normalize).not.toHaveBeenCalled();
    } finally {
      normalize.mockRestore();
    }
  });

  it('does not search lesson data when normalization exceeds the 100-code-point limit', () => {
    const query = '🧭'.repeat(101);
    const unsearchableLessons = new Proxy(lessons, {
      get(target, property, receiver) {
        if (property === 'filter') throw new Error('Rejected queries must not search lesson data');
        return Reflect.get(target, property, receiver);
      },
    });

    expect(findBookLessons(unsearchableLessons, query)).toEqual([]);
  });

  it('finds body-only English and Vietnamese terms while retaining the result summary and duration', () => {
    const englishMatch = findBookLessons(lessons, 'locale-neutral');
    const vietnameseMatch = findBookLessons(lessons, 'ngôn ngữ hiển thị');

    expect(englishMatch.map((lesson) => lesson.id)).toEqual(['01-relational-foundations']);
    expect(vietnameseMatch.map((lesson) => lesson.id)).toEqual(['02-indexes']);
    expect(englishMatch[0]).toMatchObject({
      title: 'Relational foundations',
      summary: 'Model data with relations.',
      estimatedMinutes: 12,
    });
    expect(vietnameseMatch[0]).toMatchObject({
      title: 'Indexes',
      summary: 'Find rows efficiently.',
      estimatedMinutes: 8,
    });
  });

  it('builds locale-prefixed lesson links and only carries bounded queries across locale changes', () => {
    expect(lessonRoute('vi', 'database', '01-relational-foundations')).toBe(
      '/vi/books/database/lessons/01-relational-foundations',
    );
    expect(overviewLocaleRoute('vi', 'database', 'joins & keys')).toBe('/vi/books/database?q=joins%20%26%20keys');
    expect(overviewLocaleRoute('en', 'database', 'x'.repeat(100))).toBe(`/en/books/database?q=${'x'.repeat(100)}`);
    expect(overviewLocaleRoute('en', 'database', 'x'.repeat(101))).toBe('/en/books/database');
    expect(overviewLocaleRoute('vi', 'database', 'x'.repeat(100_000))).toBe('/vi/books/database');
  });

  it('shows a useful no-results feedback state only after search submission', () => {
    expect(searchFeedbackState(false, 0)).toBe('none');
    expect(searchFeedbackState(true, 0)).toBe('no-results');
    expect(searchFeedbackState(true, 1)).toBe('results');
  });

  it('returns to the default overview when a submitted query normalizes to empty', () => {
    expect(submitBookSearch(' \n\t ', true)).toEqual({ input: '', query: '', hasSubmitted: false });
  });

  it('renders the single overview header locale switch with the active query', () => {
    const messages = {
      reader: {
        switchToVietnamese: 'Switch to Vietnamese',
        switchToEnglish: 'Switch to English',
        searchHeading: 'Search this book',
        searchLabel: 'Search available lessons',
        searchSubmit: 'Search',
        searchResultsHeading: 'Matching lessons',
        availableLessons: 'Available lessons',
        readingMinutes: '{count, plural, one {# minute} other {# minutes}}',
        startLesson: 'Start lesson: {title}',
        searchResultCount: '{count, plural, one {# lesson found} other {# lessons found}}',
        noSearchResults: 'No lessons match that search. Try another title or topic.',
        clearSearch: 'Clear search',
        englishFallback: 'English content',
        fallbackContentLabel: '({label})',
      },
    };
    const overview = createElement(OverviewSearchProvider, {
      initialQuery: 'joins & keys',
      children: createElement(
        'div',
        null,
        createElement('header', null, createElement(OverviewLocaleSwitch, { locale: 'en', slug: 'database' })),
        createElement(BookSearch, { lessons, locale: 'en', slug: 'database' }),
      ),
    });
    const markup = renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: 'en',
        messages,
        children: overview,
      }),
    );

    expect(markup).toContain('Switch to Vietnamese');
    expect(markup).toContain('href="/vi/books/database?q=joins%20%26%20keys"');
    expect(markup.match(/Switch to Vietnamese/g)).toHaveLength(1);
    expect(markup).toContain('No lessons match that search. Try another title or topic.');
    expect(markup).toContain('Clear search');
  });

  it('clears the input and active query and restores all real lesson results', () => {
    const cleared = clearBookSearch(lessons);

    expect(cleared).toEqual({ input: '', query: '', hasSubmitted: false, results: lessons });
    expect(findBookLessons(lessons, cleared.query)).toEqual(lessons);
    expect(searchFeedbackState(cleared.hasSubmitted, cleared.results.length)).toBe('none');
    expect(cleared.results.map(({ summary, estimatedMinutes }) => ({ summary, estimatedMinutes }))).toEqual([
      { summary: 'Model data with relations.', estimatedMinutes: 12 },
      { summary: 'Find rows efficiently.', estimatedMinutes: 8 },
    ]);
  });

  it('renders the full available list once before search and replaces it with submitted results', () => {
    const messages = {
      reader: {
        searchHeading: 'Search this book',
        searchLabel: 'Search available lessons',
        searchSubmit: 'Search',
        searchResultsHeading: 'Matching lessons',
        availableLessons: 'Available lessons',
        readingMinutes: '{count, plural, one {# minute} other {# minutes}}',
        startLesson: 'Start lesson: {title}',
        searchResultCount: '{count, plural, one {# lesson found} other {# lessons found}}',
        noSearchResults: 'No lessons match that search.',
        searchQueryTooLong: 'Shorten your query and submit again.',
        clearSearch: 'Clear search',
        englishFallback: 'English content',
        fallbackContentLabel: '({label})',
      },
    };
    const overview = createElement(OverviewSearchProvider, {
      initialQuery: '',
      children: createElement(BookSearch, { lessons, locale: 'en', slug: 'database' }),
    });
    const markup = renderToStaticMarkup(
      createElement(NextIntlClientProvider, { locale: 'en', messages, children: overview }),
    );

    expect(markup.match(/<ol/g)).toHaveLength(1);
    expect(markup).toContain('Relational foundations');
    expect(markup).toContain('Indexes');
    expect(markup).toContain('Model data with relations.');
    expect(markup).toContain('12 minutes');
    expect(markup).toContain('Find rows efficiently.');
    expect(markup).toContain('8 minutes');
    expect(markup).toMatch(/<ol class="[^"]+" aria-label="Available lessons">/);
    expect(markup).toContain('aria-label="Available lessons"');
    expect(markup).not.toContain('Clear search');
    expect(markup).not.toContain('lesson found');
  });

  it('renders submitted matches in the single list region without the unfiltered lessons', () => {
    const messages = {
      reader: {
        searchHeading: 'Search this book',
        searchLabel: 'Search available lessons',
        searchSubmit: 'Search',
        searchResultsHeading: 'Matching lessons',
        availableLessons: 'Available lessons',
        readingMinutes: '{count, plural, one {# minute} other {# minutes}}',
        startLesson: 'Start lesson: {title}',
        searchResultCount: '{count, plural, one {# lesson found} other {# lessons found}}',
        noSearchResults: 'No lessons match that search.',
        searchQueryTooLong: 'Shorten your query and submit again.',
        clearSearch: 'Clear search',
        englishFallback: 'English content',
        fallbackContentLabel: '({label})',
      },
    };
    const overview = createElement(OverviewSearchProvider, {
      initialQuery: 'Indexes',
      children: createElement(BookSearch, { lessons, locale: 'en', slug: 'database' }),
    });
    const markup = renderToStaticMarkup(
      createElement(NextIntlClientProvider, { locale: 'en', messages, children: overview }),
    );

    expect(markup.match(/<ol/g)).toHaveLength(1);
    expect(markup).toContain('1 lesson found');
    expect(markup).toContain('>Start lesson: Indexes</a>');
    expect(markup).toContain('Find rows efficiently.');
    expect(markup).toContain('8 minutes');
    expect(markup).toContain('Clear search');
    expect(markup).not.toContain('Relational foundations');
  });

  it('keeps an over-limit query visible and announces the correction without truncating it', () => {
    const query = '🧭'.repeat(101);
    const messages = {
      reader: {
        searchHeading: 'Search this book',
        searchLabel: 'Search available lessons',
        searchSubmit: 'Search',
        searchResultsHeading: 'Matching lessons',
        availableLessons: 'Available lessons',
        readingMinutes: '{count, plural, one {# minute} other {# minutes}}',
        searchResultCount: '{count, plural, one {# lesson found} other {# lessons found}}',
        noSearchResults: 'No lessons match that search.',
        searchQueryTooLong: 'Shorten your query and submit again.',
        clearSearch: 'Clear search',
        englishFallback: 'English content',
        fallbackContentLabel: '({label})',
      },
    };
    const overview = createElement(OverviewSearchProvider, {
      initialQuery: query,
      children: createElement(BookSearch, { lessons, locale: 'en', slug: 'database' }),
    });
    const markup = renderToStaticMarkup(
      createElement(NextIntlClientProvider, { locale: 'en', messages, children: overview }),
    );

    expect(markup).toContain(`value="${query}"`);
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('Shorten your query and submit again.');
    expect(markup).toContain('Relational foundations');
    expect(markup).not.toContain('lesson found');
  });
});
