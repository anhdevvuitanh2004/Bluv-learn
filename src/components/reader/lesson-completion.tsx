'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { LessonPair } from '../../modules/learning/client';
import { createBrowserGuestProgressStore } from '../../modules/learning/client';
import { hasLessonCompletion } from './completion-state';
import styles from './reader.module.css';

export function LessonCompletion({
  pair,
  knownPairs,
  locale = 'en',
}: {
  pair: LessonPair;
  knownPairs: LessonPair[];
  locale?: 'en' | 'vi';
}) {
  const t = useTranslations('reader');
  const store = useRef<ReturnType<typeof createBrowserGuestProgressStore> | null>(null);
  const [status, setStatus] = useState<'checking' | 'incomplete' | 'completed' | 'saving' | 'saved' | 'error'>(
    'checking',
  );

  useEffect(() => {
    store.current = createBrowserGuestProgressStore(knownPairs);
    const result = store.current.load();
    setStatus(
      result.status === 'ready'
        ? hasLessonCompletion(result.progress.completedLessons, pair)
          ? 'completed'
          : 'incomplete'
        : 'error',
    );
  }, [knownPairs]);

  function complete() {
    if (!store.current) return;
    setStatus('saving');
    const result = store.current.complete(pair);
    const loaded = store.current.load();
    if (loaded.status === 'ready' && hasLessonCompletion(loaded.progress.completedLessons, pair)) {
      setStatus(result.status === 'saved' ? 'saved' : 'completed');
    } else {
      setStatus('error');
    }
  }

  const completed = status === 'completed' || status === 'saved';
  const message = (() => {
    switch (status) {
      case 'checking':
        return t('completionStatus.checking');
      case 'incomplete':
        return t('completionStatus.incomplete');
      case 'completed':
        return t('completionStatus.completed');
      case 'saving':
        return t('completionStatus.saving');
      case 'saved':
        return t('completionStatus.saved');
      case 'error':
        return t('completionStatus.error');
    }
  })();

  return (
    <section lang={locale} className={styles.completeArea} aria-labelledby="lesson-completion-title">
      <h2 id="lesson-completion-title" lang={locale}>
        {t('completionHeading')}
      </h2>
      <button
        lang={locale}
        type="button"
        onClick={complete}
        disabled={status === 'checking' || status === 'saving' || completed}
      >
        {completed ? t('lessonCompletedAction') : t('markComplete')}
      </button>
      <p lang={locale} role="status" aria-live="polite" className={styles.progressStatus}>
        {message}
      </p>
    </section>
  );
}
