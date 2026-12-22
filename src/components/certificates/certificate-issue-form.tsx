'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import styles from './certificate.module.css';

const issueResponseSchema = z.discriminatedUnion('eligible', [
  z
    .object({
      eligible: z.literal(false),
      reason: z.enum(['no_lessons', 'lessons_incomplete', 'final_test_not_passed']),
      requiredLessonCount: z.number().int().nonnegative(),
      completedLessonCount: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      eligible: z.literal(true),
      alreadyIssued: z.boolean(),
      certificate: z
        .object({
          certificateId: z.uuid(),
          bookId: z.string().min(1),
          issueLocale: z.enum(['en', 'vi']),
          displayNameSnapshot: z.string().min(1),
          publicNameConsent: z.boolean(),
          issuedAt: z.string(),
          status: z.enum(['valid', 'revoked']),
        })
        .strict(),
      verificationCode: z.string().min(1).nullable(),
    })
    .strict(),
]);

type IssueStatus = 'idle' | 'submitting' | 'eligible' | 'ineligible' | 'rateLimited' | 'error';

function retryAfterSeconds(value: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
  }
  const time = Date.parse(trimmed);
  if (!Number.isFinite(time)) return null;
  const seconds = Math.ceil((time - Date.now()) / 1_000);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
}

export function CertificateIssueForm({
  locale,
  bookId,
  initialName,
  preferredLocale,
}: {
  locale: 'en' | 'vi';
  bookId: string;
  initialName: string;
  preferredLocale: 'en' | 'vi';
}) {
  const t = useTranslations('certificate');
  const [name, setName] = useState(initialName);
  const [issueLocale, setIssueLocale] = useState<'en' | 'vi'>(preferredLocale);
  const [publicNameConsent, setPublicNameConsent] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [status, setStatus] = useState<IssueStatus>('idle');
  const [message, setMessage] = useState('');
  const [retrySeconds, setRetrySeconds] = useState<number | null>(null);
  const [verificationCode, setVerificationCode] = useState<string | null>(null);
  const [alreadyIssued, setAlreadyIssued] = useState(false);

  useEffect(() => setHydrated(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('submitting');
    setMessage('');
    setRetrySeconds(null);
    setVerificationCode(null);
    setAlreadyIssued(false);
    try {
      const response = await fetch(`/${locale}/api/certificates/${encodeURIComponent(bookId)}`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ issueLocale, displayName: name, publicNameConsent }),
      });
      if (response.status === 429) {
        setRetrySeconds(retryAfterSeconds(response.headers.get('retry-after')));
        setStatus('rateLimited');
        setMessage('');
        return;
      }
      if (!response.ok) throw new Error('certificate_issue_failed');
      const parsed = issueResponseSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error('certificate_response_invalid');
      if (!parsed.data.eligible) {
        setStatus('ineligible');
        setMessage(
          parsed.data.reason === 'no_lessons'
            ? t('eligibility.noLessons')
            : parsed.data.reason === 'lessons_incomplete'
              ? t('eligibility.lessonsIncomplete', {
                  completed: parsed.data.completedLessonCount,
                  required: parsed.data.requiredLessonCount,
                })
              : t('eligibility.finalTestNotPassed'),
        );
        return;
      }

      setStatus('eligible');
      setAlreadyIssued(parsed.data.alreadyIssued);
      setVerificationCode(parsed.data.verificationCode);
      setMessage(parsed.data.alreadyIssued ? t('alreadyIssued') : t('issued'));
    } catch {
      setStatus('error');
      setMessage(t('issueError'));
    }
  }

  const buttonLabel = status === 'submitting' ? t('issuing') : t('issueAction');
  const statusMessage =
    status === 'rateLimited'
      ? retrySeconds === null
        ? t('rateLimited')
        : t('rateLimitedRetry', { seconds: retrySeconds })
      : message;
  const showVerificationLink = status === 'eligible' && !alreadyIssued && verificationCode !== null;
  const showCertificateListLink = status === 'eligible';

  return (
    <section className={styles.card} aria-labelledby="certificate-issue-title" lang={locale}>
      <p className={styles.eyebrow}>{t('eyebrow')}</p>
      <h2 id="certificate-issue-title">{t('issueTitle')}</h2>
      <p className={styles.description}>{t('issueDescription')}</p>
      <form className={styles.form} onSubmit={submit}>
        <label htmlFor="certificate-display-name">{t('displayName')}</label>
        <input
          id="certificate-display-name"
          name="displayName"
          value={name}
          maxLength={120}
          autoComplete="name"
          required
          onChange={(event) => setName(event.target.value)}
          disabled={!hydrated || status === 'submitting'}
        />
        <label htmlFor="certificate-issue-locale">{t('issueLocale')}</label>
        <select
          id="certificate-issue-locale"
          name="issueLocale"
          value={issueLocale}
          onChange={(event) => setIssueLocale(event.target.value === 'vi' ? 'vi' : 'en')}
          disabled={!hydrated || status === 'submitting'}
        >
          <option value="en">{t('english')}</option>
          <option value="vi">{t('vietnamese')}</option>
        </select>
        <label className={styles.consent} htmlFor="certificate-public-name-consent">
          <input
            id="certificate-public-name-consent"
            name="publicNameConsent"
            type="checkbox"
            checked={publicNameConsent}
            onChange={(event) => setPublicNameConsent(event.target.checked)}
            disabled={!hydrated || status === 'submitting'}
          />
          <span>{t('publicNameConsent')}</span>
        </label>
        <button type="submit" disabled={!hydrated || status === 'submitting' || name.trim().length === 0}>
          {buttonLabel}
        </button>
      </form>
      <p className={styles.status} role="status" aria-live="polite">
        {statusMessage}
      </p>
      {showVerificationLink && verificationCode && (
        <p className={styles.resultLink}>
          <Link href={`/${locale}/verify/${verificationCode}`}>{t('openVerification')}</Link>
        </p>
      )}
      {showCertificateListLink && (
        <p className={styles.resultLink}>
          <Link href={`/${locale}/account/certificates`}>{t('viewCertificates')}</Link>
        </p>
      )}
    </section>
  );
}
