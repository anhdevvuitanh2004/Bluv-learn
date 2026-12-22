'use client';

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useTranslations } from 'next-intl';
import type { LessonPair, ProgressImport, ProgressRead } from '../../modules/learning/client';
import { createBrowserGuestProgressStore } from '../../modules/learning/client';
import { ProgressStatusMessage, type ProgressDisplayStatus } from './progress-status-message';
import styles from './reader.module.css';

type Props = { knownPairs: LessonPair[] };
export type ExportAvailability = 'unknown' | 'available' | 'empty' | 'unavailable';
export type RecoveryAvailability = 'unknown' | 'available' | 'empty' | 'unavailable';

export function getExportAvailability(read: ProgressRead): Exclude<ExportAvailability, 'unknown'> {
  if (read.status !== 'ready') return 'unavailable';
  return read.progress.completedLessons.length > 0 ? 'available' : 'empty';
}

export function getImportDisplayStatus(result: ProgressImport, read: ProgressRead): ProgressDisplayStatus {
  if (result.status !== 'saved' && result.status !== 'already-complete') return result.status;
  return read.status === 'ready' ? 'imported' : 'imported-total-unknown';
}

type TransferControlsProps = {
  exportAvailability: ExportAvailability;
  importGuidance?: string;
  isInvalidImport?: boolean;
  recoveryAvailability?: RecoveryAvailability;
  onExport: () => void;
  onImport: (event: ChangeEvent<HTMLInputElement>) => void;
  onDownloadRecovery?: () => void;
};

export function GuestProgressTransferControls({
  exportAvailability,
  importGuidance,
  isInvalidImport = false,
  recoveryAvailability = 'empty',
  onExport,
  onImport,
  onDownloadRecovery,
}: TransferControlsProps) {
  const t = useTranslations('reader');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const showExport = exportAvailability === 'available';
  const showExportUnavailable = exportAvailability === 'empty';
  const showRecoveryDownload = recoveryAvailability === 'available' && Boolean(onDownloadRecovery);
  const describedBy = importGuidance ? 'progress-file-guidance progress-import-status' : undefined;

  return (
    <>
      <div className={styles.controlRow}>
        {showExport && (
          <button type="button" onClick={onExport}>
            {t('exportProgress')}
          </button>
        )}
        <div className={styles.fileControl}>
          <span id="progress-file-label">{t('importProgress')}</span>
          {importGuidance && <p id="progress-file-guidance">{importGuidance}</p>}
          <button
            type="button"
            aria-controls="progress-file-input"
            aria-describedby={describedBy}
            onClick={() => fileInputRef.current?.click()}
          >
            {t('chooseProgressFile')}
          </button>
          <input
            ref={fileInputRef}
            className={styles.visuallyHiddenFileInput}
            id="progress-file-input"
            type="file"
            accept=".json,application/json"
            aria-labelledby="progress-file-label"
            aria-describedby={describedBy}
            aria-invalid={isInvalidImport ? 'true' : undefined}
            tabIndex={-1}
            onChange={onImport}
          />
        </div>
      </div>
      {showExportUnavailable && <p>{t('exportUnavailable')}</p>}
      {showRecoveryDownload && onDownloadRecovery && (
        <button type="button" onClick={onDownloadRecovery}>
          {t('downloadRecoveryCopy')}
        </button>
      )}
    </>
  );
}

export function GuestProgressPanel({ knownPairs }: Props) {
  const t = useTranslations('reader');
  const store = useRef<ReturnType<typeof createBrowserGuestProgressStore> | null>(null);
  const [status, setStatus] = useState<ProgressDisplayStatus>('loading');
  const [completedCount, setCompletedCount] = useState(0);
  const [exportAvailability, setExportAvailability] = useState<ExportAvailability>('unknown');
  const [recoveryAvailability, setRecoveryAvailability] = useState<RecoveryAvailability>('unknown');
  const [addedCount, setAddedCount] = useState(0);

  const updateStoredProgress = useCallback((read: ProgressRead) => {
    setCompletedCount(read.progress.completedLessons.length);
    setExportAvailability(getExportAvailability(read));
    const recovery = store.current?.getRecoveryCopy();
    setRecoveryAvailability(
      recovery?.status === 'available' ? 'available' : recovery?.status === 'unavailable' ? 'unavailable' : 'empty',
    );
  }, []);

  useEffect(() => {
    store.current = createBrowserGuestProgressStore(knownPairs);
    const result = store.current.load();
    setStatus(result.status);
    updateStoredProgress(result);
  }, [knownPairs, updateStoredProgress]);

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !store.current) return;
    if (file.size > 16 * 1024) {
      setStatus('invalid');
      event.target.value = '';
      return;
    }
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const result = store.current.import(data);
      setAddedCount(result.added);
      const loaded = store.current.load();
      updateStoredProgress(loaded);
      setStatus(getImportDisplayStatus(result, loaded));
    } catch {
      setStatus('invalid');
    }
    event.target.value = '';
  }

  function downloadRecoveryCopy() {
    const recovery = store.current?.getRecoveryCopy();
    if (!recovery || recovery.status !== 'available') {
      setRecoveryAvailability(recovery?.status === 'unavailable' ? 'unavailable' : 'empty');
      return;
    }
    try {
      const file = new Blob([recovery.value], { type: 'application/json' });
      const href = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = href;
      link.download = 'learning-progress-recovery.json';
      link.click();
      URL.revokeObjectURL(href);
    } catch {
      setStatus('unavailable');
    }
  }

  function exportFile() {
    if (!store.current) return;
    const loaded = store.current.load();
    if (loaded.status !== 'ready') {
      setStatus(loaded.status);
      updateStoredProgress(loaded);
      return;
    }
    if (loaded.progress.completedLessons.length === 0) {
      setStatus('ready');
      updateStoredProgress(loaded);
      return;
    }
    try {
      const file = new Blob([store.current.export()], { type: 'application/json' });
      const href = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = href;
      link.download = 'learning-progress.json';
      link.click();
      URL.revokeObjectURL(href);
      setStatus('exported');
      updateStoredProgress(loaded);
    } catch {
      setStatus('unavailable');
    }
  }

  return (
    <section className={styles.progressPanel} aria-labelledby="device-progress-title">
      <h2 id="device-progress-title">{t('deviceProgressHeading')}</h2>
      <p>{t('deviceProgressDescription')}</p>
      <p id="progress-import-status" role="status" aria-live="polite" className={styles.progressStatus}>
        <ProgressStatusMessage status={status} count={completedCount} added={addedCount} />
      </p>
      <GuestProgressTransferControls
        exportAvailability={exportAvailability}
        importGuidance={t('importProgressGuidance')}
        isInvalidImport={status === 'invalid'}
        recoveryAvailability={recoveryAvailability}
        onExport={exportFile}
        onImport={importFile}
        onDownloadRecovery={downloadRecoveryCopy}
      />
    </section>
  );
}
