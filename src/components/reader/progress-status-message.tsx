'use client';

import { useTranslations } from 'next-intl';

export type ProgressDisplayStatus =
  | 'loading'
  | 'ready'
  | 'corrupt'
  | 'unavailable'
  | 'saved'
  | 'already-complete'
  | 'imported'
  | 'imported-total-unknown'
  | 'recovery-failed'
  | 'invalid'
  | 'exported';

export function ProgressStatusMessage({
  status,
  count,
  added = 0,
}: {
  status: ProgressDisplayStatus;
  count: number;
  added?: number;
}) {
  const t = useTranslations('reader');
  const message = (() => {
    switch (status) {
      case 'loading':
        return t('progressStatus.loading', { count });
      case 'ready':
        return t('progressStatus.ready', { count });
      case 'corrupt':
        return t('progressStatus.corrupt');
      case 'unavailable':
        return t('progressStatus.unavailable');
      case 'saved':
        return t('progressStatus.saved', { count });
      case 'already-complete':
        return t('progressStatus.already-complete', { count });
      case 'imported':
        return t('progressStatus.imported', { added, count });
      case 'imported-total-unknown':
        return t('progressStatus.imported-total-unknown', { added });
      case 'recovery-failed':
        return t('progressStatus.recovery-failed');
      case 'invalid':
        return t('progressStatus.invalid');
      case 'exported':
        return t('progressStatus.exported', { count });
    }
  })();
  return <>{message}</>;
}
