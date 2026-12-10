import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { listPublishedBooks } from '../../modules/content';
import { routing } from '../../i18n';
import { ThemeToggle } from '../../components/theme-toggle';

type Props = { params: Promise<{ locale: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'metadata' });
  const root = `/${locale}`;
  return {
    title: t('title'),
    description: t('description'),
    alternates: {
      canonical: root,
      languages: { en: '/en', vi: '/vi' },
    },
  };
}

export default async function BookshelfPage({ params }: Props) {
  const { locale: requestedLocale } = await params;
  const locale = routing.locales.includes(requestedLocale as (typeof routing.locales)[number])
    ? (requestedLocale as 'en' | 'vi')
    : 'en';
  const t = await getTranslations({ locale });
  const books = await listPublishedBooks(locale);
  return (
    <>
      <a className="skip-link" href="#main-content">
        {t('navigation.skipToContent')}
      </a>
      <main id="main-content" tabIndex={-1} className="site-shell">
        <header className="site-header">
          <Link href={`/${locale}`} aria-label={t('navigation.home')}>
            {t('navigation.home')}
          </Link>
          <nav className="site-actions" aria-label={t('navigation.language')}>
            <Link href={locale === 'en' ? '/vi' : '/en'} lang={locale === 'en' ? 'vi' : 'en'}>
              {t(locale === 'en' ? 'navigation.switchToVietnamese' : 'navigation.switchToEnglish')}
            </Link>
            <ThemeToggle />
          </nav>
        </header>
        <section className="bookshelf-section" aria-labelledby="bookshelf-heading">
          {books.length === 0 ? (
            <div className="empty-state">
              <h1 id="bookshelf-heading" tabIndex={-1}>
                {t('home.heading')}
              </h1>
              <p role="status">{t('home.empty')}</p>
              <p>{t('home.description')}</p>
            </div>
          ) : (
            <>
              <h1 id="bookshelf-heading" tabIndex={-1}>
                {t('home.heading')}
              </h1>
              <div className="book-grid">
                {books.map((book) => (
                  <article className="book-card" key={book.id}>
                    <h2>
                      <Link href={`/${locale}/books/${book.slug}/lessons/${book.firstLessonId}`}>{book.title}</Link>
                    </h2>
                    <p>{book.description}</p>
                    {book.contentLocale !== locale && <p role="status">{t('home.fallback')}</p>}
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </main>
    </>
  );
}
