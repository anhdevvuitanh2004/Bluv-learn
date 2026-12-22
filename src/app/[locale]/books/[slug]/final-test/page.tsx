import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getCurrentPublishedFinalTestId, getPublishedBook } from '@/modules/content';
import { getIdentityProfile, getValidatedRequestSession } from '@/modules/identity';
import { isLocale } from '@/i18n';
import { AssessmentPlayer } from '@/components/quiz/assessment-player';
import { CertificateIssueForm } from '@/components/certificates/certificate-issue-form';

type Props = { params: Promise<{ locale: string; slug: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const [book, assessmentId] = await Promise.all([
    getPublishedBook(locale, slug),
    getCurrentPublishedFinalTestId(slug),
  ]);
  if (!book || !assessmentId) return {};
  return {
    title: locale === 'vi' ? `Bài kiểm tra cuối sách: ${book.title}` : `Book final test: ${book.title}`,
    description: book.description,
    robots: { index: false, follow: false },
  };
}

export default async function BookFinalTestPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();

  const finalTestPath = `/${locale}/books/${slug}/final-test`;
  const session = await getValidatedRequestSession(await headers());
  if (!session) {
    redirect(`/${locale}/account/sign-in?callbackURL=${encodeURIComponent(finalTestPath)}`);
  }

  const [book, assessmentId, profile, t] = await Promise.all([
    getPublishedBook(locale, slug),
    getCurrentPublishedFinalTestId(slug),
    getIdentityProfile(session),
    getTranslations({ locale }),
  ]);
  if (!book || !assessmentId) notFound();
  if (!profile) redirect(`/${locale}/account/sign-in`);

  const alternateLocale = locale === 'en' ? 'vi' : 'en';
  return (
    <>
      <a className="skip-link" href="#main-content">
        {t('navigation.skipToContent')}
      </a>
      <main id="main-content" tabIndex={-1} className="site-shell">
        <header className="site-header">
          <Link href={`/${locale}/books/${slug}`}>{book.title}</Link>
          <nav className="site-actions" aria-label={t('navigation.siteActions')}>
            <Link href={`/${alternateLocale}/books/${slug}/final-test`} lang={alternateLocale}>
              {t(locale === 'en' ? 'navigation.switchToVietnamese' : 'navigation.switchToEnglish')}
            </Link>
            <Link href={`/${locale}/account/profile`}>{t('navigation.accountProfile')}</Link>
            <Link href={`/${locale}/account/certificates`}>{t('certificate.viewCertificates')}</Link>
          </nav>
        </header>
        <AssessmentPlayer
          key={`${assessmentId}:${locale}`}
          locale={locale}
          assessmentId={assessmentId}
          assessmentKind="book_final"
          signInHref={`/${locale}/account/sign-in?callbackURL=${encodeURIComponent(finalTestPath)}`}
        />
        <CertificateIssueForm
          locale={locale}
          bookId={book.id}
          initialName={profile.name}
          preferredLocale={profile.preferredLocale}
        />
      </main>
    </>
  );
}
