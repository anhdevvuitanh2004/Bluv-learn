import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Response } from '@playwright/test';
import { s3FinalTestQuestions, s3QuizFixture, s3QuizQuestions } from '../../scripts/s3-quiz-fixture-data.mjs';

type Locale = 'en' | 'vi';
type QuizCopy = {
  locale: Locale;
  signUpPath: string;
  signInPath: string;
  verificationPath: string;
  createAccount: string;
  signIn: string;
  name: string;
  email: string;
  password: string;
  verifyPending: string;
  verificationResult: string;
  signedIn: string;
  quizPath: string;
  finalTestPath: string;
  finalLink: string;
  finalTitle: string;
  finalScore: string;
  finalNoMastery: string;
  finalPassCopy: string;
  finalSubmit: string;
  signInRequired: string;
  submit: string;
  answerAll: string;
  submitError: string;
  resultHeading: string;
  score: string;
  masteryRecorded: string;
  completionIndependent: string;
  historyHeading: string;
  tryAgain: string;
  cooldownRetryPattern: RegExp;
  markComplete: string;
  completionSaved: string;
};

const copies: QuizCopy[] = [
  {
    locale: 'en',
    signUpPath: '/en/account/sign-up',
    signInPath: '/en/account/sign-in',
    verificationPath: '/en/account/verification',
    createAccount: 'Create account',
    signIn: 'Sign in',
    name: 'Name',
    email: 'Email address',
    password: 'Password',
    verifyPending: 'Check your email to verify your account.',
    verificationResult: 'Your email is verified. You can sign in now.',
    signedIn: 'You are signed in.',
    quizPath: '/en/books/s1-fixture-book/lessons/01-guest-progress/quiz',
    finalTestPath: '/en/books/s1-fixture-book/final-test',
    finalLink: 'Open the book final test',
    finalTitle: 'Book final test',
    finalScore: '16 of 20 correct',
    finalNoMastery: 'A final-test result does not create lesson mastery or mark lessons complete.',
    finalPassCopy: 'You met this assessment’s passing threshold.',
    finalSubmit: 'Submit final test',
    signInRequired: 'Sign in to start a quiz and keep your result with your account.',
    submit: 'Check my answers',
    answerAll: 'Choose an answer for every question before submitting.',
    submitError:
      'Your answers are still here, but the result could not be confirmed. Retry when the connection is ready.',
    resultHeading: 'Your result',
    score: '7 of 10 correct',
    masteryRecorded: 'Lesson mastery is recorded for this content version.',
    completionIndependent:
      'Quiz mastery and lesson completion are separate. Passing this quiz does not mark the lesson complete.',
    historyHeading: 'Recent attempts',
    tryAgain: 'Start another attempt',
    cooldownRetryPattern: /4 accepted attempts remaining.*try again in \d+ seconds/i,
    markComplete: 'Mark lesson complete',
    completionSaved: 'This lesson was saved to your account.',
  },
  {
    locale: 'vi',
    signUpPath: '/vi/account/sign-up',
    signInPath: '/vi/account/sign-in',
    verificationPath: '/vi/account/verification',
    createAccount: 'Tạo tài khoản',
    signIn: 'Đăng nhập',
    name: 'Tên',
    email: 'Địa chỉ email',
    password: 'Mật khẩu',
    verifyPending: 'Hãy kiểm tra email để xác minh tài khoản.',
    verificationResult: 'Email đã được xác minh. Bạn có thể đăng nhập.',
    signedIn: 'Bạn đã đăng nhập.',
    quizPath: '/vi/books/s1-fixture-book/lessons/01-guest-progress/quiz',
    finalTestPath: '/vi/books/s1-fixture-book/final-test',
    finalLink: 'Mở bài kiểm tra cuối sách',
    finalTitle: 'Bài kiểm tra cuối sách',
    finalScore: 'Đúng 16 trên 20 câu',
    finalNoMastery: 'Kết quả bài cuối sách không ghi nhận nắm vững bài học hoặc đánh dấu bài đã hoàn thành.',
    finalPassCopy: 'Bạn đã đạt ngưỡng yêu cầu của bài kiểm tra cuối sách.',
    finalSubmit: 'Nộp bài kiểm tra cuối sách',
    signInRequired: 'Hãy đăng nhập để bắt đầu và lưu kết quả vào tài khoản.',
    submit: 'Chấm đáp án',
    answerAll: 'Hãy chọn đáp án cho tất cả câu hỏi trước khi gửi.',
    submitError:
      'Các lựa chọn của bạn vẫn được giữ lại nhưng chưa thể xác nhận kết quả. Hãy thử lại khi kết nối ổn định.',
    resultHeading: 'Kết quả của bạn',
    score: 'Đúng 7 trên 10 câu',
    masteryRecorded: 'Đã ghi nhận nắm vững phiên bản bài học này.',
    completionIndependent:
      'Mức độ nắm vững qua bài kiểm tra tách biệt với trạng thái hoàn thành bài học. Đạt bài kiểm tra không tự động hoàn thành bài học.',
    historyHeading: 'Các lần làm gần đây',
    tryAgain: 'Bắt đầu lần làm khác',
    cooldownRetryPattern: /còn 4 lượt nộp.*thử lại sau \d+ giây/i,
    markComplete: 'Đánh dấu bài học đã hoàn thành',
    completionSaved: 'Đã lưu bài học vào tài khoản.',
  },
];

