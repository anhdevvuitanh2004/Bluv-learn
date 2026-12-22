import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  getCurrentPublishedLessonQuizId,
  getLesson,
  listPublishedLessonPairs,
  resolvePrerequisiteTitles,
} from '../../../../../../modules/content';
import { routing } from '../../../../../../i18n';
import { ThemeToggle } from '../../../../../../components/theme-toggle';
import { ServerLessonCompletion } from '../../../../../../components/reader/server-lesson-completion';
import { LessonContent } from '../../../../../../components/reader/lesson-content';
import styles from '../../../../../../components/reader/reader.module.css';

type Props = { params: Promise<{ locale: string; slug: string; lesson: string }> };

export const dynamic = 'force-dynamic';

function supportedLocale(value: string): 'en' | 'vi' | null {
  return routing.locales.includes(value as 'en' | 'vi') ? (value as 'en' | 'vi') : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: requested, slug, lesson: lessonId } = await params;
  const locale = supportedLocale(requested);
  if (!locale) return {};
  const lesson = await getLesson(locale, slug, lessonId);
  if (!lesson) return {};
  const canonical = `/${lesson.contentLocale}/books/${slug}/lessons/${lessonId}`;
  const languages = Object.fromEntries(
    lesson.availableLocales.map((availableLocale) => [
      availableLocale,
      `/${availableLocale}/books/${slug}/lessons/${lessonId}`,
    ]),
  );
  return { title: lesson.lessonTitle, description: lesson.summary, alternates: { canonical, languages } };
}

export default async function LessonPage({ params }: Props) {
  const { locale: requested, slug, lesson: lessonId } = await params;
  const locale = supportedLocale(requested);
  if (!locale) notFound();
  const [lesson, pairs, quizId, t] = await Promise.all([
    getLesson(locale, slug, lessonId),
    listPublishedLessonPairs(),
    getCurrentPublishedLessonQuizId(slug, lessonId),
    getTranslations({ locale }),
  ]);
  if (!lesson) notFound();
  const prerequisiteTitles = await resolvePrerequisiteTitles(locale, slug, lesson.prerequisites);
  const knownPairs = pairs.map((pair) => ({ bookId: pair.bookId, lessonId: pair.lessonId }));
  const level =
    lesson.level === 'beginner'
      ? t('reader.levels.beginner')
      : lesson.level === 'intermediate'
        ? t('reader.levels.intermediate')
        : t('reader.levels.advanced');

  return (
    <>
      <a className="skip-link" href="#main-content">
        {t('navigation.skipToContent')}
      </a>
      <main id="main-content" tabIndex={-1} className="site-shell">
        <header className="site-header">
          <Link href={`/${locale}/books/${slug}`} aria-label={t('reader.bookCrumb')}>
            {t('reader.bookCrumb')}
          </Link>
          <nav className="site-actions" aria-label={t('navigation.language')}>
            <Link
              href={`/${locale === 'en' ? 'vi' : 'en'}/books/${slug}/lessons/${lessonId}`}
              lang={locale === 'en' ? 'vi' : 'en'}
            >
              {t(locale === 'en' ? 'navigation.switchToVietnamese' : 'navigation.switchToEnglish')}
            </Link>
            <Link href={`/${locale}/account/profile`}>{t('navigation.accountProfile')}</Link>
            <Link href={`/${locale}/account/sign-in`}>{t('navigation.accountSignIn')}</Link>
            <ThemeToggle />
          </nav>
        </header>
        <nav aria-label={t('navigation.home')}>
          <Link href={`/${locale}`}>{t('navigation.home')}</Link>
          {t('reader.breadcrumbSeparator')}
          <Link href={`/${locale}/books/${slug}`}>{lesson.title}</Link>
          {t('reader.breadcrumbSeparator')}
          {lesson.lessonTitle}
        </nav>
        <article className={styles.lessonLayout} lang={lesson.contentLocale} aria-labelledby="lesson-title">
          {lesson.contentLocale !== locale && (
            <p className={styles.fallback} role="status" lang={locale}>
              {t('lesson.fallback')}
            </p>
          )}
          <h1 id="lesson-title" className={styles.title} tabIndex={-1}>
            {lesson.lessonTitle}
          </h1>
          <p className={styles.summary}>{lesson.summary}</p>
          <p className={`metadata ${styles.metadata}`} lang={locale}>
            <span>{level}</span>
            <span>{t('reader.readingMinutes', { count: lesson.estimatedMinutes })}</span>
            <span>
              {t('reader.lastVerified', {
                date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
                  new Date(`${lesson.lastVerified}T00:00:00Z`),
                ),
              })}
            </span>
            {prerequisiteTitles.length > 0 && (
              <span>
                {t('reader.prerequisitesLabel')}
                {t('reader.prerequisitesSeparator')}
                {prerequisiteTitles.map((prerequisite, index) => (
                  <Fragment key={prerequisite.lessonId}>
                    {index > 0 ? t('reader.prerequisitesItemSeparator') : null}
                    <span lang={prerequisite.contentLocale}>{prerequisite.lessonTitle}</span>
                  </Fragment>
                ))}
              </span>
            )}
          </p>
          <div className={styles.lessonGrid}>
            <div>
              {lesson.sectionOutline.length > 0 && (
                <>
                  <nav
                    lang={locale}
                    className={`${styles.toc} ${styles.tocDesktop}`}
                    aria-label={t('reader.tableOfContents')}
                  >
                    <h2 lang={locale}>{t('reader.tableOfContents')}</h2>
                    <ol className={styles.tocList}>
                      {lesson.sectionOutline.map((section) => (
                        <li key={section.key}>
                          <a lang={lesson.contentLocale} href={`#section-${section.key}`}>
                            {section.title}
                          </a>
                        </li>
                      ))}
                    </ol>
                  </nav>
                  <details lang={locale} className={`${styles.toc} ${styles.tocMobile}`}>
                    <summary lang={locale}>{t('reader.tableOfContents')}</summary>
                    <nav lang={locale} aria-label={t('reader.tableOfContents')}>
                      <ol className={styles.tocList}>
                        {lesson.sectionOutline.map((section) => (
                          <li key={section.key}>
                            <a lang={lesson.contentLocale} href={`#section-${section.key}`}>
                              {section.title}
                            </a>
                          </li>
                        ))}
                      </ol>
                    </nav>
                  </details>
                </>
              )}
            </div>
            <div>
              <LessonContent source={lesson.content} outline={lesson.sectionOutline} locale={locale} />
              {quizId && (
                <aside className={styles.quizInvitation} aria-labelledby="lesson-quiz-heading" lang={locale}>
                  <h2 id="lesson-quiz-heading">{t('reader.quizHeading')}</h2>
                  <p>{t('reader.quizDescription')}</p>
                  <Link className={styles.quizLink} href={`/${locale}/books/${slug}/lessons/${lessonId}/quiz`}>
                    {t('reader.startQuiz')}
                  </Link>
                </aside>
              )}
              <ServerLessonCompletion pair={{ bookId: lesson.id, lessonId }} knownPairs={knownPairs} locale={locale} />
            </div>
          </div>
        </article>
      </main>
    </>
  );
}
