import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getIdentityProfile, getValidatedRequestSession } from '@/modules/identity';
import { isLocale } from '@/i18n';
import { AccountProfile } from '@/components/identity/account-profile';
import { AccountDeletionControls } from '@/components/identity/account-deletion';
import { AccountProgressTransfer } from '@/components/identity/account-progress-transfer';
import { listPublishedLessonPairs } from '@/modules/content';

export const dynamic = 'force-dynamic';

export default async function AccountProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) redirect('/en/account/sign-in');
  const session = await getValidatedRequestSession(await headers());
  if (!session) redirect(`/${locale}/account/sign-in`);
  const profile = await getIdentityProfile(session);
  if (!profile) redirect(`/${locale}/account/sign-in`);
  const [t, knownPairs] = await Promise.all([getTranslations({ locale }), listPublishedLessonPairs()]);

  return (
    <main className="account-page" tabIndex={-1}>
      <header className="site-header">
        <Link href={`/${locale}`}>{t('navigation.home')}</Link>
        <nav className="site-actions" aria-label={t('navigation.siteActions')}>
          <Link href={`/${locale}/account/certificates`}>{t('certificate.viewCertificates')}</Link>
          <Link href={`/${locale === 'en' ? 'vi' : 'en'}/account/profile`} lang={locale === 'en' ? 'vi' : 'en'}>
            {t(locale === 'en' ? 'navigation.switchToVietnamese' : 'navigation.switchToEnglish')}
          </Link>
        </nav>
      </header>
      <AccountProfile locale={locale} profile={profile} />
      <AccountProgressTransfer knownPairs={knownPairs} />
      <AccountDeletionControls />
    </main>
  );
}
