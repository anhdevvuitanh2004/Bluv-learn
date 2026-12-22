import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { CertificateList } from '@/components/certificates/certificate-list';
import styles from '@/components/certificates/certificate.module.css';
import { getValidatedRequestSession } from '@/modules/identity';
import { listOwnerCertificates } from '@/modules/certificates';
import { isLocale } from '@/i18n';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale });
  return { title: t('certificate.accountTitle'), robots: { index: false, follow: false } };
}

export default async function AccountCertificatesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) redirect('/en/account/sign-in');
  const session = await getValidatedRequestSession(await headers());
  if (!session) redirect(`/${locale}/account/sign-in`);

  const [certificates, t] = await Promise.all([listOwnerCertificates(session.userId), getTranslations({ locale })]);
  const alternateLocale = locale === 'en' ? 'vi' : 'en';

  return (
    <main className={styles.page} tabIndex={-1}>
      <header className="site-header">
        <Link href={`/${locale}`}>{t('navigation.home')}</Link>
        <nav className="site-actions" aria-label={t('navigation.siteActions')}>
          <Link href={`/${alternateLocale}/account/certificates`} lang={alternateLocale}>
            {t(locale === 'en' ? 'navigation.switchToVietnamese' : 'navigation.switchToEnglish')}
          </Link>
          <Link href={`/${locale}/account/profile`}>{t('navigation.accountProfile')}</Link>
        </nav>
      </header>
      <h1 id="account-certificates-title">{t('certificate.accountTitle')}</h1>
      <p>{t('certificate.accountDescription')}</p>
      <CertificateList locale={locale} certificates={certificates} />
    </main>
  );
}
