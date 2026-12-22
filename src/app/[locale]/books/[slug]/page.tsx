import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getPublishedBook, listPublishedLessonPairs } from '../../../../modules/content';
import { routing } from '../../../../i18n';
import { PublicHeader } from '../../../../components/public-header';
import { GuestProgressPanel } from '../../../../components/reader/guest-progress-panel';
import { BookSearch } from '../../../../components/reader/book-search';
import { OverviewLocaleSwitch } from '../../../../components/reader/overview-locale-switch';
import { OverviewSearchProvider } from '../../../../components/reader/overview-search-context';
import { RoadmapContent } from '../../../../components/reader/roadmap-content';
import styles from '../../../../components/reader/reader.module.css';

type Props = {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
};

export const dynamic = 'force-dynamic';

function supportedLocale(value: string): 'en' | 'vi' | null {
  return routing.locales.includes(value as 'en' | 'vi') ? (value as 'en' | 'vi') : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: requested, slug } = await params;
  const locale = supportedLocale(requested);
  if (!locale) return {};
  const book = await getPublishedBook(locale, slug);
  if (!book) return {};
  const canonical = `/${book.contentLocale}/books/${slug}`;
  const languages = Object.fromEntries(book.availableLocales.map((item) => [item, `/${item}/books/${slug}`]));
  return { title: book.title, description: book.description, alternates: { canonical, languages } };
}

export default async function BookOverviewPage({ params, searchParams }: Props) {
  const { locale: requested, slug } = await params;
  const locale = supportedLocale(requested);
  if (!locale) notFound();
  const [{ q }, book, pairs, t] = await Promise.all([
    searchParams,
    getPublishedBook(locale, slug),
    listPublishedLessonPairs(),
    getTranslations({ locale }),
  ]);
  if (!book) notFound();
  const knownPairs = pairs.map((pair) => ({ bookId: pair.bookId, lessonId: pair.lessonId }));
  const level =
    book.level === 'beginner'
      ? t('reader.levels.beginner')
      : book.level === 'intermediate'
        ? t('reader.levels.intermediate')
        : t('reader.levels.advanced');
  return (
    <OverviewSearchProvider initialQuery={typeof q === 'string' ? q : ''}>
      <>
        <a className="skip-link" href="#main-content">
          {t('navigation.skipToContent')}
        </a>
        <main id="main-content" tabIndex={-1} className="site-shell">
          <PublicHeader locale={locale} localeSwitch={<OverviewLocaleSwitch locale={locale} slug={slug} />} />
          <nav aria-label={t('navigation.home')}>
            <Link href={`/${locale}`}>{t('navigation.home')}</Link>
            {t('reader.breadcrumbSeparator')}
            {t('reader.bookCrumb')}
          </nav>
          {book.contentLocale !== locale && (
            <p className={styles.fallback} role="status">
              {t('home.fallback')}
            </p>
          )}
          <section className={styles.overview} aria-labelledby="book-title">
            <h1 id="book-title" className={styles.title} tabIndex={-1}>
              {book.title}
            </h1>
            <p className={styles.summary}>{book.description}</p>
            <p className={styles.metadata}>
              <span>{level}</span>
              <span>{t('reader.lessonCount', { count: book.lessons.length })}</span>
            </p>
            {book.lessons.length > 0 && <BookSearch lessons={book.lessons} locale={locale} slug={slug} />}
            <section id="book-roadmap" className={styles.roadmap} aria-labelledby="roadmap-heading">
              <h2 id="roadmap-heading">{t('reader.roadmapHeading')}</h2>
              <RoadmapContent source={book.roadmap} />
            </section>
            <GuestProgressPanel knownPairs={knownPairs} />
          </section>
        </main>
      </>
    </OverviewSearchProvider>
  );
}
