import { BOOK_MAX_LESSONS } from '../../modules/content/client';
import type { LessonIndexItem } from '../../modules/content/client';

export const MAX_BOOK_QUERY_CODE_POINTS = 100;
export const MAX_BOOK_QUERY_RAW_CODE_UNITS = 1024;

function normalizeBookSearchText(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').trim().replace(/\s+/gu, ' ').toLowerCase();
}

function normalizeBookQueryWithinRawLimit(value: string): string | undefined {
  if (value.length > MAX_BOOK_QUERY_RAW_CODE_UNITS) return undefined;
  return normalizeBookSearchText(value);
}

function hasAtMostCodePoints(value: string, limit: number): boolean {
  let count = 0;
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);
    if (codeUnit >= 0xd800 && codeUnit <= 0xdbff && index + 1 < value.length) {
      const nextCodeUnit = value.charCodeAt(index + 1);
      if (nextCodeUnit >= 0xdc00 && nextCodeUnit <= 0xdfff) index += 1;
    }
    count += 1;
    if (count > limit) return false;
  }
  return true;
}

export function normalizeBookQuery(value: string): string {
  // Keep oversized text visible to callers that only need a truthy clear-state check.
  return normalizeBookQueryWithinRawLimit(value) ?? value;
}

export function isBookQueryWithinLimit(value: string): boolean {
  const normalized = normalizeBookQueryWithinRawLimit(value);
  return normalized !== undefined && hasAtMostCodePoints(normalized, MAX_BOOK_QUERY_CODE_POINTS);
}

export function findBookLessons(lessons: readonly LessonIndexItem[], query: string): LessonIndexItem[] {
  const normalized = normalizeBookQueryWithinRawLimit(query);
  if (normalized === undefined || !hasAtMostCodePoints(normalized, MAX_BOOK_QUERY_CODE_POINTS)) return [];
  if (!normalized) return lessons.slice(0, BOOK_MAX_LESSONS);
  return lessons
    .filter((lesson) =>
      normalizeBookSearchText(
        `${lesson.title} ${lesson.summary} ${lesson.content} ${(lesson.tags ?? []).join(' ')}`,
      ).includes(normalized),
    )
    .slice(0, BOOK_MAX_LESSONS);
}

export function lessonRoute(locale: 'en' | 'vi', slug: string, lessonId: string): string {
  return `/${locale}/books/${slug}/lessons/${lessonId}`;
}

export function overviewLocaleRoute(locale: 'en' | 'vi', slug: string, query: string): string {
  const base = `/${locale}/books/${slug}`;
  if (!isBookQueryWithinLimit(query)) return base;
  return query ? `${base}?q=${encodeURIComponent(query)}` : base;
}

export function searchFeedbackState(submitted: boolean, resultCount: number): 'none' | 'results' | 'no-results' {
  if (!submitted) return 'none';
  return resultCount > 0 ? 'results' : 'no-results';
}

export function submitBookSearch(input: string, accepted: boolean) {
  const normalized = normalizeBookQueryWithinRawLimit(input);
  if (normalized === undefined) return { input, query: input, hasSubmitted: false };
  if (!normalized) return { input: '', query: '', hasSubmitted: false };
  return {
    input,
    query: input,
    hasSubmitted: accepted && hasAtMostCodePoints(normalized, MAX_BOOK_QUERY_CODE_POINTS),
  };
}

export function clearBookSearch(lessons: readonly LessonIndexItem[]) {
  return { input: '', query: '', hasSubmitted: false, results: [...lessons] };
}