const origin = 'http://127.0.0.1:3210';
const password = 'Synthetic-S3-Password-123!';
const finalAssessmentId = s3QuizFixture.finalAssessmentId;

async function gotoDomReady(page: Page, path: string) {
  return page.goto(path, { waitUntil: 'domcontentloaded' });
}

async function clearFixture(page: Page) {
  const [mail, limits] = await Promise.all([
    page.request.post('/s2-test-fixtures/mail/clear'),
    page.request.post('/s2-test-fixtures/rate-limits/clear'),
  ]);
  expect(mail.ok()).toBe(true);
  expect(limits.ok()).toBe(true);
}

async function createVerifiedAccount(page: Page, copy: QuizCopy): Promise<string> {
  const email = `s3-${copy.locale}-${randomUUID()}@example.test`;
  await gotoDomReady(page, copy.signUpPath);
  const create = page.getByRole('button', { name: copy.createAccount });
  await expect(create).toBeEnabled({ timeout: 30_000 });
  await page.getByLabel(copy.name).fill('Synthetic Quiz Learner');
  await page.getByLabel(copy.email).fill(email);
  await page.getByLabel(copy.password).fill(password);
  await create.click();
  await expect(page.locator('#account-form-message')).toHaveText(copy.verifyPending, { timeout: 30_000 });

  const messagesResponse = await page.request.get('/s2-test-fixtures/mail');
  expect(messagesResponse.ok()).toBe(true);
  const messages = (await messagesResponse.json()) as Array<{ recipient: string; text: string }>;
  const verification = messages.find((message) => message.recipient === email);
  expect(verification).toBeTruthy();
  const verificationUrl = /https?:\/\/[^\s]+/.exec(verification?.text ?? '')?.[0];
  expect(verificationUrl).toBeTruthy();
  await gotoDomReady(page, verificationUrl ?? '');
  await expect(page.locator('#account-form-message')).toHaveText(copy.verificationResult, { timeout: 30_000 });

  await gotoDomReady(page, copy.signInPath);
  const signIn = page.getByRole('button', { name: copy.signIn });
  await expect(signIn).toBeEnabled({ timeout: 30_000 });
  await page.getByLabel(copy.email).fill(email);
  await page.getByLabel(copy.password).fill(password);
  await signIn.click();
  await expect(page.locator('#account-form-message')).toHaveText(copy.signedIn, { timeout: 30_000 });
  return email;
}

