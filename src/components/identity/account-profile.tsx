'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PublicIdentityProfile } from '../../modules/identity';
import type { Locale } from '../../i18n';
import styles from './profile.module.css';

export function AccountProfile({ locale, profile }: { locale: Locale; profile: PublicIdentityProfile }) {
  const t = useTranslations('identityProfile');
  const [preferredLocale, setPreferredLocale] = useState<'en' | 'vi'>(profile.preferredLocale);
  const [hydrated, setHydrated] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error' | 'rate-limited'>('idle');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => setHydrated(true), []);

  async function saveLocale(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('saving');
    try {
      const response = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ preferredLocale }),
      });
      if (response.status === 429) {
        setStatus('rate-limited');
        return;
      }
      if (!response.ok) {
        setStatus('error');
        return;
      }
      const saved = (await response.json()) as PublicIdentityProfile;
      setPreferredLocale(saved.preferredLocale);
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch('/api/auth/sign-out', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        setSigningOut(false);
        setStatus('error');
        return;
      }
      window.location.assign(`/${locale}/account/sign-in`);
    } catch {
      setSigningOut(false);
      setStatus('error');
    }
  }

  const message =
    status === 'saved'
      ? t('saved')
      : status === 'rate-limited'
        ? t('rateLimited')
        : status === 'error'
          ? t('error')
          : '';
  const saveButtonLabel = status === 'saving' ? t('saving') : t('save');

  return (
    <section className={styles.card} aria-labelledby="profile-title">
      <h1 id="profile-title">{t('title')}</h1>
      <dl className={styles.details}>
        <div>
          <dt>{t('displayName')}</dt>
          <dd>{profile.name}</dd>
        </div>
        <div>
          <dt>{t('email')}</dt>
          <dd>{profile.email}</dd>
        </div>
      </dl>
      <form onSubmit={saveLocale} className={styles.form}>
        <label htmlFor="preferred-locale">{t('preferredLocale')}</label>
        <select
          id="preferred-locale"
          name="preferredLocale"
          value={preferredLocale}
          onChange={(event) => setPreferredLocale(event.target.value === 'vi' ? 'vi' : 'en')}
          disabled={!hydrated || status === 'saving'}
        >
          <option value="en">{t('english')}</option>
          <option value="vi">{t('vietnamese')}</option>
        </select>
        <button type="submit" disabled={!hydrated || status === 'saving'}>
          {saveButtonLabel}
        </button>
        <p className={styles.status} role="status" aria-live="polite">
          {message}
        </p>
      </form>
      <button className={styles.signOut} type="button" onClick={signOut} disabled={!hydrated || signingOut}>
        {signingOut ? t('signingOut') : t('signOut')}
      </button>
    </section>
  );
}
