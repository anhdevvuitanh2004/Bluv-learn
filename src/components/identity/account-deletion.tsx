'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import styles from './profile.module.css';

type DeletionStatus = 'idle' | 'working' | 'scheduled' | 'rate-limited' | 'error';
type CancellationStatus = 'checking' | 'ready' | 'working' | 'cancelled' | 'unavailable' | 'rate-limited' | 'error';
const proofPattern = /^[A-Za-z0-9_-]{43}$/;

export function AccountDeletionControls() {
  const t = useTranslations('identityProfile');
  const [hydrated, setHydrated] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [status, setStatus] = useState<DeletionStatus>('idle');
  const busy = status === 'working';

  useEffect(() => setHydrated(true), []);

  async function requestDeletion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed) return;
    setStatus('working');
    try {
      const response = await fetch('/api/account/deletion', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmation: true }),
      });
      if (response.status === 429) {
        setStatus('rate-limited');
      } else if (!response.ok) {
        setStatus('error');
      } else {
        setStatus('scheduled');
        setConfirming(false);
      }
    } catch {
      setStatus('error');
    }
  }

  const message =
    status === 'scheduled'
      ? t('deletionScheduled')
      : status === 'rate-limited'
        ? t('deletionRateLimited')
        : status === 'error'
          ? t('deletionError')
          : status === 'working'
            ? t('deletionRequesting')
            : '';
  const showRequestButton = status !== 'scheduled' && !confirming;
  const showConfirmationForm = confirming && status !== 'scheduled';

  return (
    <section className={styles.deletion} aria-labelledby="account-deletion-title">
      <h2 id="account-deletion-title">{t('deletionTitle')}</h2>
      <p>{t('deletionDescription')}</p>
      {showRequestButton && (
        <button type="button" onClick={() => setConfirming(true)} disabled={!hydrated || busy}>
          {t('requestDeletion')}
        </button>
      )}
      {showConfirmationForm && (
        <form onSubmit={requestDeletion} className={styles.deletionForm}>
          <label className={styles.deletionCheckbox}>
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              disabled={!hydrated || busy}
            />
            <span>{t('deletionConfirm')}</span>
          </label>
          <button type="submit" disabled={!hydrated || !confirmed || busy}>
            {busy ? t('deletionRequesting') : t('confirmDeletion')}
          </button>
        </form>
      )}
      <p className={styles.status} role="status" aria-live="polite">
        {message}
      </p>
    </section>
  );
}

export function AccountDeletionCancellation() {
  const t = useTranslations('identityDeletion');
  const [proof, setProof] = useState<string | null>(null);
  const [status, setStatus] = useState<CancellationStatus>('checking');
  const hashHandled = useRef(false);

  useLayoutEffect(() => {
    if (hashHandled.current) return;
    hashHandled.current = true;
    const values = new URLSearchParams(window.location.hash.slice(1)).getAll('proof');
    const candidate = values.length === 1 ? values[0] : null;
    const cleanPath = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(window.history.state, '', cleanPath);
    if (candidate && proofPattern.test(candidate)) {
      setProof(candidate);
      setStatus('ready');
    } else {
      setProof(null);
      setStatus('unavailable');
    }
  }, []);

  async function cancelDeletion() {
    if (!proof || !['ready', 'rate-limited', 'error'].includes(status)) return;
    setStatus('working');
    try {
      const response = await fetch('/api/account/deletion/cancel', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ proof }),
      });
      if (response.status === 429) {
        setStatus('rate-limited');
      } else if (response.status === 400 || response.status === 409) {
        setProof(null);
        setStatus('unavailable');
      } else if (!response.ok) {
        setStatus('error');
      } else {
        setProof(null);
        setStatus('cancelled');
      }
    } catch {
      setStatus('error');
    }
  }

  const message =
    status === 'checking'
      ? t('checking')
      : status === 'working'
        ? t('working')
        : status === 'cancelled'
          ? t('cancelled')
          : status === 'unavailable'
            ? t('unavailable')
            : status === 'rate-limited'
              ? t('rateLimited')
              : status === 'error'
                ? t('error')
                : '';
  const cancellationBusy = status === 'working';
  const canCancel = Boolean(proof) && ['ready', 'rate-limited', 'error'].includes(status);
  const cancelButtonCopy = cancellationBusy ? t('working') : t('cancelButton');

  return (
    <main className="account-page" tabIndex={-1}>
      <section className="account-card" aria-labelledby="deletion-cancel-title">
        <h1 id="deletion-cancel-title">{t('title')}</h1>
        <p className="account-description">{t('description')}</p>
        <button type="button" onClick={cancelDeletion} disabled={!canCancel}>
          {cancelButtonCopy}
        </button>
        <p id="deletion-cancel-status" role="status" aria-live="polite">
          {message}
        </p>
      </section>
    </main>
  );
}