async function expectNoSeriousAccessibilityViolations(page: Page) {
  await expect(page).toHaveTitle(/.+/);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const seriousViolations = results.violations
    .filter((violation) => ['critical', 'serious'].includes(violation.impact ?? ''))
    .map((violation) => ({
      id: violation.id,
      help: violation.help,
      nodes: violation.nodes.map((node) => ({
        target: node.target,
        html: node.html,
        failureSummary: node.failureSummary,
      })),
    }));
  expect(seriousViolations).toEqual([]);
}

function quizAlert(page: Page) {
  return page.locator('[aria-labelledby="quiz-title"] [role="alert"]');
}

const privateAssessmentCanaries = [
  'S3_LESSON_QUIZ_CORRECT_SENTINEL',
  'S3_LESSON_QUIZ_EXPLANATION_SENTINEL',
  'S3_FINAL_TEST_CORRECT_SENTINEL',
  'S3_FINAL_TEST_EXPLANATION_SENTINEL',
];

type PreSubmitResponse = {
  method: string;
  pathname: string;
  contentType: string;
  status: number;
  body: string;
};

function capturePreSubmitResponses(page: Page, assessmentId: string) {
  const responses: PreSubmitResponse[] = [];
  const observed: Response[] = [];
  const bodyByResponse = new Map<Response, Promise<PreSubmitResponse>>();
  let active = true;
  const listener = (response: Response) => {
    if (!active) return;
    const url = new URL(response.url());
    const contentType = response.headers()['content-type'] ?? '';
    const isQuizFlight =
      contentType.includes('text/x-component') &&
      url.pathname.includes('/books/') &&
      (url.pathname.endsWith('/quiz') || url.pathname.endsWith('/final-test'));
    const isAssessmentApi =
      url.pathname.endsWith(`/api/assessments/${assessmentId}/sessions`) ||
      url.pathname.endsWith(`/api/assessments/${assessmentId}/history`);
    if (!isQuizFlight && !isAssessmentApi) return;

    observed.push(response);
  };
  page.on('response', listener);

  function consume(response: Response) {
    let bodyPromise = bodyByResponse.get(response);
    if (!bodyPromise) {
      const url = new URL(response.url());
      const contentType = response.headers()['content-type'] ?? '';
      bodyPromise = (async () => {
        await response.finished();
        return {
          method: response.request().method(),
          pathname: url.pathname,
          contentType,
          status: response.status(),
          body: await response.text(),
        };
      })();
      bodyByResponse.set(response, bodyPromise);
    }
    return bodyPromise;
  }

  async function flush() {
    responses.push(...(await Promise.all(observed.splice(0).map(consume))));
  }

  async function read(response: Response) {
    return consume(response);
  }

  async function waitForFlight(pathname: string) {
    const responsePromise = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === pathname &&
        (response.headers()['content-type'] ?? '').includes('text/x-component'),
      { timeout: 30_000 },
    );
    return responsePromise;
  }

  async function assertBeforeSubmission(
    documentBody: string,
    input: {
      locale: Locale;
      otherLocale: Locale;
      routePath: string;
      assessmentKind: 'lesson_quiz' | 'book_final';
      expectedQuestionCount: number;
    },
  ) {
    active = false;
    page.off('response', listener);
    await flush();
    const captured = responses;
    const documentPath = new URL(page.url()).pathname;
    const artifacts: PreSubmitResponse[] = [
      {
        method: 'DOCUMENT',
        pathname: documentPath,
        contentType: 'text/html',
        status: 200,
        body: documentBody,
      },
      ...captured,
    ];

    const routeRscPaths = [input.routePath, `/${input.otherLocale}${input.routePath.slice(input.locale.length + 1)}`];
    for (const routePath of routeRscPaths) {
      expect(
        captured.some(
          (response) => response.contentType.includes('text/x-component') && response.pathname === routePath,
        ),
        `expected pre-submit RSC response for ${routePath}`,
      ).toBe(true);
    }
    expect(captured.some((response) => response.pathname.endsWith(`/api/assessments/${assessmentId}/sessions`))).toBe(
      true,
    );
    expect(captured.some((response) => response.pathname.endsWith(`/api/assessments/${assessmentId}/history`))).toBe(
      true,
    );

    for (const artifact of artifacts) {
      expect(artifact.status, `${artifact.method} ${artifact.pathname}`).toBe(200);
      expect(artifact.body.length, `${artifact.method} ${artifact.pathname} body`).toBeGreaterThan(0);
      expect(artifact.body, `${artifact.method} ${artifact.pathname}`).not.toContain('correctOptionId');
      expect(artifact.body, `${artifact.method} ${artifact.pathname}`).not.toContain('isCorrect');
      expect(artifact.body, `${artifact.method} ${artifact.pathname}`).not.toContain('scoreNumerator');
      expect(artifact.body, `${artifact.method} ${artifact.pathname}`).not.toContain('S3_SECRET_');
      for (const canary of privateAssessmentCanaries) {
        expect(artifact.body, `${artifact.method} ${artifact.pathname}`).not.toContain(canary);
      }
    }

    const sessionResponses = captured.filter((response) =>
      response.pathname.endsWith(`/api/assessments/${assessmentId}/sessions`),
    );
    for (const response of sessionResponses) {
      expect(response.status).toBe(200);
      const payload = JSON.parse(response.body) as {
        presentation: {
          assessmentId: string;
          kind: string;
          questions: Array<{
            id: string;
            lessonId: string;
            prompt: string;
            type: string;
            options: Array<{ id: string; text: string }>;
          }>;
          sessionId: string;
        };
        resumed: boolean;
      };
      expect(Object.keys(payload).sort()).toEqual(['presentation', 'resumed']);
      expect(typeof payload.resumed).toBe('boolean');
      expect(Object.keys(payload.presentation).sort()).toEqual(['assessmentId', 'kind', 'questions', 'sessionId']);
      expect(payload.presentation.assessmentId).toBe(assessmentId);
      expect(payload.presentation.kind).toBe(input.assessmentKind);
      expect(payload.presentation.questions).toHaveLength(input.expectedQuestionCount);
      for (const question of payload.presentation.questions) {
        expect(Object.keys(question).sort()).toEqual(['id', 'lessonId', 'options', 'prompt', 'type']);
        expect(question.options).toHaveLength(4);
        for (const option of question.options) {
          expect(Object.keys(option).sort()).toEqual(['id', 'text']);
        }
      }
    }

    const historyResponses = captured.filter((response) =>
      response.pathname.endsWith(`/api/assessments/${assessmentId}/history`),
    );
    for (const response of historyResponses) {
      expect(response.status).toBe(200);
      expect(JSON.parse(response.body)).toEqual([]);
    }

    expect(documentPath).toBe(input.routePath);
    expect(new URL(page.url()).pathname).toBe(input.routePath);
    expect(input.otherLocale).not.toBe(input.locale);
  }

  return { flush, read, waitForFlight, assertBeforeSubmission };
}

