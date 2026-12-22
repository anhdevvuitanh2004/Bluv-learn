'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { createBrowserGuestProgressStore } from '../../modules/learning/client';
import styles from './profile.module.css';

type TransferStatus =
  | { kind: 'idle' }
  | { kind: 'working'; operation: 'import' | 'export' }
  | { kind: 'message'; key: 'empty' | 'localUnavailable' | 'importError' | 'exportError' | 'exported' }
  | { kind: 'summary'; accepted: number; alreadyComplete: number; rejected: number }
  | { kind: 'rateLimited'; seconds: number }
  | { kind: 'conflict' };

export function AccountProgressTransfer({ knownPairs }: { knownPairs: Array<{ bookId: string; lessonId: string }> }) {
  const t = useTranslations('identityProfile');
  const [status, setStatus] = useState<TransferStatus>({ kind: 'idle' });
  const [hydrated, setHydrated] = useState(false);
  const busy = status.kind === 'working';
  useEffect(() => setHydrated(true), []);
  const importButtonLabel =
    status.kind === 'working' && status.operation === 'import' ? t('importWorking') : t('importFromDevice');
  const exportButtonLabel =
    status.kind === 'working' && status.operation === 'export' ? t('exportWorking') : t('downloadAccountExport');

  async function importFromDevice() {
    setStatus({ kind: 'working', operation: 'import' });
    try {
      const local = createBrowserGuestProgressStore(knownPairs).load();
      if (local.status !== 'ready') {
        setStatus({ kind: 'message', key: 'localUnavailable' });
        return;
      }
      if (local.progress.completedLessons.length === 0) {
        setStatus({ kind: 'message', key: 'empty' });
        return;
      }

      const response = await fetch('/api/progress/import', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': crypto.randomUUID(),
        },
        body: JSON.stringify(local.progress),
      });
      if (response.status === 429) {
        const seconds = Number(response.headers.get('retry-after'));
        setStatus({ kind: 'rateLimited', seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 1 });
        return;
      }
      if (response.status === 409) {
        setStatus({ kind: 'conflict' });
        return;
      }
      if (!response.ok) {
        setStatus({ kind: 'message', key: 'importError' });
        return;
      }
      const summary: unknown = await response.json();
      if (
        typeof summary !== 'object' ||
        summary === null ||
        !Number.isInteger(Reflect.get(summary, 'acceptedCount')) ||
        !Number.isInteger(Reflect.get(summary, 'alreadyCompleteCount')) ||
        !Number.isInteger(Reflect.get(summary, 'rejectedCount'))
      ) {
        setStatus({ kind: 'message', key: 'importError' });
        return;
      }
      setStatus({
        kind: 'summary',
        accepted: Reflect.get(summary, 'acceptedCount') as number,
        alreadyComplete: Reflect.get(summary, 'alreadyCompleteCount') as number,
        rejected: Reflect.get(summary, 'rejectedCount') as number,
      });
    } catch {
      setStatus({ kind: 'message', key: 'importError' });
    }
  }

  async function downloadExport() {
    setStatus({ kind: 'working', operation: 'export' });
    try {
      const response = await fetch('/api/account/export', { cache: 'no-store' });
      if (response.status === 429) {
        const seconds = Number(response.headers.get('retry-after'));
        setStatus({ kind: 'rateLimited', seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 1 });
        return;
      }
      if (!response.ok) {
        setStatus({ kind: 'message', key: 'exportError' });
        return;
      }
      const downloadUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = 'bluv-account-export.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1_000);
      setStatus({ kind: 'message', key: 'exported' });
    } catch {
      setStatus({ kind: 'message', key: 'exportError' });
    }
  }

  const message =
    status.kind === 'message'
      ? status.key === 'empty'
        ? t('empty')
        : status.key === 'localUnavailable'
          ? t('localUnavailable')
          : status.key === 'importError'
            ? t('importError')
            : status.key === 'exported'
              ? t('exported')
              : t('exportError')
      : status.kind === 'summary'
        ? t('importSummary', {
            accepted: status.accepted,
            alreadyComplete: status.alreadyComplete,
            rejected: status.rejected,
          })
        : status.kind === 'rateLimited'
          ? t('transferRateLimited', { seconds: status.seconds })
          : status.kind === 'conflict'
            ? t('importConflict')
            : status.kind === 'working'
              ? t(status.operation === 'import' ? 'importWorking' : 'exportWorking')
              : '';

  return (
    <section className={styles.transfer} aria-labelledby="progress-transfer-title">
      <h2 id="progress-transfer-title">{t('transferTitle')}</h2>
      <p>{t('transferDescription')}</p>
      <div className={styles.transferActions}>
        <button type="button" onClick={importFromDevice} disabled={!hydrated || busy}>
          {importButtonLabel}
        </button>
        <button type="button" onClick={downloadExport} disabled={!hydrated || busy}>
          {exportButtonLabel}
        </button>
      </div>
      <p className={styles.status} role="status" aria-live="polite">
        {message}
      </p>
    </section>
  );
}
