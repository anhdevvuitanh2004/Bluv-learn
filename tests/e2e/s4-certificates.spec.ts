import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { APPLICATION_RATE_LIMIT_BUDGETS } from '../../src/modules/identity/application/application-rate-limiter';
import { s3FinalTestQuestions, s3QuizFixture } from '../../scripts/s3-quiz-fixture-data.mjs';

type Locale = 'en' | 'vi';
type CertificateCopy = {
  locale: Locale;
  signUpPath: string;
  signInPath: string;
  verificationResult: string;
  createAccount: string;
  signIn: string;
  name: string;
  email: string;
  password: string;
  verifyPending: string;
  signedIn: string;
  lessonPath: string;
  markComplete: string;
  completionSaved: string;
  finalTestPath: string;
  finalTitle: string;
  resultHeading: string;
  finalScore: string;
  finalSubmit: string;
  issueTitle: string;
  issueName: string;
  issueLocale: string;
  issueLocaleValue: string;
  publicNameConsent: string;
  withdrawPublicNameConsent: string;
  confirmWithdrawPublicNameConsent: string;
  withdrawPublicNameExplanation: string;
  publicNameConsentWithdrawn: string;
  issueAction: string;
  issued: string;
  openVerification: string;
  viewCertificates: string;
  accountCertificatesPath: string;
  accountCertificatesTitle: string;
  listTitle: string;
  refreshShareLink: string;
  shareLinkRefreshed: string;
  verificationTitle: string;
  valid: string;
  revoked: string;
  issueLocaleLabel: string;
  downloadCertificate: string;
  downloadDisclaimerEnglish: string;
  downloadDisclaimerVietnamese: string;
};