async function captureLocaleFlightResponses(
  page: Page,
  locale: Locale,
  expectedQuestionCount: number,
  preSubmitCapture: ReturnType<typeof capturePreSubmitResponses>,
) {
  const otherLocale: Locale = locale === 'en' ? 'vi' : 'en';
  for (const targetLocale of [otherLocale, locale]) {
    const link = page.locator(`.site-actions a[lang="${targetLocale}"]`);
    const href = await link.getAttribute('href');
    expect(href).toBeTruthy();
    const targetPath = new URL(href ?? '', origin).pathname;
    const flightResponsePromise = preSubmitCapture.waitForFlight(targetPath);
    const urlPromise = page.waitForURL((url) => url.pathname === targetPath, { timeout: 30_000 });
    await link.click();
    const [flightResponse] = await Promise.all([flightResponsePromise, urlPromise]);
    await flightResponse.finished();
    await preSubmitCapture.read(flightResponse);
    await expect.poll(() => new URL(page.url()).pathname).toBe(targetPath);
    await expect(page.locator('html')).toHaveAttribute('lang', targetLocale);
    await expect(page.getByRole('radio')).toHaveCount(expectedQuestionCount * 4);
    await preSubmitCapture.flush();
  }
}

async function chooseFixtureAnswers(page: Page, correctCount: number) {
  for (const question of s3QuizQuestions) {
    const selected = question.number <= correctCount ? question.correctOptionId : question.incorrectOptionIds[0];
    await page.locator(`input[name="answer-${question.id}"][value="${selected}"]`).check();
  }
}

