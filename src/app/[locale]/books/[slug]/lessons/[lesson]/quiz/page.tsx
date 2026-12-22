import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getCurrentPublishedFinalTestId, getCurrentPublishedLessonQuizId, getLesson } from '@/modules/content';
import { getValidatedRequestSession } from '@/modules/identity';
import { isLocale } from '@/i18n';
import { AssessmentPlayer } from '@/components/quiz/assessment-player';

type Props = { params: Promise<{ locale: string; slug: string; lesson: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: requested, slug, lesson: lessonId } = await params;
  if (!isLocale(requested)) return {};
  const [lesson, assessmentId] = await Promise.all([
    getLesson(requested, slug, lessonId),
    getCurrentPublishedLessonQuizId(slug, lessonId),
  ]);
  if (!lesson || !assessmentId) return {};
  return {
    title: requested === 'vi' ? `Ôn tập: ${lesson.lessonTitle}` : `Quiz: ${lesson.lessonTitle}`,
    description: lesson.summary,
    robots: { index: false, follow: false },
  };
}

export default async function LessonQuizPage({ params }: Props) {
  const { locale: requested, slug, lesson: lessonId } = await params;
  if (!isLocale(requested)) notFound();
  const session = await getValidatedRequestSession(await headers());
  if (!session) {
    const callbackURL = `/${requested}/books/${slug}/lessons/${lessonId}/quiz`;
    redirect(`/${requested}/account/sign-in?callbackURL=${encodeURIComponent(callbackURL)}`);
  }

  const [lesson, assessmentId, finalTestId, t] = await Promise.all([
    getLesson(requested, slug, lessonId),
    getCurrentPublishedLessonQuizId(slug, lessonId),
    getCurrentPublishedFinalTestId(slug),
    getTranslations({ locale: requested, namespace: 'navigation' }),
  ]);
  if (!lesson || !assessmentId) notFound();

  const quizPath = `/${requested}/books/${slug}/lessons/${lessonId}/quiz`;
  const alternateLocale = requested === 'en' ? 'vi' : 'en';
  return (
    <>
      <a className="skip-link" href="#main-content">
        {t('skipToContent')}
      </a>
      <main id="main-content" tabIndex={-1} className="site-shell">
        <header className="site-header">
          <Link href={`/${requested}/books/${slug}/lessons/${lessonId}`}>{lesson.lessonTitle}</Link>
          <nav className="site-actions" aria-label={t('siteActions')}>
            {finalTestId && <Link href={`/${requested}/books/${slug}/final-test`}>{t('bookFinalTestLink')}</Link>}
            <Link href={`/${alternateLocale}/books/${slug}/lessons/${lessonId}/quiz`} lang={alternateLocale}>
              {t(requested === 'en' ? 'switchToVietnamese' : 'switchToEnglish')}
            </Link>
            <Link href={`/${requested}/account/profile`}>{t('accountProfile')}</Link>
          </nav>
        </header>
        <AssessmentPlayer
          key={`${assessmentId}:${requested}`}
          locale={requested}
          assessmentId={assessmentId}
          assessmentKind="lesson_quiz"
          signInHref={`/${requested}/account/sign-in?callbackURL=${encodeURIComponent(quizPath)}`}
        />
      </main>
    </>
  );
}