const copies: CertificateCopy[] = [
  {
    locale: 'en',
    signUpPath: '/en/account/sign-up',
    signInPath: '/en/account/sign-in',
    verificationResult: 'Your email is verified. You can sign in now.',
    createAccount: 'Create account',
    signIn: 'Sign in',
    name: 'Name',
    email: 'Email address',
    password: 'Password',
    verifyPending: 'Check your email to verify your account.',
    signedIn: 'You are signed in.',
    lessonPath: '/en/books/s1-fixture-book/lessons/01-guest-progress',
    markComplete: 'Mark lesson complete',
    completionSaved: 'This lesson was saved to your account.',
    finalTestPath: '/en/books/s1-fixture-book/final-test',
    finalTitle: 'Book final test',
    resultHeading: 'Your result',
    finalScore: '16 of 20 correct',
    finalSubmit: 'Submit final test',
    issueTitle: 'Check certificate eligibility',
    issueName: 'Name on certificate',
    issueLocale: 'Certificate language',
    issueLocaleValue: 'vi',
    publicNameConsent: 'Allow this name to appear on the public verification page. This is optional and starts off.',
    withdrawPublicNameConsent: 'Stop showing my name publicly',
    confirmWithdrawPublicNameConsent: 'Confirm withdrawal',
    withdrawPublicNameExplanation:
      'This removes your name from new verification pages and downloads. The certificate stays valid. Copies already downloaded or shared elsewhere cannot be recalled.',
    publicNameConsentWithdrawn: 'Your name will no longer appear on new certificate verification pages or downloads.',
    issueAction: 'Check eligibility and issue',
    issued: 'Your certificate was issued. The verification link is shown once here; save it somewhere you control.',
    openVerification: 'Open certificate verification',
    viewCertificates: 'View my certificates',
    accountCertificatesPath: '/en/account/certificates',
    accountCertificatesTitle: 'My certificates',
    listTitle: 'Issued certificates',
    refreshShareLink: 'Create a new verification link',
    shareLinkRefreshed: 'A new link was created. The previous link no longer works.',
    verificationTitle: 'Completion certificate',
    valid: 'This certificate is valid.',
    revoked: 'This certificate has been revoked.',
    issueLocaleLabel: 'Tiếng Việt',
    downloadCertificate: 'Download certificate SVG',
    downloadDisclaimerEnglish:
      'This is a platform completion certificate. It is not an accredited qualification or professional license.',
    downloadDisclaimerVietnamese:
      'Đây là chứng chỉ hoàn thành do nền tảng cấp. Chứng chỉ không phải văn bằng được công nhận hoặc giấy phép hành nghề.',
  },
  {
    locale: 'vi',
    signUpPath: '/vi/account/sign-up',
    signInPath: '/vi/account/sign-in',
    verificationResult: 'Email đã được xác minh. Bạn có thể đăng nhập.',
    createAccount: 'Tạo tài khoản',
    signIn: 'Đăng nhập',
    name: 'Tên',
    email: 'Địa chỉ email',
    password: 'Mật khẩu',
    verifyPending: 'Hãy kiểm tra email để xác minh tài khoản.',
    signedIn: 'Bạn đã đăng nhập.',
    lessonPath: '/vi/books/s1-fixture-book/lessons/01-guest-progress',
    markComplete: 'Đánh dấu bài học đã hoàn thành',
    completionSaved: 'Đã lưu bài học vào tài khoản.',
    finalTestPath: '/vi/books/s1-fixture-book/final-test',
    finalTitle: 'Bài kiểm tra cuối sách',
    resultHeading: 'Kết quả của bạn',
    finalScore: 'Đúng 16 trên 20 câu',
    finalSubmit: 'Nộp bài kiểm tra cuối sách',
    issueTitle: 'Kiểm tra điều kiện nhận chứng chỉ',
    issueName: 'Tên hiển thị trên chứng chỉ',
    issueLocale: 'Ngôn ngữ chứng chỉ',
    issueLocaleValue: 'en',
    publicNameConsent:
      'Cho phép hiển thị tên này trên trang xác minh công khai. Đây là lựa chọn không bắt buộc và mặc định tắt.',
    withdrawPublicNameConsent: 'Ngừng hiển thị tên công khai',
    confirmWithdrawPublicNameConsent: 'Xác nhận rút lại sự đồng ý',
    withdrawPublicNameExplanation:
      'Tên của bạn sẽ không còn xuất hiện trên trang xác minh và bản tải mới. Chứng chỉ vẫn còn hiệu lực. Không thể thu hồi những bản đã tải xuống hoặc chia sẻ ở nơi khác.',
    publicNameConsentWithdrawn: 'Tên của bạn sẽ không còn xuất hiện trên trang xác minh hoặc bản tải chứng chỉ mới.',
    issueAction: 'Kiểm tra điều kiện và cấp chứng chỉ',
    issued: 'Chứng chỉ đã được cấp. Liên kết xác minh chỉ xuất hiện một lần tại đây; hãy lưu ở nơi bạn kiểm soát.',
    openVerification: 'Mở trang xác minh chứng chỉ',
    viewCertificates: 'Xem chứng chỉ của tôi',
    accountCertificatesPath: '/vi/account/certificates',
    accountCertificatesTitle: 'Chứng chỉ của tôi',
    listTitle: 'Chứng chỉ đã cấp',
    refreshShareLink: 'Tạo liên kết xác minh mới',
    shareLinkRefreshed: 'Đã tạo liên kết mới. Liên kết trước đó không còn hoạt động.',
    verificationTitle: 'Chứng chỉ hoàn thành',
    valid: 'Chứng chỉ này còn hiệu lực.',
    revoked: 'Chứng chỉ này đã bị thu hồi.',
    issueLocaleLabel: 'English',
    downloadCertificate: 'Tải chứng chỉ SVG',
    downloadDisclaimerEnglish:
      'This is a platform completion certificate. It is not an accredited qualification or professional license.',
    downloadDisclaimerVietnamese:
      'Đây là chứng chỉ hoàn thành do nền tảng cấp. Chứng chỉ không phải văn bằng được công nhận hoặc giấy phép hành nghề.',
  },
];

const origin = 'http://127.0.0.1:3210';
const password = 'Synthetic-S4-Password-123!';
const finalAssessmentId = s3QuizFixture.finalAssessmentId;

async function gotoDomReady(page: Page, path: string) {
  return page.goto(path, { waitUntil: 'domcontentloaded' });
}

async function clearFixture(page: Page) {
  const [mail, limits, adminGrants] = await Promise.all([
    page.request.post('/s2-test-fixtures/mail/clear'),
    page.request.post('/s2-test-fixtures/rate-limits/clear'),
    page.request.post('/s2-test-fixtures/certificate-admin/clear'),
  ]);
  expect(mail.ok()).toBe(true);
  expect(limits.ok()).toBe(true);
  expect(adminGrants.ok()).toBe(true);
}

