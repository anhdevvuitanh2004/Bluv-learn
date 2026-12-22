import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { isLocale } from '@/i18n';
import { verifyPublicCertificate } from '@/modules/certificates';
import { consumeTrustedAddressRateLimit } from '@/modules/identity';
import styles from '@/components/certificates/certificate.module.css';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ locale: string; code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale });
  return {
    title: t('certificate.verification.pageTitle'),
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
  };
}

export default async function CertificateVerificationPage({ params }: Props) {
  const { locale, code } = await params;
  if (!isLocale(locale)) notFound();

  let limit: Awaited<ReturnType<typeof consumeTrustedAddressRateLimit>>;
  try {
    limit = await consumeTrustedAddressRateLimit('GET /api/certificates/verify/[code]', await headers());
  } catch {
    notFound();
  }
  if (!limit.allowed) notFound();

  const t = await getTranslations({ locale });
  const certificate = await verifyPublicCertificate(code);
  if (!certificate) notFound();
  const issuedDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(certificate.issuedAt),
  );
  const alternateLocale = locale === 'en' ? 'vi' : 'en';
  const isValid = certificate.status === 'valid';
  const statusMessage = isValid ? t('certificate.verification.valid') : t('certificate.verification.revoked');
  const issueLocaleLabel = certificate.issueLocale === 'vi' ? t('certificate.vietnamese') : t('certificate.english');

  return (
    <main className="site-shell">
      <header className="site-header">
        <Link href={`/${locale}`}>{t('navigation.home')}</Link>
        <nav className="site-actions" aria-label={t('navigation.siteActions')}>
          <Link href={`/${alternateLocale}/verify/${code}`} lang={alternateLocale}>
            {t(locale === 'en' ? 'navigation.switchToVietnamese' : 'navigation.switchToEnglish')}
          </Link>
        </nav>
      </header>
      <section className={`${styles.card} ${styles.verification}`} lang={locale} aria-labelledby="verification-title">
        <p className={styles.eyebrow}>{t('certificate.verification.eyebrow')}</p>
        <h1 id="verification-title">{t('certificate.verification.title')}</h1>
        <p className={isValid ? styles.valid : styles.revoked} role="status">
          {statusMessage}
        </p>
        {certificate.displayName !== undefined && (
          <p className={styles.displayName}>
            <span>{t('certificate.verification.nameLabel')}</span>
            <strong>{certificate.displayName}</strong>
          </p>
        )}
        <dl className={styles.details}>
          <div>
            <dt>{t('certificate.verification.book')}</dt>
            <dd>{certificate.bookSlug}</dd>
          </div>
          <div>
            <dt>{t('certificate.verification.issueDate')}</dt>
            <dd>
              <time dateTime={certificate.issuedAt}>{issuedDate}</time>
            </dd>
          </div>
          <div>
            <dt>{t('certificate.verification.issueLocale')}</dt>
            <dd>{issueLocaleLabel}</dd>
          </div>
        </dl>
        <p className={styles.disclaimer}>{t('certificate.verification.disclaimer')}</p>
      </section>
    </main>
  );
}