async function chooseFinalFixtureAnswers(page: Page, correctCount: number) {
  for (const [index, question] of s3FinalTestQuestions.entries()) {
    const optionId = index < correctCount ? question.correctOptionId : question.incorrectOptionIds[0];
    await page.locator(`input[name="answer-${question.id}"][value="${optionId}"]`).check();
  }
}

function assertCorrectExplanationCanaries(
  answers: Array<{
    questionId: string;
    correctOptionId: string;
    options: Array<{ id: string; isCorrect: boolean; explanation: string }>;
  }>,
  questions: Array<{ id: string; number: number; correctOptionId: string }>,
  canaryPrefix: string,
) {
  expect(answers).toHaveLength(questions.length);
  for (const question of questions) {
    const answer = answers.find((candidate) => candidate.questionId === question.id);
    expect(answer, `graded response for ${question.id}`).toBeDefined();
    if (!answer) throw new Error(`missing graded response for ${question.id}`);

    const sentinel = `${canaryPrefix}_Q${String(question.number).padStart(2, '0')}`;
    const correctOptions = answer.options.filter((option) => option.isCorrect);
    expect(answer.correctOptionId).toBe(question.correctOptionId);
    expect(correctOptions).toHaveLength(1);
    expect(correctOptions[0].id).toBe(question.correctOptionId);
    expect(correctOptions[0].explanation).toContain(sentinel);
    for (const option of answer.options.filter((candidate) => !candidate.isCorrect)) {
      expect(option.explanation).not.toContain(sentinel);
    }
  }
}

test.beforeEach(async ({ page }) => {
  await clearFixture(page);
});

test('guest is redirected to sign-in and cannot fetch a quiz presentation or history', async ({ page }) => {
  for (const copy of copies) {
    await gotoDomReady(page, copy.quizPath);
    await expect(page).toHaveURL(new RegExp(`/${copy.locale}/account/sign-in\\?callbackURL=`));
    await expect(page.getByRole('heading', { name: copy.signIn })).toBeVisible();

    const session = await page.request.post(`/${copy.locale}/api/assessments/${s3QuizFixture.assessmentId}/sessions`, {
      headers: { origin, 'content-type': 'application/json' },
      data: {},
    });
    const history = await page.request.get(`/${copy.locale}/api/assessments/${s3QuizFixture.assessmentId}/history`);
    expect(session.status()).toBe(401);
    expect(history.status()).toBe(401);
    expect(await session.json()).toEqual({ error: 'unauthenticated' });
    expect(await history.json()).toEqual({ error: 'unauthenticated' });

    await gotoDomReady(page, copy.finalTestPath);
    await expect(page).toHaveURL(new RegExp(`/${copy.locale}/account/sign-in\\?callbackURL=`));
    const finalSession = await page.request.post(`/${copy.locale}/api/assessments/${finalAssessmentId}/sessions`, {
      headers: { origin, 'content-type': 'application/json' },
      data: {},
    });
    expect(finalSession.status()).toBe(401);
  }
});

