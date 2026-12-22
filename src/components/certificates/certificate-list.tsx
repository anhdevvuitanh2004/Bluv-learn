'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import styles from './certificate.module.css';

type OwnerCertificateListItem = {
  certificateId: string;
  bookSlug: string;
  issueLocale: 'en' | 'vi';
  displayNameSnapshot: string;
  publicNameConsent: boolean;
  issuedAt: string;
  status: 'valid' | 'revoked';
};

const refreshResponseSchema = z.object({ certificateId: z.uuid(), verificationCode: z.string().min(1) }).strict();
const consentWithdrawalResponseSchema = z
  .object({
    certificateId: z.uuid(),
    publicNameConsent: z.literal(false),
    status: z.enum(['valid', 'revoked']),
    changed: z.boolean(),
  })
  .strict();

function formatIssuedDate(locale: 'en' | 'vi', value: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value));
}

function retryAfterSeconds(value: string | null): number | null {
  if (!value) return null;
  const text = value.trim();
  if (/^\d+$/.test(text)) {
    const seconds = Number(text);
    return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
  }
  const time = Date.parse(text);
  if (!Number.isFinite(time)) return null;
  const seconds = Math.ceil((time - Date.now()) / 1_000);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
}

function ShareLinkControl({ locale, certificateId }: { locale: 'en' | 'vi'; certificateId: string }) {
  const t = useTranslations('certificate');
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => setHydrated(true), []);

  async function refresh() {
    setBusy(true);
    setMessage('');
    setUrl(null);
    try {
      const response = await fetch(`/${locale}/api/certificates/${encodeURIComponent(certificateId)}/share`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      if (response.status === 429) {
        const seconds = retryAfterSeconds(response.headers.get('retry-after'));
        setMessage(seconds === null ? t('rateLimited') : t('rateLimitedRetry', { seconds }));
        return;
      }
      if (!response.ok) throw new Error('share_link_refresh_failed');
      const parsed = refreshResponseSchema.safeParse(await response.json());
      if (!parsed.success || parsed.data.certificateId !== certificateId) throw new Error('share_response_invalid');
      setUrl(`/${locale}/verify/${parsed.data.verificationCode}`);
      setMessage(t('shareLinkRefreshed'));
    } catch {
      setMessage(t('shareLinkError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.shareControl}>
      <button type="button" onClick={() => void refresh()} disabled={!hydrated || busy}>
        {busy ? t('refreshingShareLink') : t('refreshShareLink')}
      </button>
      <p className={styles.status} role="status" aria-live="polite">
        {message}
      </p>
      {url && (
        <p className={styles.resultLink}>
          <Link href={url}>{t('openVerification')}</Link>
        </p>
      )}
    </div>
  );
}

function ConsentWithdrawalControl({
  locale,
  certificateId,
  withdrawn,
  onWithdrawn,
}: {
  locale: 'en' | 'vi';
  certificateId: string;
  withdrawn: boolean;
  onWithdrawn(): void;
}) {
  const t = useTranslations('certificate');
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => setHydrated(true), []);

  async function withdraw() {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(
        `/${locale}/api/certificates/${encodeURIComponent(certificateId)}/consent/withdraw`,
        {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        },
      );
      if (response.status === 429) {
        const seconds = retryAfterSeconds(response.headers.get('retry-after'));
        setMessage(
          seconds === null
            ? t('publicNameConsentWithdrawalRateLimited')
            : t('publicNameConsentWithdrawalRateLimitedRetry', { seconds }),
        );
        return;
      }
      if (!response.ok) throw new Error('public_name_consent_withdrawal_failed');
      const parsed = consentWithdrawalResponseSchema.safeParse(await response.json());
      if (!parsed.success || parsed.data.certificateId !== certificateId) {
        throw new Error('public_name_consent_withdrawal_response_invalid');
      }
      setConfirming(false);
      setMessage(t('publicNameConsentWithdrawn'));
      onWithdrawn();
      router.refresh();
    } catch {
      setMessage(t('publicNameConsentWithdrawalError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.consentControl}>
      {withdrawn ? (
        <p className={styles.status} role="status" aria-live="polite">
          {message || t('publicNameConsentWithdrawn')}
        </p>
      ) : !confirming ? (
        <button type="button" onClick={() => setConfirming(true)} disabled={!hydrated || busy}>
          {t('withdrawPublicNameConsent')}
        </button>
      ) : (
        <div className={styles.consentConfirmation}>
          <p>{t('withdrawPublicNameExplanation')}</p>
          <div>
            <button type="button" onClick={() => void withdraw()} disabled={!hydrated || busy}>
              {busy ? t('withdrawingPublicNameConsent') : t('confirmWithdrawPublicNameConsent')}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={busy}>
              {t('cancelWithdrawPublicNameConsent')}
            </button>
          </div>
        </div>
      )}
      {!withdrawn && (
        <p className={styles.status} role="status" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );
}

export function CertificateList({
  locale,
  certificates,
}: {
  locale: 'en' | 'vi';
  certificates: readonly OwnerCertificateListItem[];
}) {
  const t = useTranslations('certificate');
  const [withdrawnCertificateIds, setWithdrawnCertificateIds] = useState<ReadonlySet<string>>(() => new Set());
  const rows = certificates.map((certificate) => ({
    certificate,
    consentActive: certificate.publicNameConsent && !withdrawnCertificateIds.has(certificate.certificateId),
    consentWithdrawn: withdrawnCertificateIds.has(certificate.certificateId),
    issuedDate: formatIssuedDate(locale, certificate.issuedAt),
    issueLocale: certificate.issueLocale === 'vi' ? t('vietnamese') : t('english'),
    statusLabel: certificate.status === 'valid' ? t('status.valid') : t('status.revoked'),
    publicNameLabel:
      certificate.publicNameConsent && !withdrawnCertificateIds.has(certificate.certificateId)
        ? t('publicNameEnabled')
        : t('publicNameDisabled'),
    isValid: certificate.status === 'valid',
  }));

  if (rows.length === 0) {
    return (
      <section className={styles.card} aria-labelledby="certificate-list-title" lang={locale}>
        <h2 id="certificate-list-title">{t('listTitle')}</h2>
        <p>{t('emptyList')}</p>
      </section>
    );
  }

  return (
    <section className={styles.list} aria-labelledby="certificate-list-title" lang={locale}>
      <h2 id="certificate-list-title">{t('listTitle')}</h2>
      <ol>
        {rows.map(
          ({
            certificate,
            consentActive,
            consentWithdrawn,
            issuedDate,
            issueLocale,
            statusLabel,
            publicNameLabel,
            isValid,
          }) => (
            <li key={certificate.certificateId} className={styles.card}>
              <h3>
                <Link href={`/${locale}/books/${encodeURIComponent(certificate.bookSlug)}`}>
                  {certificate.bookSlug}
                </Link>
              </h3>
              <dl className={styles.details}>
                <div>
                  <dt>{t('displayName')}</dt>
                  <dd>{certificate.displayNameSnapshot}</dd>
                </div>
                <div>
                  <dt>{t('issueDate')}</dt>
                  <dd>
                    <time dateTime={certificate.issuedAt}>{issuedDate}</time>
                  </dd>
                </div>
                <div>
                  <dt>{t('issueLocale')}</dt>
                  <dd>{issueLocale}</dd>
                </div>
                <div>
                  <dt>{t('statusLabel')}</dt>
                  <dd>{statusLabel}</dd>
                </div>
                <div>
                  <dt>{t('publicNameStatus')}</dt>
                  <dd>{publicNameLabel}</dd>
                </div>
              </dl>
              <p className={styles.resultLink}>
                <Link href={`/${locale}/api/certificates/${encodeURIComponent(certificate.certificateId)}/download`}>
                  {t('downloadCertificate')}
                </Link>
              </p>
              {(certificate.publicNameConsent || consentWithdrawn) && (
                <ConsentWithdrawalControl
                  locale={locale}
                  certificateId={certificate.certificateId}
                  withdrawn={!consentActive}
                  onWithdrawn={() => {
                    setWithdrawnCertificateIds((current) => new Set(current).add(certificate.certificateId));
                  }}
                />
              )}
              {isValid && <ShareLinkControl locale={locale} certificateId={certificate.certificateId} />}
            </li>
          ),
        )}
      </ol>
    </section>
  );
}
