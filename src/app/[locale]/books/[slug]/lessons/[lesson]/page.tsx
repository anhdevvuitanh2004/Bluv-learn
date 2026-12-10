import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getLesson } from '../../../../../../modules/content';
import { routing } from '../../../../../../i18n';
import { ThemeToggle } from '../../../../../../components/theme-toggle';
import { LessonBody } from '../../../../../../components/lesson-body';

type Props = { params: Promise<{ locale: string; slug: string; lesson: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: requestedLocale, slug, lesson: lessonId } = await params;
  const locale = routing.locales.includes(requestedLocale as (typeof routing.locales)[number])
    ? (requestedLocale as 'en' | 'vi')
    : 'en';
  const lesson = await getLesson(locale, slug, lessonId);
  if (!lesson) return {};
  const canonical = `/${lesson.contentLocale}/books/${slug}/lessons/${lessonId}`;
  const languages = Object.fromEntries(
    lesson.availableLocales.map((availableLocale) => [
      availableLocale,
      `/${availableLocale}/books/${slug}/lessons/${lessonId}`,
    ]),
  );
  return {
    title: lesson.lessonTitle,
    description: lesson.description,
    alternates: { canonical, languages },
  };
}

export default async function LessonPage({ params }: Props) {
  const { locale: requestedLocale, slug, lesson: lessonId } = await params;
  if (!routing.locales.includes(requestedLocale as (typeof routing.locales)[number])) notFound();
  const locale = requestedLocale as 'en' | 'vi';
  const [lesson, t] = await Promise.all([getLesson(locale, slug, lessonId), getTranslations({ locale })]);
  if (!lesson) notFound();
  return (
    <>
      <a className="skip-link" href="#main-content">
        {t('navigation.skipToContent')}
      </a>
      <main id="main-content" tabIndex={-1} className="site-shell">
        <header className="site-header">
          <Link href={`/${locale}`}>{t('lesson.back')}</Link>
          <nav className="site-actions" aria-label={t('navigation.language')}>
            <Link
              href={`/${locale === 'en' ? 'vi' : 'en'}/books/${slug}/lessons/${lessonId}`}
              lang={locale === 'en' ? 'vi' : 'en'}
            >
              {t(locale === 'en' ? 'navigation.switchToVietnamese' : 'navigation.switchToEnglish')}
            </Link>
            <ThemeToggle />
          </nav>
        </header>
        <article className="lesson-reader" lang={lesson.contentLocale} aria-labelledby="lesson-title">
          {lesson.contentLocale !== locale && (
            <p className="fallback-notice" role="status">
              {t('lesson.fallback')}
            </p>
          )}
          <h1 id="lesson-title" tabIndex={-1}>
            {lesson.lessonTitle}
          </h1>
          <LessonBody source={lesson.content} />
        </article>
      </main>
    </>
  );
}