test('a user-scoped idempotency key replays exactly and conflicts across sessions and assessments', async ({
  page,
}) => {
  await createVerifiedAccount(page, copies[0]!);

  async function start(assessmentId: string) {
    const response = await page.request.post(`/en/api/assessments/${assessmentId}/sessions`, {
      headers: { origin, 'content-type': 'application/json' },
      data: {},
    });
    expect(response.status()).toBe(200);
    return (await response.json()) as {
      presentation: {
        sessionId: string;
        questions: Array<{ id: string; options: Array<{ id: string }> }>;
      };
    };
  }

  async function submit(sessionId: string, key: string, answers: Array<{ questionId: string; optionId: string }>) {
    return page.request.post(`/en/api/assessment-sessions/${sessionId}/submit`, {
      headers: { origin, 'content-type': 'application/json', 'idempotency-key': key },
      data: { answers },
    });
  }

  const firstSession = await start(s3QuizFixture.assessmentId);
  const answers = firstSession.presentation.questions.map((question) => ({
    questionId: question.id,
    optionId: question.options[0]!.id,
  }));
  const key = randomUUID();
  const first = await submit(firstSession.presentation.sessionId, key, answers);
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ outcome: 'accepted', assessmentId: s3QuizFixture.assessmentId });

  const replay = await submit(firstSession.presentation.sessionId, key, answers);
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toMatchObject({ outcome: 'replayed' });

  const nextSession = await start(s3QuizFixture.assessmentId);
  expect(nextSession.presentation.sessionId).not.toBe(firstSession.presentation.sessionId);
  const nextAnswers = nextSession.presentation.questions.map((question) => ({
    questionId: question.id,
    optionId: question.options[0]!.id,
  }));
  const sessionConflict = await submit(nextSession.presentation.sessionId, key, nextAnswers);
  expect(sessionConflict.status()).toBe(409);
  expect(await sessionConflict.json()).toEqual({ error: 'submission_conflict' });

  const finalSession = await start(finalAssessmentId);
  const finalAnswers = finalSession.presentation.questions.map((question) => ({
    questionId: question.id,
    optionId: question.options[0]!.id,
  }));
  const assessmentConflict = await submit(finalSession.presentation.sessionId, key, finalAnswers);
  expect(assessmentConflict.status()).toBe(409);
  expect(await assessmentConflict.json()).toEqual({ error: 'submission_conflict' });
});

