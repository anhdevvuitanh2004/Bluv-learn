'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { LessonPair } from '../../modules/learning/client';
import { LessonCompletion } from './lesson-completion';
import styles from './reader.module.css';

type Status = 'checking' | 'incomplete' | 'completed' | 'saving' | 'saved' | 'rate-limited' | 'error';

function parseRetryAfterSeconds(value: string | null): number | null {
  if (!value) return null;
  const header = value.trim();
  if (/^\d+$/.test(header)) {
    const seconds = Number(header);
    return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
  }

  const retryAt = Date.parse(header);
  if (!Number.isFinite(retryAt)) return null;
  const seconds = Math.ceil((retryAt - Date.now()) / 1_000);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
}

export function ServerLessonCompletion({
  pair,
  knownPairs,
  locale,
}: {
  pair: LessonPair;
  knownPairs: LessonPair[];
  locale: 'en' | 'vi';
}) {
  const t = useTranslations('reader');
  const [status, setStatus] = useState<Status>('checking');
  const [mode, setMode] = useState<'checking' | 'guest' | 'account'>('checking');
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);

  useEffect(() => {
    const query = new URLSearchParams({ bookId: pair.bookId, lessonId: pair.lessonId });
    let active = true;
    fetch(`/api/progress?${query.toString()}`, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) {
          if (active) setMode('guest');
          return;
        }
        if (response.status === 429) {
          if (active) {
            setMode('account');
            setRetryAfterSeconds(parseRetryAfterSeconds(response.headers.get('retry-after')));
            setStatus('rate-limited');
          }
          return;
        }
        if (!response.ok) throw new Error('progress_read_failed');
        const result = (await response.json()) as { status: 'complete' | 'incomplete' };
        if (active) {
          setMode('account');
          setRetryAfterSeconds(null);
          setStatus(result.status === 'complete' ? 'completed' : 'incomplete');
        }
      })
      .catch(() => {
        if (active) {
          setMode('account');
          setStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, [pair.bookId, pair.lessonId]);

  if (mode === 'guest') return <LessonCompletion pair={pair} knownPairs={knownPairs} locale={locale} />;
  if (mode === 'checking') {
    return (
      <section lang={locale} className={styles.completeArea} aria-labelledby="lesson-completion-title">
        <h2 id="lesson-completion-title">{t('completionHeading')}</h2>
        <p role="status" aria-live="polite" className={styles.progressStatus}>
          {t('completionStatus.checking')}
        </p>
      </section>
    );
  }

  async function complete() {
    setStatus('saving');
    setRetryAfterSeconds(null);
    try {
      const response = await fetch(`/api/progress/${encodeURIComponent(pair.lessonId)}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(pair),
      });
      if (response.status === 429) {
        setRetryAfterSeconds(parseRetryAfterSeconds(response.headers.get('retry-after')));
        setStatus('rate-limited');
        return;
      }
      if (!response.ok) throw new Error('progress_write_failed');
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  }

  const completed = status === 'completed' || status === 'saved';
  const message = (() => {
    switch (status) {
      case 'checking':
        return t('serverCompletionStatus.checking');
      case 'incomplete':
        return t('serverCompletionStatus.incomplete');
      case 'completed':
        return t('serverCompletionStatus.completed');
      case 'saving':
        return t('serverCompletionStatus.saving');
      case 'saved':
        return t('serverCompletionStatus.saved');
      case 'rate-limited':
        return retryAfterSeconds === null
          ? t('serverCompletionStatus.rateLimited')
          : t('serverCompletionStatus.rateLimitedRetry', { seconds: retryAfterSeconds });
      case 'error':
        return t('serverCompletionStatus.error');
    }
  })();

  return (
    <section lang={locale} className={styles.completeArea} aria-labelledby="server-lesson-completion-title">
      <h2 id="server-lesson-completion-title">{t('serverCompletionHeading')}</h2>
      <button type="button" onClick={complete} disabled={status === 'checking' || status === 'saving' || completed}>
        {completed ? t('serverLessonCompletedAction') : t('markComplete')}
      </button>
      <p role="status" aria-live="polite" className={styles.progressStatus}>
        {message}
      </p>
    </section>
  );
}