async function createVerifiedAccount(page: Page, copy: CertificateCopy): Promise<void> {
  const email = `s4-${copy.locale}-${randomUUID()}@example.test`;
  await gotoDomReady(page, copy.signUpPath);
  const create = page.getByRole('button', { name: copy.createAccount });
  await expect(create).toBeEnabled({ timeout: 30_000 });
  await page.getByLabel(copy.name).fill(`S4 Learner ${copy.locale}`);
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
}

async function createVerifiedAccountThroughAuthRoutes(page: Page, copy: CertificateCopy): Promise<void> {
  const email = `s4-${copy.locale}-${randomUUID()}@example.test`;
  const headers = { origin, 'content-type': 'application/json' };
  const signUp = await page.request.post(`/${copy.locale}/api/auth/sign-up`, {
    headers,
    data: { name: `S4 Learner ${copy.locale}`, email, password },
  });
  expect(signUp.status()).toBe(200);

  const messagesResponse = await page.request.get('/s2-test-fixtures/mail');
  expect(messagesResponse.ok()).toBe(true);
  const messages = (await messagesResponse.json()) as Array<{ recipient: string; text: string }>;
  const verification = messages.find((message) => message.recipient === email);
  expect(verification).toBeTruthy();
  const verificationUrl = /https?:\/\/[^\s]+/.exec(verification?.text ?? '')?.[0];
  expect(verificationUrl).toBeTruthy();
  const verified = await page.request.get(verificationUrl ?? '');
  expect(verified.status()).toBe(200);

  const signIn = await page.request.post(`/${copy.locale}/api/auth/sign-in`, {
    headers,
    data: { email, password },
  });
  expect(signIn.status()).toBe(200);
  expect((await page.request.get(`/${copy.locale}/api/certificates`)).status()).toBe(200);
}

async function completeFinalTest(page: Page, copy: CertificateCopy) {
  const sessionResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === `/${copy.locale}/api/assessments/${finalAssessmentId}/sessions`,
  );
  await gotoDomReady(page, copy.finalTestPath);
  expect((await sessionResponse).status()).toBe(200);
  await expect(page.getByRole('heading', { name: copy.finalTitle })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(80);
  for (const [index, question] of s3FinalTestQuestions.entries()) {
    const optionId = index < 16 ? question.correctOptionId : question.incorrectOptionIds[0];
    await page.locator(`input[name="answer-${question.id}"][value="${optionId}"]`).check();
  }
  await page.getByRole('button', { name: copy.finalSubmit }).click();
  await expect(page.getByRole('region', { name: copy.resultHeading }).getByRole('status')).toHaveText(copy.finalScore);
}