for (const copy of copies) {
  test(`${copy.locale} quiz grades on the server, records mastery separately, and reports cooldown`, async ({
    page,
  }) => {
    await createVerifiedAccount(page, copy);
    const preSubmitCapture = capturePreSubmitResponses(page, s3QuizFixture.assessmentId);

    const sessionResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === `/${copy.locale}/api/assessments/${s3QuizFixture.assessmentId}/sessions`,
    );
    const historyResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        new URL(response.url()).pathname === `/${copy.locale}/api/assessments/${s3QuizFixture.assessmentId}/history`,
    );
    const pageResponse = await gotoDomReady(page, copy.quizPath);
    const html = await pageResponse?.text();
    expect(html).not.toContain('correctOptionId');
    expect(html).not.toContain('S3_SECRET_');

    const sessionResponse = await sessionResponsePromise;
    expect(sessionResponse.status()).toBe(200);
    const sessionArtifact = await preSubmitCapture.read(sessionResponse);
    const historyResponse = await historyResponsePromise;
    expect(historyResponse.status()).toBe(200);
    await preSubmitCapture.read(historyResponse);
    const sessionBody = JSON.parse(sessionArtifact.body) as {
      presentation: {
        sessionId: string;
        assessmentId: string;
        questions: Array<{
          id: string;
          lessonId: string;
          prompt: string;
          options: Array<{ id: string; text: string }>;
        }>;
      };
    };
    expect(sessionBody.presentation.assessmentId).toBe(s3QuizFixture.assessmentId);
    expect(sessionBody.presentation.questions).toHaveLength(s3QuizFixture.questionCount);
    for (const question of sessionBody.presentation.questions) {
      expect(Object.keys(question).sort()).toEqual(['id', 'lessonId', 'options', 'prompt', 'type']);
      for (const option of question.options) expect(Object.keys(option).sort()).toEqual(['id', 'text']);
    }
    expect(JSON.stringify(sessionBody)).not.toContain('S3_SECRET_');

    await captureLocaleFlightResponses(page, copy.locale, s3QuizFixture.questionCount, preSubmitCapture);
    await preSubmitCapture.assertBeforeSubmission(html ?? '', {
      locale: copy.locale,
      otherLocale: copy.locale === 'en' ? 'vi' : 'en',
      routePath: copy.quizPath,
      assessmentKind: 'lesson_quiz',
      expectedQuestionCount: s3QuizFixture.questionCount,
    });

    await expect(page.getByRole('radio')).toHaveCount(40);
    await expectNoSeriousAccessibilityViolations(page);
    await page.getByRole('button', { name: copy.submit }).click();
    await expect(quizAlert(page)).toHaveText(copy.answerAll);
    await expect(page.locator('fieldset').first()).toBeFocused();

    await chooseFixtureAnswers(page, 7);
    let failFirstSubmission = true;
    await page.route('**/api/assessment-sessions/*/submit', async (route) => {
      if (failFirstSubmission) {
        failFirstSubmission = false;
        await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"fixture_unavailable"}' });
        return;
      }
      await route.continue();
    });
    await page.getByRole('button', { name: copy.submit }).click();
    await expect(quizAlert(page)).toHaveText(copy.submitError);
    const firstQuestionCorrectOption = s3QuizQuestions.find((question) => question.id === 's3-q01')?.correctOptionId;
    expect(firstQuestionCorrectOption).toBeTruthy();
    await expect(page.locator(`input[name="answer-s3-q01"][value="${firstQuestionCorrectOption}"]`)).toBeChecked();

    const acceptedResponsePromise = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.url().includes('/submit'),
    );
    await page.getByRole('button', { name: copy.submit }).click();
    const acceptedResponse = await acceptedResponsePromise;
    expect(acceptedResponse.status()).toBe(200);
    const accepted = (await acceptedResponse.json()) as {
      scoreNumerator: number;
      scoreDenominator: number;
      passed: boolean;
      masteryRecorded: boolean;
      answers: Array<{
        questionId: string;
        correctOptionId: string;
        options: Array<{ id: string; explanation: string; isCorrect: boolean }>;
      }>;
    };
    expect(accepted).toMatchObject({ scoreNumerator: 7, scoreDenominator: 10, passed: true, masteryRecorded: true });
    assertCorrectExplanationCanaries(accepted.answers, s3QuizQuestions, 'S3_LESSON_QUIZ_CORRECT_SENTINEL');
    expect(JSON.stringify(accepted)).toContain('S3_LESSON_QUIZ_EXPLANATION_SENTINEL');
    const resultRegion = page.getByRole('region', { name: copy.resultHeading });
    await expect(resultRegion.getByRole('heading', { name: copy.resultHeading })).toBeVisible();
    await expect(resultRegion.getByRole('status')).toHaveText(copy.score);
    await expect(page.getByText(copy.masteryRecorded, { exact: true })).toBeVisible();
    await expect(page.getByText(copy.completionIndependent, { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: copy.historyHeading })).toBeVisible();
    await expect(page.getByRole('button', { name: copy.tryAgain })).toBeVisible();
    await expectNoSeriousAccessibilityViolations(page);

    const progressQuery = `/api/progress?bookId=${encodeURIComponent(s3QuizFixture.bookId)}&lessonId=${encodeURIComponent(s3QuizFixture.lessonId)}`;
    const beforeCompletion = await page.request.get(progressQuery);
    expect(beforeCompletion.status()).toBe(200);
    expect(await beforeCompletion.json()).toMatchObject({ status: 'incomplete' });
    await gotoDomReady(page, `/${copy.locale}/books/${s3QuizFixture.bookSlug}/lessons/${s3QuizFixture.lessonId}`);
    await page.getByRole('button', { name: copy.markComplete }).click();
    await expect(page.getByRole('status').filter({ hasText: copy.completionSaved })).toHaveText(copy.completionSaved);
    const afterCompletion = await page.request.get(progressQuery);
    expect(await afterCompletion.json()).toMatchObject({ status: 'complete' });

    await gotoDomReady(page, copy.quizPath);
    await expect(page.getByRole('radio')).toHaveCount(40);
    await chooseFixtureAnswers(page, 7);
    const limitedResponsePromise = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.url().includes('/submit'),
    );
    await page.getByRole('button', { name: copy.submit }).click();
    const limitedResponse = await limitedResponsePromise;
    expect(limitedResponse.status()).toBe(429);
    expect(Number(limitedResponse.headers()['retry-after'])).toBeGreaterThan(0);
    const limitedBody = (await limitedResponse.json()) as { error: string; remainingAttempts: number };
    expect(limitedBody).toMatchObject({ error: 'assessment_attempt_limit', remainingAttempts: 4 });
    const alert = quizAlert(page);
    await expect(alert).toContainText(copy.cooldownRetryPattern);
    for (const question of s3QuizQuestions) {
      await expect(page.locator(`input[name="answer-${question.id}"]`)).toHaveCount(4);
    }
  });

  test(`${copy.locale} final test uses the shared assessment engine and leaves lesson state unchanged`, async ({
    page,
  }) => {
    await createVerifiedAccount(page, copy);
    const preSubmitCapture = capturePreSubmitResponses(page, finalAssessmentId);
    const sessionResponsePromise = page.waitForResponse(
      (candidate) =>
        candidate.request().method() === 'POST' &&
        new URL(candidate.url()).pathname === `/${copy.locale}/api/assessments/${finalAssessmentId}/sessions`,
    );
    const historyResponsePromise = page.waitForResponse(
      (candidate) =>
        candidate.request().method() === 'GET' &&
        new URL(candidate.url()).pathname === `/${copy.locale}/api/assessments/${finalAssessmentId}/history`,
    );
    const response = await gotoDomReady(page, copy.finalTestPath);
    const html = await response?.text();
    expect(html).not.toContain('correctOptionId');
    expect(html).not.toContain('S3_SECRET_');
    await expect(page.getByRole('heading', { name: copy.finalTitle })).toBeVisible();
    await expect(page.getByRole('radio')).toHaveCount(80);
    const [sessionResponse, historyResponse] = await Promise.all([sessionResponsePromise, historyResponsePromise]);
    expect(sessionResponse.status()).toBe(200);
    expect(historyResponse.status()).toBe(200);
    await preSubmitCapture.read(sessionResponse);
    await preSubmitCapture.read(historyResponse);

    await captureLocaleFlightResponses(page, copy.locale, 20, preSubmitCapture);
    await preSubmitCapture.assertBeforeSubmission(html ?? '', {
      locale: copy.locale,
      otherLocale: copy.locale === 'en' ? 'vi' : 'en',
      routePath: copy.finalTestPath,
      assessmentKind: 'book_final',
      expectedQuestionCount: 20,
    });
    await chooseFinalFixtureAnswers(page, 16);

    const submitted = page.waitForResponse(
      (candidate) => candidate.request().method() === 'POST' && candidate.url().includes('/submit'),
    );
    await page.getByRole('button', { name: copy.finalSubmit }).click();
    const result = await submitted;
    expect(result.status()).toBe(200);
    const payload = (await result.json()) as {
      kind: string;
      scoreNumerator: number;
      scoreDenominator: number;
      passed: boolean;
      masteryRecorded: boolean;
      answers: Array<{
        questionId: string;
        correctOptionId: string;
        options: Array<{ id: string; explanation: string; isCorrect: boolean }>;
      }>;
    };
    expect(payload).toMatchObject({
      kind: 'book_final',
      scoreNumerator: 16,
      scoreDenominator: 20,
      passed: true,
      masteryRecorded: false,
    });
    assertCorrectExplanationCanaries(payload.answers, s3FinalTestQuestions, 'S3_FINAL_TEST_CORRECT_SENTINEL');
    expect(JSON.stringify(payload)).toContain('S3_FINAL_TEST_EXPLANATION_SENTINEL');
    const resultRegion = page.getByRole('region', { name: copy.resultHeading });
    await expect(resultRegion.getByRole('status')).toHaveText(copy.finalScore);
    await expect(resultRegion.getByText(copy.finalPassCopy, { exact: true })).toBeVisible();
    await expect(resultRegion.getByText(copy.finalNoMastery, { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: copy.historyHeading })).toBeVisible();
    await expectNoSeriousAccessibilityViolations(page);
  });
}
