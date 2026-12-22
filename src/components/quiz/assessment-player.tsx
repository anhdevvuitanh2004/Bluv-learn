'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import styles from './assessment-player.module.css';

const presentationSchema = z
  .object({
    sessionId: z.uuid(),
    assessmentId: z.string().min(1),
    kind: z.enum(['lesson_quiz', 'book_final']),
    questions: z
      .array(
        z
          .object({
            id: z.string().min(1),
            lessonId: z.string().min(1),
            type: z.enum(['knowledge', 'scenario']),
            prompt: z.string().min(1),
            options: z.array(z.object({ id: z.string().min(1), text: z.string().min(1) }).strict()).length(4),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

const answerResultSchema = z
  .object({
    questionId: z.string().min(1),
    selectedOptionId: z.string().min(1),
    correctOptionId: z.string().min(1),
    isCorrect: z.boolean(),
    options: z
      .array(
        z
          .object({
            id: z.string().min(1),
            text: z.string().min(1),
            isCorrect: z.boolean(),
            explanation: z.string().min(1),
          })
          .strict(),
      )
      .length(4),
  })
  .strict();

const resultSchema = z
  .object({
    outcome: z.enum(['accepted', 'replayed']),
    attemptId: z.uuid(),
    assessmentId: z.string().min(1),
    kind: z.enum(['lesson_quiz', 'book_final']),
    scoreNumerator: z.number().int().nonnegative(),
    scoreDenominator: z.number().int().positive(),
    passed: z.boolean(),
    masteryRecorded: z.boolean(),
    submittedAt: z.string(),
    answers: z.array(answerResultSchema),
  })
  .strict();

const historySchema = z.array(resultSchema);
const attemptLimitBodySchema = z
  .object({
    error: z.literal('assessment_attempt_limit'),
    remainingAttempts: z.number().int().min(0).max(5),
  })
  .strict();

type Presentation = z.infer<typeof presentationSchema>;
type Result = z.infer<typeof resultSchema>;
type ErrorCode = 'start' | 'startRateLimited' | 'answerAll' | 'submit' | 'attemptLimit' | 'routeRateLimited';
type Phase = 'loading' | 'answering' | 'submitting' | 'result' | 'signIn' | 'error';
const dateFormatOptions: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeZone: 'UTC' };

function retryAfterSeconds(value: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
  }
  const timestamp = Date.parse(trimmed);
  if (!Number.isFinite(timestamp)) return null;
  const seconds = Math.ceil((timestamp - Date.now()) / 1_000);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
}

export function AssessmentPlayer({
  locale,
  assessmentId,
  assessmentKind,
  signInHref,
}: {
  locale: 'en' | 'vi';
  assessmentId: string;
  assessmentKind: 'lesson_quiz' | 'book_final';
  signInHref: string;
}) {
  const t = useTranslations('quiz');
  const [phase, setPhase] = useState<Phase>('loading');
  const [presentation, setPresentation] = useState<Presentation | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);
  const [retrySeconds, setRetrySeconds] = useState<number | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const questionFieldsets = useRef(new Map<string, HTMLFieldSetElement>());
  const resultHeading = useRef<HTMLHeadingElement | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const isFinalTest = assessmentKind === 'book_final';
  const copy = {
    eyebrow: isFinalTest ? t('finalEyebrow') : t('eyebrow'),
    title: isFinalTest ? t('finalTitle') : t('title'),
    intro: isFinalTest ? t('finalIntro') : t('intro'),
    rulesHeading: isFinalTest ? t('finalRulesHeading') : t('rulesHeading'),
    signInRequired: isFinalTest ? t('finalSignInRequired') : t('signInRequired'),
    submit: isFinalTest ? t('finalSubmit') : t('submit'),
    completionIndependent: isFinalTest ? t('finalCompletionIndependent') : t('completionIndependent'),
    passed: isFinalTest ? t('finalPassed') : t('passed'),
    notPassed: isFinalTest ? t('finalNotPassed') : t('notPassed'),
    startError: isFinalTest ? t('finalStartError') : t('startError'),
    startRateLimited: isFinalTest ? t('finalStartRateLimited') : t('startRateLimited'),
    routeRateLimited: isFinalTest ? t('finalRouteRateLimited') : t('routeRateLimited'),
    submitError: isFinalTest ? t('finalSubmitError') : t('submitError'),
  };

  async function loadSession(signal?: AbortSignal) {
    setPhase('loading');
    setErrorCode(null);
    setRetrySeconds(null);
    setRemainingAttempts(null);
    try {
      const [sessionResponse, historyResponse] = await Promise.all([
        fetch(`/${locale}/api/assessments/${encodeURIComponent(assessmentId)}/sessions`, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'content-type': 'application/json' },
          body: '{}',
          signal,
        }),
        fetch(`/${locale}/api/assessments/${encodeURIComponent(assessmentId)}/history`, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal,
        }),
      ]);
      if (sessionResponse.status === 401 || historyResponse.status === 401) {
        setPhase('signIn');
        return;
      }
      if (sessionResponse.status === 429) {
        setRetrySeconds(retryAfterSeconds(sessionResponse.headers.get('retry-after')));
        setErrorCode('startRateLimited');
        setPhase('error');
        return;
      }
      if (!sessionResponse.ok || !historyResponse.ok) throw new Error('assessment_load_failed');
      const [sessionValue, historyValue]: [unknown, unknown] = await Promise.all([
        sessionResponse.json(),
        historyResponse.json(),
      ]);
      const parsedSession = z.object({ presentation: presentationSchema }).passthrough().safeParse(sessionValue);
      const parsedHistory = historySchema.safeParse(historyValue);
      if (
        !parsedSession.success ||
        !parsedHistory.success ||
        parsedSession.data.presentation.assessmentId !== assessmentId ||
        parsedSession.data.presentation.kind !== assessmentKind
      ) {
        throw new Error('assessment_payload_invalid');
      }
      setPresentation(parsedSession.data.presentation);
      setHistory(parsedHistory.data);
      setAnswers({});
      setResult(null);
      idempotencyKey.current = null;
      setPhase('answering');
    } catch {
      if (signal?.aborted) return;
      setErrorCode('start');
      setPhase('error');
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadSession(controller.signal);
    return () => controller.abort();
    // The assessment identity is fixed for this page; event handlers call loadSession explicitly.
  }, [assessmentId, locale]);

  useEffect(() => {
    if (phase === 'result') resultHeading.current?.focus();
  }, [phase]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!presentation) return;
    const unanswered = presentation.questions.find((question) => !answers[question.id]);
    if (unanswered) {
      setErrorCode('answerAll');
      questionFieldsets.current.get(unanswered.id)?.focus();
      return;
    }

    setPhase('submitting');
    setErrorCode(null);
    setRetrySeconds(null);
    setRemainingAttempts(null);
    try {
      idempotencyKey.current ??= crypto.randomUUID();
      const response = await fetch(`/${locale}/api/assessment-sessions/${presentation.sessionId}/submit`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey.current,
        },
        body: JSON.stringify({
          answers: presentation.questions.map((question) => ({
            questionId: question.id,
            optionId: answers[question.id],
          })),
        }),
      });
      if (response.status === 401) {
        setErrorCode('submit');
        setPhase('answering');
        return;
      }
      if (response.status === 429) {
        const body = attemptLimitBodySchema.safeParse(await response.json().catch(() => null));
        setRetrySeconds(retryAfterSeconds(response.headers.get('retry-after')));
        if (body.success) {
          setRemainingAttempts(body.data.remainingAttempts);
          setErrorCode('attemptLimit');
        } else {
          setErrorCode('routeRateLimited');
        }
        setPhase('answering');
        return;
      }
      if (!response.ok) throw new Error('assessment_submit_failed');
      const parsed = resultSchema.safeParse(await response.json());
      if (
        !parsed.success ||
        parsed.data.assessmentId !== assessmentId ||
        parsed.data.kind !== assessmentKind ||
        (assessmentKind === 'book_final' && parsed.data.masteryRecorded) ||
        parsed.data.answers.length !== presentation.questions.length
      ) {
        throw new Error('assessment_result_invalid');
      }
      setResult(parsed.data);
      setHistory((current) => [parsed.data, ...current.filter((item) => item.attemptId !== parsed.data.attemptId)]);
      setPhase('result');
    } catch {
      setErrorCode('submit');
      setPhase('answering');
    }
  }

  const errorMessage = (() => {
    switch (errorCode) {
      case 'startRateLimited':
        return retrySeconds === null
          ? copy.startRateLimited
          : isFinalTest
            ? t('finalStartRateLimitedRetry', { seconds: retrySeconds })
            : t('startRateLimitedRetry', { seconds: retrySeconds });
      case 'answerAll':
        return t('answerAll');
      case 'attemptLimit':
        if (remainingAttempts === null) return t('submitError');
        return retrySeconds === null
          ? t('attemptLimit', { remaining: remainingAttempts })
          : t('attemptLimitRetry', { remaining: remainingAttempts, seconds: retrySeconds });
      case 'routeRateLimited':
        return retrySeconds === null
          ? copy.routeRateLimited
          : isFinalTest
            ? t('finalRouteRateLimitedRetry', { seconds: retrySeconds })
            : t('routeRateLimitedRetry', { seconds: retrySeconds });
      case 'submit':
        return copy.submitError;
      case 'start':
        return copy.startError;
      default:
        return null;
    }
  })();
  const showingLoading = phase === 'loading';
  const showingSignIn = phase === 'signIn';
  const showingError = phase === 'error';
  const showingAnswers = phase === 'answering' && presentation !== null;
  const showingSubmitting = phase === 'submitting';
  const showingResult = phase === 'result' && result !== null && presentation !== null;

  return (
    <section className={styles.shell} aria-labelledby="quiz-title" lang={locale}>
      <div className={styles.glow} aria-hidden="true" />
      <header className={styles.hero}>
        <p className={styles.eyebrow}>{copy.eyebrow}</p>
        <h1 id="quiz-title">{copy.title}</h1>
        <p className={styles.intro}>{copy.intro}</p>
        <div className={styles.rules} aria-label={copy.rulesHeading}>
          <span>{isFinalTest ? t('finalThresholdRule') : t('masteryRule')}</span>
          <span>{t('attemptRule')}</span>
          <span>{isFinalTest ? t('finalNoTimerRule') : t('cooldownRule')}</span>
        </div>
      </header>

      {showingLoading && (
        <p className={styles.status} role="status" aria-live="polite">
          {t('loading')}
        </p>
      )}
      {showingSignIn && (
        <div className={styles.messageCard} role="status">
          <p>{copy.signInRequired}</p>
          <Link className={styles.primaryLink} href={signInHref}>
            {t('signInAction')}
          </Link>
        </div>
      )}
      {showingError && (
        <div className={styles.messageCard}>
          <p role="alert">{errorMessage ?? t('startError')}</p>
          <button type="button" onClick={() => void loadSession()}>
            {t('retry')}
          </button>
        </div>
      )}

      {showingAnswers && presentation && (
        <form className={styles.assessment} onSubmit={submit}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>{t('answerPrompt')}</p>
              <p className={styles.helper}>{t('answerGuidance')}</p>
            </div>
            <span className={styles.count}>{t('questionCount', { count: presentation.questions.length })}</span>
          </div>

          {errorMessage && (
            <p className={styles.error} role="alert" aria-live="assertive">
              {errorMessage}
            </p>
          )}

          <ol className={styles.questionList}>
            {presentation.questions.map((question, index) => (
              <li key={question.id} className={styles.questionCard}>
                <fieldset
                  ref={(element) => {
                    if (element) questionFieldsets.current.set(question.id, element);
                    else questionFieldsets.current.delete(question.id);
                  }}
                  tabIndex={-1}
                  className={styles.question}
                  aria-describedby={`question-number-${question.id}`}
                >
                  <legend>{question.prompt}</legend>
                  <p id={`question-number-${question.id}`} className={styles.questionNumber}>
                    {t('questionPosition', { current: index + 1, total: presentation.questions.length })}
                  </p>
                  <div className={styles.options}>
                    {question.options.map((option) => {
                      const inputId = `${question.id}-${option.id}`;
                      return (
                        <label key={option.id} htmlFor={inputId} className={styles.option}>
                          <input
                            id={inputId}
                            type="radio"
                            name={`answer-${question.id}`}
                            value={option.id}
                            checked={answers[question.id] === option.id}
                            onChange={() => setAnswers((current) => ({ ...current, [question.id]: option.id }))}
                          />
                          <span>{option.text}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </li>
            ))}
          </ol>

          <div className={styles.submitRow}>
            <p className={styles.helper}>{copy.completionIndependent}</p>
            <button className={styles.submitButton} type="submit">
              {copy.submit}
            </button>
          </div>
        </form>
      )}

      {showingSubmitting && (
        <p className={styles.status} role="status" aria-live="polite">
          {t('submitting')}
        </p>
      )}

      {showingResult && result && presentation && (
        <section className={styles.resultCard} aria-labelledby="quiz-result-title">
          <p className={styles.eyebrow}>{t('resultEyebrow')}</p>
          <h2 id="quiz-result-title" tabIndex={-1} ref={resultHeading}>
            {t('resultTitle')}
          </h2>
          <p className={styles.score} role="status" aria-live="polite">
            {t('score', { score: result.scoreNumerator, total: result.scoreDenominator })}
          </p>
          <p className={result.passed ? styles.success : styles.reviewCopy}>
            {result.passed ? copy.passed : copy.notPassed}
          </p>
          {!isFinalTest && result.masteryRecorded && <p className={styles.success}>{t('masteryRecorded')}</p>}
          <p className={styles.helper}>{copy.completionIndependent}</p>
          <ol className={styles.resultList}>
            {presentation.questions.map((question) => {
              const answer = result.answers.find((item) => item.questionId === question.id);
              if (!answer) return null;
              return (
                <li key={question.id} className={styles.resultQuestion}>
                  <h3>{question.prompt}</h3>
                  <p className={answer.isCorrect ? styles.success : styles.reviewCopy}>
                    {answer.isCorrect ? t('correct') : t('reviewAnswer')}
                  </p>
                  <ul className={styles.explanationList}>
                    {answer.options.map((option) => (
                      <li key={option.id} className={option.isCorrect ? styles.correctOption : undefined}>
                        <span>{option.text}</span>
                        {option.isCorrect && <strong>{t('correctOption')}</strong>}
                        {option.id === answer.selectedOptionId && <strong>{t('selectedOption')}</strong>}
                        <p>{option.explanation}</p>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
          <button type="button" onClick={() => void loadSession()}>
            {t('tryAgain')}
          </button>
        </section>
      )}

      {history.length > 0 && (
        <aside className={styles.history} aria-labelledby="quiz-history-title">
          <h2 id="quiz-history-title">{t('historyTitle')}</h2>
          <ol>
            {history.slice(0, 5).map((item) => (
              <li key={item.attemptId}>
                <span>{t('score', { score: item.scoreNumerator, total: item.scoreDenominator })}</span>
                <span>{item.passed ? t('passedShort') : t('notPassedShort')}</span>
                <time dateTime={item.submittedAt}>
                  {new Intl.DateTimeFormat(locale, dateFormatOptions).format(new Date(item.submittedAt))}
                </time>
              </li>
            ))}
          </ol>
        </aside>
      )}
    </section>
  );
}
