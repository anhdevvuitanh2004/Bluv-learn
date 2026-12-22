'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { LessonIndexItem } from '../../modules/content/client';
import {
  clearBookSearch,
  findBookLessons,
  isBookQueryWithinLimit,
  lessonRoute,
  normalizeBookQuery,
  searchFeedbackState,
  submitBookSearch,
} from './search';
import { useOverviewSearch } from './overview-search-context';
import styles from './reader.module.css';

type Props = {
  lessons: LessonIndexItem[];
  locale: 'en' | 'vi';
  slug: string;
};

export function BookSearch({ lessons, locale, slug }: Props) {
  const t = useTranslations('reader');
  const { query, hasSubmitted, submit: submitQuery } = useOverviewSearch();
  const [input, setInput] = useState(query);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const matches = hasSubmitted ? findBookLessons(lessons, query) : [];
  const feedbackState = searchFeedbackState(hasSubmitted, matches.length);
  const showNoResults = feedbackState === 'no-results';
  const inputInvalid = !isBookQueryWithinLimit(input);
  const showClear = Boolean(normalizeBookQuery(query) || normalizeBookQuery(input));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submission = submitBookSearch(input, isBookQueryWithinLimit(input));
    setInput(submission.input);
    submitQuery(submission.query, submission.hasSubmitted);
    if (!submission.query) searchInputRef.current?.focus();
  }

  function clear() {
    const reset = clearBookSearch(lessons);
    setInput(reset.input);
    submitQuery(reset.query, reset.hasSubmitted);
    searchInputRef.current?.focus();
  }

  return (
    <section id="available-lessons" className={styles.searchPanel} aria-labelledby="available-lessons-title">
      <h2 id="available-lessons-title">{t('availableLessons')}</h2>
      <section className={styles.searchUtility} aria-labelledby="book-search-title">
        <h3 id="book-search-title" className={styles.visuallyHidden}>
          {t('searchHeading')}
        </h3>
        <form className={styles.searchForm} onSubmit={submit}>
          <label>
            {t('searchLabel')}
            <input
              id="book-search-input"
              ref={searchInputRef}
              name="q"
              type="search"
              value={input}
              aria-invalid={inputInvalid}
              aria-describedby={inputInvalid ? 'book-search-query-help' : undefined}
              onChange={(event) => setInput(event.target.value)}
            />
          </label>
          <button type="submit">{t('searchSubmit')}</button>
          {showClear && (
            <button type="button" onClick={clear}>
              {t('clearSearch')}
            </button>
          )}
        </form>
        {inputInvalid && (
          <p id="book-search-query-help" role="status" className={styles.noResults}>
            {t('searchQueryTooLong')}
          </p>
        )}
        {hasSubmitted ? (
          <div className={styles.searchResults} aria-live="off">
            <p role="status">{t('searchResultCount', { count: matches.length })}</p>
            {showNoResults && <p className={styles.noResults}>{t('noSearchResults')}</p>}
            <LessonList lessons={matches} locale={locale} slug={slug} label={t('searchResultsHeading')} />
          </div>
        ) : (
          <LessonList lessons={lessons} locale={locale} slug={slug} label={t('availableLessons')} />
        )}
      </section>
    </section>
  );
}

type LessonListProps = {
  lessons: LessonIndexItem[];
  locale: 'en' | 'vi';
  slug: string;
  label: string;
};

function LessonList({ lessons, locale, slug, label }: LessonListProps) {
  const t = useTranslations('reader');
  return (
    <ol className={styles.lessonList} aria-label={label}>
      {lessons.map((lesson) => (
        <li key={lesson.id} className={styles.lessonListItem}>
          <h3 className={styles.lessonEntryTitle}>{lesson.title}</h3>
          <p>{lesson.summary}</p>
          <p className={styles.lessonEntryMeta}>
            <span>{t('readingMinutes', { count: lesson.estimatedMinutes })}</span>
            {lesson.contentLocale !== locale && (
              <span>{t('fallbackContentLabel', { label: t('englishFallback') })}</span>
            )}
          </p>
          <Link
            className={styles.lessonStartLink}
            href={lessonRoute(locale, slug, lesson.id)}
            aria-label={t('startLesson', { title: lesson.title })}
          >
            {t('startLesson', { title: lesson.title })}
          </Link>
        </li>
      ))}
    </ol>
  );
}