async function expectNoSeriousAccessibilityViolations(page: Page) {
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

test.beforeEach(async ({ page }) => {
  await clearFixture(page);
});

test('certificate endpoints reject anonymous issuance and revocation and missing write origin', async ({ page }) => {
  const list = await page.request.get('/en/api/certificates');
  expect(list.status()).toBe(401);

  const sameOrigin = await page.request.post(`/en/api/certificates/${s3QuizFixture.bookId}`, {
    headers: { origin, 'content-type': 'application/json' },
    data: { issueLocale: 'en', displayName: 'Anonymous', publicNameConsent: false },
  });
  expect(sameOrigin.status()).toBe(401);

  const noOrigin = await page.request.post(`/en/api/certificates/${s3QuizFixture.bookId}`, {
    headers: { 'content-type': 'application/json' },
    data: { issueLocale: 'en', displayName: 'Anonymous', publicNameConsent: false },
  });
  expect(noOrigin.status()).toBe(403);

  const anonymousRevoke = await page.request.post('/en/api/certificates/00000000-0000-4000-8000-000000000001/revoke', {
    headers: { origin, 'content-type': 'application/json' },
    data: { reason: 'Anonymous request' },
  });
  expect(anonymousRevoke.status()).toBe(401);
  const revokeWithoutOrigin = await page.request.post(
    '/en/api/certificates/00000000-0000-4000-8000-000000000001/revoke',
    { data: { reason: 'Missing origin' } },
  );
  expect(revokeWithoutOrigin.status()).toBe(403);

  const unknown = await page.request.get('/en/api/certificates/verify/not-a-code');
  expect(unknown.status()).toBe(404);
});

test('public certificate verification applies its address limit and returns Retry-After', async ({ page }) => {
  const routeBudget = APPLICATION_RATE_LIMIT_BUDGETS['GET /api/certificates/verify/[code]'];
  const unknownCode = 'A'.repeat(43);
  const responses = [];

  for (let requestNumber = 0; requestNumber <= routeBudget.maxRequests; requestNumber += 1) {
    responses.push(await page.request.get(`/en/api/certificates/verify/${unknownCode}`));
  }

  expect(responses.slice(0, routeBudget.maxRequests).map((response) => response.status())).toEqual(
    Array.from({ length: routeBudget.maxRequests }, () => 404),
  );
  const blocked = responses.at(-1);
  expect(blocked?.status()).toBe(429);
  const retryAfter = Number(blocked?.headers()['retry-after']);
  expect(retryAfter).toBeGreaterThan(0);
  expect(retryAfter).toBeLessThanOrEqual(routeBudget.windowSeconds);
  expect(blocked?.headers()['cache-control']).toBe('no-store');
  expect(blocked?.headers()['referrer-policy']).toBe('no-referrer');
});

for (const copy of copies) {
  test(`${copy.locale} eligible learner receives a private-by-default certificate with a revocable link`, async ({
    page,
    browser,
  }) => {
    await createVerifiedAccount(page, copy);
    const displayName = `Certificate Learner ${copy.locale}`;

    await gotoDomReady(page, copy.lessonPath);
    await page.getByRole('button', { name: copy.markComplete }).click();
    await expect(page.getByRole('status').filter({ hasText: copy.completionSaved })).toHaveText(copy.completionSaved);

    await completeFinalTest(page, copy);
    await expect(page.getByRole('heading', { name: copy.issueTitle })).toBeVisible();
    const issueLocale = page.getByLabel(copy.issueLocale);
    await expect(issueLocale).toHaveValue(copy.locale);
    await issueLocale.selectOption(copy.issueLocaleValue);
    await page.getByLabel(copy.issueName).fill(`Certificate Learner ${copy.locale}`);
    const consent = page.getByLabel(copy.publicNameConsent);
    if (copy.locale === 'en') await consent.check();
    else {
      await expect(consent).not.toBeChecked();
      await consent.check();
    }

    await page.getByRole('button', { name: copy.issueAction }).click();
    await expect(page.getByRole('status').filter({ hasText: copy.issued })).toHaveText(copy.issued, {
      timeout: 30_000,
    });
    const firstLink = await page.getByRole('link', { name: copy.openVerification }).getAttribute('href');
    expect(firstLink).toBeTruthy();
    const firstCode = firstLink?.split('/').at(-1) ?? '';
    expect(firstCode).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const verifyResponse = await page.request.get(`/${copy.locale}/api/certificates/verify/${firstCode}`);
    expect(verifyResponse.status()).toBe(200);
    expect(verifyResponse.headers()['cache-control']).toBe('no-store');
    expect(verifyResponse.headers()['referrer-policy']).toBe('no-referrer');
    const verification = (await verifyResponse.json()) as Record<string, unknown>;
    expect(Object.keys(verification).sort()).toEqual(['bookSlug', 'displayName', 'issueLocale', 'issuedAt', 'status']);
    expect(verification).toMatchObject({
      bookSlug: 's1-fixture-book',
      issueLocale: copy.issueLocaleValue,
      status: 'valid',
    });
    expect(verification.displayName).toBe(displayName);
    expect(JSON.stringify(verification)).not.toMatch(
      /userId|certificateId|contentVersion|verificationCodeDigest|finalTestAttempt/,
    );

    const svgResponse = await page.request.get(
      `/${copy.locale}/api/certificates/${(await certificateIdFromList(page, copy)).certificateId}/download`,
    );
    expect(svgResponse.status()).toBe(200);
    expect(svgResponse.headers()['content-type']).toContain('image/svg+xml');
    expect(svgResponse.headers()['cache-control']).toBe('no-store');
    expect(svgResponse.headers()['referrer-policy']).toBe('no-referrer');
    expect(svgResponse.headers()['content-security-policy']).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    expect(svgResponse.headers()['x-content-type-options']).toBe('nosniff');
    const svg = await svgResponse.text();
    expect(svg).toContain(
      copy.issueLocaleValue === 'en' ? copy.downloadDisclaimerEnglish : copy.downloadDisclaimerVietnamese,
    );
    expect(svg).not.toMatch(/<script\b|\bon\w+\s*=|href\s*=|xlink:href/i);
    expect(svg).toContain(displayName);

    const publicPageResponse = await gotoDomReady(page, `/${copy.locale}/verify/${firstCode}`);
    expect(publicPageResponse?.status()).toBe(200);
    expect(publicPageResponse?.headers()['cache-control']).toBe('no-store');
    expect(publicPageResponse?.headers()['referrer-policy']).toBe('no-referrer');
    await expect(page.getByRole('heading', { name: copy.verificationTitle })).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(copy.valid);
    await expect(page.locator('dl').getByText(copy.issueLocaleLabel, { exact: true })).toBeVisible();
    await expectNoSeriousAccessibilityViolations(page);

    {
      const certificateId = (await certificateIdFromList(page, copy)).certificateId;
      const shareLocales = ['en', 'vi'] as const;
      for (const locale of shareLocales) {
        const localeVerification = await page.request.get(`/${locale}/api/certificates/verify/${firstCode}`);
        expect(localeVerification.status()).toBe(200);
        expect(await localeVerification.json()).toMatchObject({
          displayName,
          status: 'valid',
        });
        const sharePreview = await page.request.get(`/${locale}/verify/${firstCode}`);
        expect(sharePreview.status()).toBe(200);
        expect(await sharePreview.text()).toContain(displayName);
      }

      const consentPath = `/${copy.locale}/api/certificates/${certificateId}/consent/withdraw`;
      const missingOrigin = await page.request.post(consentPath, { data: {} });
      expect(missingOrigin.status()).toBe(403);
      await gotoDomReady(page, copy.accountCertificatesPath);
      await page.getByRole('button', { name: copy.withdrawPublicNameConsent }).click();
      await expect(page.getByText(copy.withdrawPublicNameExplanation)).toBeVisible();
      await page.getByRole('button', { name: copy.confirmWithdrawPublicNameConsent }).click();
      await expect(page.getByRole('status').filter({ hasText: copy.publicNameConsentWithdrawn })).toHaveText(
        copy.publicNameConsentWithdrawn,
      );
      const withdraw = await page.request.post(consentPath, {
        data: {},
        headers: { origin: new URL(page.url()).origin },
      });
      expect(withdraw.status()).toBe(200);
      expect(await withdraw.json()).toEqual({
        certificateId,
        publicNameConsent: false,
        status: 'valid',
        changed: false,
      });

      const retry = await page.request.post(consentPath, {
        data: {},
        headers: { origin: new URL(page.url()).origin },
      });
      expect(retry.status()).toBe(200);
      expect(await retry.json()).toEqual({
        certificateId,
        publicNameConsent: false,
        status: 'valid',
        changed: false,
      });

      for (const locale of shareLocales) {
        const localeVerification = await page.request.get(`/${locale}/api/certificates/verify/${firstCode}`);
        expect(localeVerification.status()).toBe(200);
        const publicDto = (await localeVerification.json()) as Record<string, unknown>;
        expect(publicDto).toMatchObject({ status: 'valid', issueLocale: copy.issueLocaleValue });
        expect(publicDto).not.toHaveProperty('displayName');
        const sharePreview = await page.request.get(`/${locale}/verify/${firstCode}`);
        expect(sharePreview.status()).toBe(200);
        const previewHtml = await sharePreview.text();
        const localeCopy = copies.find((candidate) => candidate.locale === locale);
        expect(localeCopy).toBeDefined();
        expect(previewHtml).not.toContain(displayName);
        expect(previewHtml).toContain(localeCopy!.valid);
      }

      const withdrawnSvg = await page.request.get(`/${copy.locale}/api/certificates/${certificateId}/download`);
      expect(withdrawnSvg.status()).toBe(200);
      expect(await withdrawnSvg.text()).not.toContain(displayName);
    }

    await gotoDomReady(page, copy.accountCertificatesPath);
    await expect(page.getByRole('heading', { name: copy.accountCertificatesTitle })).toBeVisible();
    await expect(page.getByRole('heading', { name: copy.listTitle })).toBeVisible();
    const listed = await page.request.get(`/${copy.locale}/api/certificates`);
    expect(listed.status()).toBe(200);
    const certificateRows = (await listed.json()) as Array<Record<string, unknown>>;
    expect(certificateRows).toHaveLength(1);
    expect(Object.keys(certificateRows[0] ?? {}).sort()).toEqual([
      'bookSlug',
      'certificateId',
      'displayNameSnapshot',
      'issueLocale',
      'issuedAt',
      'publicNameConsent',
      'status',
    ]);
    expect(JSON.stringify(certificateRows)).not.toContain(firstCode);
    await expectNoSeriousAccessibilityViolations(page);

    await page.getByRole('button', { name: copy.refreshShareLink }).click();
    await expect(page.getByRole('status').filter({ hasText: copy.shareLinkRefreshed })).toHaveText(
      copy.shareLinkRefreshed,
    );
    const refreshedLink = await page.getByRole('link', { name: copy.openVerification }).getAttribute('href');
    expect(refreshedLink).toBeTruthy();
    const refreshedCode = refreshedLink?.split('/').at(-1) ?? '';
    expect(refreshedCode).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(refreshedCode).not.toBe(firstCode);
    expect((await page.request.get(`/${copy.locale}/api/certificates/verify/${firstCode}`)).status()).toBe(404);
    expect((await page.request.get(`/${copy.locale}/api/certificates/verify/${refreshedCode}`)).status()).toBe(200);

    const idempotent = await page.request.post(`/${copy.locale}/api/certificates/${s3QuizFixture.bookId}`, {
      headers: { origin, 'content-type': 'application/json' },
      data: {
        issueLocale: copy.issueLocaleValue,
        displayName: 'Different retry name',
        publicNameConsent: false,
      },
    });
    expect(idempotent.status()).toBe(200);
    expect(await idempotent.json()).toMatchObject({ eligible: true, alreadyIssued: true, verificationCode: null });

    const certificateId = (await certificateIdFromList(page, copy)).certificateId;
    const anonymousToCertificate = await page.request.post(`/${copy.locale}/api/certificates/${certificateId}/revoke`, {
      headers: { origin, 'content-type': 'application/json' },
      data: { reason: 'Learner cannot revoke certificates' },
    });
    expect(anonymousToCertificate.status()).toBe(403);
    const invalidReason = await page.request.post(`/${copy.locale}/api/certificates/${certificateId}/revoke`, {
      headers: { origin, 'content-type': 'application/json' },
      data: { reason: '   ' },
    });
    expect(invalidReason.status()).toBe(400);

    const otherContext = await browser.newContext({ baseURL: origin });
    const otherPage = await otherContext.newPage();
    try {
      await createVerifiedAccountThroughAuthRoutes(otherPage, copy);
      const crossUser = await otherPage.request.post(`/${copy.locale}/api/certificates/${certificateId}/revoke`, {
        headers: { origin, 'content-type': 'application/json' },
        data: { reason: 'Cross-user attempt' },
      });
      expect(crossUser.status()).toBe(403);
    } finally {
      await otherContext.close();
    }

    const grant = await page.request.post('/s2-test-fixtures/certificate-admin/grant');
    expect(grant.status()).toBe(200);
    expect(await grant.json()).toMatchObject({ granted: true });
    const revokePath = `/${copy.locale}/api/certificates/${certificateId}/revoke`;
    const reason = 'Confirmed certificate policy violation';
    const revoke = await page.request.post(revokePath, {
      headers: { origin, 'content-type': 'application/json' },
      data: { reason },
    });
    expect(revoke.status()).toBe(200);
    expect(await revoke.json()).toEqual({ certificateId, status: 'revoked', changed: true });

    const replay = await page.request.post(revokePath, {
      headers: { origin, 'content-type': 'application/json' },
      data: { reason: 'Different retry reason' },
    });
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toEqual({ certificateId, status: 'revoked', changed: false });

    const revokedVerification = await page.request.get(`/${copy.locale}/api/certificates/verify/${refreshedCode}`);
    expect(revokedVerification.status()).toBe(200);
    const revokedDto = (await revokedVerification.json()) as Record<string, unknown>;
    expect(revokedDto).toMatchObject({ status: 'revoked', issueLocale: copy.issueLocaleValue });
    expect(revokedDto).not.toHaveProperty('revokedBy');
    expect(revokedDto).not.toHaveProperty('revocationReason');

    await gotoDomReady(page, `/${copy.locale}/verify/${refreshedCode}`);
    await expect(page.getByRole('status')).toHaveText(copy.revoked);
  });
}

async function certificateIdFromList(page: Page, copy: CertificateCopy): Promise<{ certificateId: string }> {
  const response = await page.request.get(`/${copy.locale}/api/certificates`);
  expect(response.status()).toBe(200);
  const rows = (await response.json()) as Array<{ certificateId: string }>;
  expect(rows).toHaveLength(1);
  return { certificateId: rows[0]!.certificateId };
}
