import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

type Locale = 'en' | 'vi';

type AuthCopy = {
  locale: Locale;
  heading: string;
  signUpPath: string;
  signInPath: string;
  verificationPath: string;
  resetRequestPath: string;
  email: string;
  name: string;
  password: string;
  newPassword: string;
  confirmPassword: string;
  createAccount: string;
  signIn: string;
  resendVerification: string;
  requestReset: string;
  savePassword: string;
  verifyPending: string;
  emailNotVerified: string;
  resendStatus: string;
  verificationResult: string;
  verificationError: string;
  signedIn: string;
  resetGeneric: string;
  passwordReset: string;
  verificationSubject: string;
  resetSubject: string;
  publicSignIn: string;
  linkSignUp: string;
  githubButton: string;
  githubUnavailable: string;
  githubFailed: string;
};

const copies: AuthCopy[] = [
  {
    locale: 'en',
    heading: 'Create your account',
    signUpPath: '/en/account/sign-up',
    signInPath: '/en/account/sign-in',
    verificationPath: '/en/account/verification',
    resetRequestPath: '/en/account/request-password-reset',
    email: 'Email address',
    name: 'Name',
    password: 'Password',
    newPassword: 'New password',
    confirmPassword: 'Confirm new password',
    createAccount: 'Create account',
    signIn: 'Sign in',
    resendVerification: 'Resend verification email',
    requestReset: 'Send reset instructions',
    savePassword: 'Save new password',
    verifyPending: 'Check your email to verify your account.',
    emailNotVerified: 'Verify your email before signing in.',
    resendStatus: 'If this account needs verification, an email will be sent.',
    verificationResult: 'Your email is verified. You can sign in now.',
    verificationError: 'This verification link is invalid, expired, or already used. Request a new one.',
    signedIn: 'You are signed in.',
    resetGeneric: 'If an account matches that email, reset instructions will be sent.',
    passwordReset: 'Your password was reset. Sign in with your new password.',
    verificationSubject: 'Verify your email address',
    resetSubject: 'Reset your password',
    publicSignIn: 'Sign in',
    linkSignUp: 'Create an account',
    githubButton: 'Continue with GitHub',
    githubUnavailable: 'GitHub sign-in is unavailable here. Use email and password instead.',
    githubFailed: 'GitHub sign-in did not finish. Please try again or use email and password.',
  },
  {
    locale: 'vi',
    heading: 'Tạo tài khoản',
    signUpPath: '/vi/account/sign-up',
    signInPath: '/vi/account/sign-in',
    verificationPath: '/vi/account/verification',
    resetRequestPath: '/vi/account/request-password-reset',
    email: 'Địa chỉ email',
    name: 'Tên',
    password: 'Mật khẩu',
    newPassword: 'Mật khẩu mới',
    confirmPassword: 'Xác nhận mật khẩu mới',
    createAccount: 'Tạo tài khoản',
    signIn: 'Đăng nhập',
    resendVerification: 'Gửi lại email xác minh',
    requestReset: 'Gửi hướng dẫn đặt lại',
    savePassword: 'Lưu mật khẩu mới',
    verifyPending: 'Hãy kiểm tra email để xác minh tài khoản.',
    emailNotVerified: 'Hãy xác minh email trước khi đăng nhập.',
    resendStatus: 'Nếu tài khoản cần xác minh, email sẽ được gửi.',
    verificationResult: 'Email đã được xác minh. Bạn có thể đăng nhập.',
    verificationError: 'Liên kết xác minh không hợp lệ, đã hết hạn hoặc đã dùng. Hãy yêu cầu liên kết mới.',
    signedIn: 'Bạn đã đăng nhập.',
    resetGeneric: 'Nếu email khớp với tài khoản, hướng dẫn đặt lại sẽ được gửi.',
    passwordReset: 'Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.',
    verificationSubject: 'Xác minh địa chỉ email',
    resetSubject: 'Đặt lại mật khẩu',
    publicSignIn: 'Đăng nhập',
    linkSignUp: 'Tạo tài khoản',
    githubButton: 'Tiếp tục bằng GitHub',
    githubUnavailable: 'Đăng nhập bằng GitHub hiện không khả dụng. Hãy dùng email và mật khẩu.',
    githubFailed: 'Không thể hoàn tất đăng nhập bằng GitHub. Hãy thử lại hoặc dùng email và mật khẩu.',
  },
];

type CapturedEmail = { recipient: string; subject: string; text: string };

const origin = 'http://127.0.0.1:3210';
const initialPassword = 'Synthetic-S2-Password-123!';
const replacementPassword = 'Synthetic-S2-Password-456!';
const accountPageDiagnostics = new WeakMap<Page, { browserErrors: string[]; failedAssets: string[] }>();

test.beforeEach(({ page }) => {
  const diagnostic = { browserErrors: [] as string[], failedAssets: [] as string[] };
  accountPageDiagnostics.set(page, diagnostic);
  page.on('pageerror', (error) =>
    diagnostic.browserErrors.push(error.message.replace(/token=[^&\s]+/g, 'token=[redacted]')),
  );
  page.on('console', (message) => {
    if (message.type() === 'error')
      diagnostic.browserErrors.push(message.text().replace(/token=[^&\s]+/g, 'token=[redacted]'));
  });
  page.on('requestfailed', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/_next/static/')) diagnostic.failedAssets.push(url.pathname);
  });
});

async function clearFixture(page: import('@playwright/test').Page): Promise<void> {
  await page.request.post('/s2-test-fixtures/mail/clear');
  await page.request.post('/s2-test-fixtures/rate-limits/clear');
}

async function gotoDomReady(page: Page, url: string) {
  // The fixture uses Next dev; deferred dev-tool and chunk requests can hold the load event
  // after the route document is ready. Each flow below waits for its own semantic UI state.
  return page.goto(url, { waitUntil: 'domcontentloaded' });
}

async function readyAccountButton(page: Page, accessibleName: string) {
  const button = page.getByRole('button', { name: accessibleName });
  // Account forms keep submit disabled until their localized client form hydrates. A Next dev
  // Fast Refresh can occasionally leave a rendered route without its client chunk; reload once
  // and require hydration again rather than proceeding with a disabled form.
  try {
    await expect(button).toBeEnabled({ timeout: 12_000 });
  } catch (error) {
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(button).toBeEnabled({ timeout: 18_000 });
    } catch (retryError) {
      const hydrationState = await page.evaluate(() => {
        const flight = (window as typeof window & { __next_f?: unknown[] }).__next_f;
        return {
          path: location.pathname,
          readyState: document.readyState,
          scripts: [...document.scripts].map((script) => new URL(script.src, location.href).pathname).filter(Boolean),
          nextFlightEntries: flight?.length ?? 0,
          mainWidth: document.querySelector('main')?.getBoundingClientRect().width ?? null,
        };
      });
      console.error('ACCOUNT_PAGE_HYDRATION_DIAGNOSTIC', {
        hydrationState,
        browserErrors: accountPageDiagnostics.get(page)?.browserErrors,
        failedAssets: accountPageDiagnostics.get(page)?.failedAssets,
        initialWaitError: error instanceof Error ? error.message : String(error),
      });
      throw retryError;
    }
  }
  return button;
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await browser.newPage();
  try {
    for (const copy of copies) {
      await gotoDomReady(page, copy.signUpPath);
      await readyAccountButton(page, copy.createAccount);
    }
  } finally {
    await page.close();
  }
});

async function expectNoSeriousAccessibilityViolations(page: Page) {
  const main = page.getByRole('main');
  await main.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)),
    );
  });
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations
      .filter((violation) => ['critical', 'serious'].includes(violation.impact ?? ''))
      .map((violation) => `${violation.id}: ${violation.help}`),
  ).toEqual([]);
}

function verificationCallbackPath(email: CapturedEmail): string | undefined {
  const callbackURL = new URL(messageURL(email)).searchParams.get('callbackURL');
  if (!callbackURL) return undefined;
  const parsedCallbackURL = new URL(callbackURL);
  return `${parsedCallbackURL.pathname}${parsedCallbackURL.search}`;
}

async function capturedEmails(page: import('@playwright/test').Page): Promise<CapturedEmail[]> {
  const response = await page.request.get('/s2-test-fixtures/mail');
  expect(response.ok()).toBe(true);
  return (await response.json()) as CapturedEmail[];
}

function messageURL(email: CapturedEmail): string {
  const url = /https?:\/\/[^\s]+/.exec(email.text)?.[0];
  expect(url).toBeTruthy();
  return url ?? '';
}

for (const copy of copies) {
  test(`${copy.locale} GitHub callback errors show a localized recovery message`, async ({ page }) => {
    await gotoDomReady(page, `${copy.signInPath}?error=oauth_failed`);
    await expect(page.locator('#account-form-message')).toHaveText(copy.githubFailed, { timeout: 5_000 });
  });

  test(`${copy.locale} configured GitHub entry uses localized safe callbacks`, async ({ page }) => {
    let initiationBody: Record<string, unknown> | undefined;
    await page.route(`${origin}/api/auth/sign-in/social`, async (route) => {
      initiationBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          url: 'https://github.com/login/oauth/authorize?client_id=synthetic-fixture',
          redirect: true,
        }),
      });
    });
    await page.route('https://github.com/login/oauth/authorize**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<main>Synthetic GitHub authorization endpoint</main>',
      }),
    );

    await gotoDomReady(page, `/${copy.locale}/s2-test-fixtures/github-entry`);
    await (await readyAccountButton(page, copy.githubButton)).click();
    await expect(page.getByText('Synthetic GitHub authorization endpoint')).toBeVisible();
    expect(initiationBody).toEqual({
      provider: 'github',
      callbackURL: `${origin}/${copy.locale}/account/profile`,
      errorCallbackURL: `${origin}/${copy.locale}/account/sign-in?error=oauth_failed`,
      disableRedirect: true,
    });
  });

  test(`${copy.locale} account page explains that unavailable GitHub sign-in is not offered`, async ({ page }) => {
    for (const path of [copy.signInPath, copy.signUpPath]) {
      await gotoDomReady(page, path);
      await expect(page.getByText(copy.githubUnavailable)).toBeVisible();
      await expect(page.getByRole('button', { name: /github/i })).toHaveCount(0);
    }

    const directInitiation = await page.request.post('/api/auth/sign-in/social', {
      headers: { origin },
      data: { provider: 'github', callbackURL: `/${copy.locale}/account/profile`, disableRedirect: true },
    });
    expect(directInitiation.status()).toBe(404);
    expect(directInitiation.headers().location).toBeUndefined();
  });

  test(`${copy.locale} verification callback errors do not claim success`, async ({ page }) => {
    await gotoDomReady(page, `${copy.verificationPath}?email_verified=true&error=TOKEN_EXPIRED`);
    await expect(page.locator('#account-form-message')).toHaveText(copy.verificationError);
  });

  test(`${copy.locale} account entry respects reduced motion`, async ({ page }) => {
    await gotoDomReady(page, `/${copy.locale}/account/sign-up`);
    await expect(page.locator('.account-card')).toHaveCSS('animation-name', 'account-arrive');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.account-card')).toHaveCSS('animation-name', 'none');
  });

  test(`${copy.locale} public bookshelf and book overview expose localized sign-in`, async ({ page }) => {
    await gotoDomReady(page, `/${copy.locale}`);
    const bookshelfLink = page.getByRole('link', { name: copy.publicSignIn });
    await expect(bookshelfLink).toHaveAttribute('href', `/${copy.locale}/account/sign-in`);

    await gotoDomReady(page, `/${copy.locale}/books/s1-fixture-book`);
    const overviewLink = page.getByRole('link', { name: copy.publicSignIn });
    await expect(overviewLink).toHaveAttribute('href', `/${copy.locale}/account/sign-in`);
  });

  test(`${copy.locale} sign-up, verification, sign-in, resend, and password reset use saved locale`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await clearFixture(page);
    const email = `s2-${copy.locale}-${randomUUID()}@example.test`;
    const unknownEmail = `missing-${copy.locale}-${randomUUID()}@example.test`;

    await gotoDomReady(page, copy.signUpPath);
    await expect(page.getByRole('heading', { name: copy.heading })).toBeVisible();
    const createAccountButton = await readyAccountButton(page, copy.createAccount);
    await page.getByLabel(copy.name).fill('Synthetic Learner');
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await createAccountButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.verifyPending, { timeout: 30_000 });
    const initialVerification = await capturedEmails(page);
    expect(initialVerification).toHaveLength(1);
    expect(initialVerification[0]).toMatchObject({ recipient: email, subject: copy.verificationSubject });
    expect(verificationCallbackPath(initialVerification[0])).toBe(
      `/${copy.locale}/account/verification?email_verified=true`,
    );

    await gotoDomReady(page, copy.signInPath);
    await expect(page.getByRole('link', { name: copy.linkSignUp })).toHaveAttribute(
      'href',
      `/${copy.locale}/account/sign-up`,
    );
    const unverifiedSignInButton = await readyAccountButton(page, copy.signIn);
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await unverifiedSignInButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.emailNotVerified);

    const signInVerification = await capturedEmails(page);
    expect(signInVerification).toHaveLength(2);
    expect(signInVerification[1]).toMatchObject({ recipient: email, subject: copy.verificationSubject });
    expect(verificationCallbackPath(signInVerification[1])).toBe(
      `/${copy.locale}/account/verification?email_verified=true`,
    );

    await gotoDomReady(page, copy.verificationPath);
    const resendButton = await readyAccountButton(page, copy.resendVerification);
    await page.getByLabel(copy.email).fill(email);
    await resendButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.resendStatus);
    await expect.poll(async () => (await capturedEmails(page)).length).toBe(3);
    const resentVerification = await capturedEmails(page);
    expect(resentVerification).toHaveLength(3);
    expect(resentVerification[2]).toMatchObject({ recipient: email, subject: copy.verificationSubject });
    expect(verificationCallbackPath(resentVerification[2])).toBe(
      `/${copy.locale}/account/verification?email_verified=true`,
    );

    await gotoDomReady(page, messageURL(resentVerification[2]));
    await expect(page.locator('#account-form-message')).toHaveText(copy.verificationResult);

    await gotoDomReady(page, copy.signInPath);
    const verifiedSignInButton = await readyAccountButton(page, copy.signIn);
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await verifiedSignInButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.signedIn);

    await gotoDomReady(page, copy.resetRequestPath);
    const resetRequestButton = await readyAccountButton(page, copy.requestReset);
    await page.getByLabel(copy.email).fill(email);
    await resetRequestButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.resetGeneric);

    const resetMessages = await capturedEmails(page);
    expect(resetMessages).toHaveLength(4);
    const resetMessage = resetMessages.find(({ subject }) => subject === copy.resetSubject);
    expect(resetMessage).toMatchObject({ recipient: email, subject: copy.resetSubject });

    await page.getByLabel(copy.email).fill(unknownEmail);
    await page.getByRole('button', { name: copy.requestReset }).click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.resetGeneric);
    expect(await capturedEmails(page)).toHaveLength(4);

    await gotoDomReady(page, messageURL(resetMessage!));
    await expect(page).toHaveURL(new RegExp(`${copy.locale}/account/reset-password\\?token=`));
    const savePasswordButton = await readyAccountButton(page, copy.savePassword);
    await page.getByLabel(copy.newPassword, { exact: true }).fill(replacementPassword);
    await page.getByLabel(copy.confirmPassword, { exact: true }).fill(replacementPassword);
    await savePasswordButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.passwordReset);

    await gotoDomReady(page, copy.signInPath);
    const replacementSignInButton = await readyAccountButton(page, copy.signIn);
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(replacementPassword);
    await replacementSignInButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.signedIn);
  });
}

test('overlapping EN and VI sign-ups keep their route locale despite conflicting locale headers', async ({ page }) => {
  await clearFixture(page);
  const englishEmail = `overlap-en-${randomUUID()}@example.test`;
  const vietnameseEmail = `overlap-vi-${randomUUID()}@example.test`;
  const headers = { origin, 'content-type': 'application/json' };

  const [englishResponse, vietnameseResponse] = await Promise.all([
    page.request.post('/en/api/auth/sign-up', {
      headers: { ...headers, 'accept-language': 'vi', 'x-locale': 'vi' },
      data: { name: 'English Synthetic Learner', email: englishEmail, password: initialPassword },
    }),
    page.request.post('/vi/api/auth/sign-up', {
      headers: { ...headers, 'accept-language': 'en', 'x-locale': 'en' },
      data: { name: 'Vietnamese Synthetic Learner', email: vietnameseEmail, password: initialPassword },
    }),
  ]);
  expect(englishResponse.status()).toBe(200);
  expect(vietnameseResponse.status()).toBe(200);
  expect(new URL(englishResponse.url()).port).toBe('3210');
  expect(new URL(vietnameseResponse.url()).port).toBe('3210');

  await expect.poll(async () => (await capturedEmails(page)).length).toBe(2);
  const messages = await capturedEmails(page);
  expect(messages.find(({ recipient }) => recipient === englishEmail)?.subject).toBe('Verify your email address');
  expect(messages.find(({ recipient }) => recipient === vietnameseEmail)?.subject).toBe('Xác minh địa chỉ email');
});

test('pre-hydration sign-up submits by POST and never puts credentials in the URL', async ({ page }) => {
  const email = `pre-hydration-${randomUUID()}@example.test`;
  await page.route('**/_next/static/**/*.js', (route) => route.abort());
  await page.route('**/vi/account/sign-up', async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({ status: 405, body: 'Method Not Allowed' });
      return;
    }
    await route.continue();
  });
  await gotoDomReady(page, '/vi/account/sign-up');
  await expect(page.getByRole('button', { name: 'Tạo tài khoản' })).toBeDisabled();
  await expect(page.locator('.account-form')).toHaveAttribute('method', 'post');
  await page.getByLabel('Tên').fill('Synthetic Learner');
  await page.getByLabel('Địa chỉ email').fill(email);
  await page.getByLabel('Mật khẩu').fill(initialPassword);

  const nativePost = page.waitForRequest((request) => request.method() === 'POST');
  await page.locator('.account-form').evaluate((form) => (form as HTMLFormElement).submit());
  const request = await nativePost;
  expect(new URL(request.url()).pathname).toBe('/vi/account/sign-up');
  expect(request.url()).not.toContain(encodeURIComponent(email));
  expect(request.url()).not.toContain(encodeURIComponent(initialPassword));
  const postBody = new URLSearchParams(request.postData() ?? '');
  expect(postBody.get('email')).toBe(email);
  expect(postBody.get('password')).toBe(initialPassword);
});

test('unlocalized direct signup defaults to English and ignores client preferredLocale fields', async ({ page }) => {
  await clearFixture(page);
  const email = `direct-${randomUUID()}@example.test`;
  const response = await page.request.post('/api/auth/sign-up/email', {
    headers: { origin, 'content-type': 'application/json', 'accept-language': 'vi', 'x-locale': 'vi' },
    data: { name: 'Direct Synthetic Learner', email, password: initialPassword },
  });
  expect(response.status()).toBe(200);
  await expect.poll(async () => (await capturedEmails(page)).length).toBe(1);
  expect((await capturedEmails(page))[0]).toMatchObject({ recipient: email, subject: 'Verify your email address' });

  const forgedAddress = `forged-${randomUUID()}@example.test`;
  const forgedPreference = await page.request.post('/api/auth/sign-up/email', {
    headers: { origin, 'content-type': 'application/json' },
    data: {
      name: 'Forged Synthetic Learner',
      email: forgedAddress,
      password: initialPassword,
      preferredLocale: 'vi',
    },
  });
  expect(forgedPreference.status()).toBe(200);
  const forgedAccount = await page.request.get(`/s2-test-fixtures/accounts?email=${encodeURIComponent(forgedAddress)}`);
  expect(await forgedAccount.json()).toEqual({ exists: true, preferredLocale: 'en' });
  const messages = await capturedEmails(page);
  expect(messages).toHaveLength(2);
  expect(messages[1]).toMatchObject({ recipient: forgedAddress, subject: 'Verify your email address' });
});

test('localized signup rejects non-JSON and cross-origin requests before account creation', async ({ page }) => {
  await clearFixture(page);
  const email = `csrf-${randomUUID()}@example.test`;
  const signupData = { name: 'CSRF Synthetic Learner', email, password: initialPassword };

  const textPlain = await page.request.post('/en/api/auth/sign-up', {
    headers: { origin: 'https://attacker.example', 'content-type': 'text/plain' },
    data: JSON.stringify(signupData),
  });
  expect(textPlain.status()).toBe(415);

  const crossOrigin = await page.request.post('/en/api/auth/sign-up', {
    headers: { origin: 'https://attacker.example', 'content-type': 'application/json' },
    data: signupData,
  });
  expect(crossOrigin.status()).toBe(403);

  const missingOrigin = await page.request.post('/en/api/auth/sign-up', {
    headers: { 'content-type': 'application/json' },
    data: signupData,
  });
  expect(missingOrigin.status()).toBe(403);

  const accountCheck = await page.request.get(`/s2-test-fixtures/accounts?email=${encodeURIComponent(email)}`);
  expect(await accountCheck.json()).toEqual({ exists: false });
  expect(await capturedEmails(page)).toHaveLength(0);

  const sameOrigin = await page.request.post('/en/api/auth/sign-up', {
    headers: { origin, 'content-type': 'application/json' },
    data: signupData,
  });
  expect(new URL(sameOrigin.url()).port).toBe('3210');
  expect(sameOrigin.status()).toBe(200);
  expect(await capturedEmails(page)).toHaveLength(1);
});

test('localized sign-up bridge still enforces the Better Auth HTTP path limit', async ({ page }) => {
  await clearFixture(page);
  const responses = await Promise.all(
    Array.from({ length: 6 }, (_, index) =>
      page.request.post('/en/api/auth/sign-up', {
        headers: { origin, 'content-type': 'application/json' },
        data: {
          name: 'Rate Limit Synthetic Learner',
          email: `rate-${index}-${randomUUID()}@example.test`,
          password: initialPassword,
        },
      }),
    ),
  );
  const statuses = responses.map((response) => response.status());
  expect(statuses.filter((status) => status === 200)).toHaveLength(5);
  expect(statuses.filter((status) => status === 429)).toHaveLength(1);
});

const profileProgressCopy = {
  en: {
    profileTitle: 'Account profile',
    displayName: 'Display name',
    preferredLocale: 'Preferred language for account email',
    saveLocale: 'Save language preference',
    localeSaved: 'Your preferred language was saved.',
    signOut: 'Sign out',
    accountProgress: 'Account progress',
    markComplete: 'Mark lesson complete',
    incomplete: 'This lesson is not complete on your account.',
    saved: 'This lesson was saved to your account.',
    completed: 'This lesson is complete on your account.',
    otherResetSubject: 'Đặt lại mật khẩu',
    transferTitle: 'Move your learning progress',
    importFromDevice: 'Import this device’s progress',
    importedSummary: 'Import complete: 1 new, 0 already complete, 0 unavailable.',
    exportButton: 'Download account export',
    exported: 'Your account export was downloaded.',
  },
  vi: {
    profileTitle: 'Hồ sơ tài khoản',
    displayName: 'Tên hiển thị',
    preferredLocale: 'Ngôn ngữ ưu tiên cho email tài khoản',
    saveLocale: 'Lưu ngôn ngữ ưu tiên',
    localeSaved: 'Đã lưu ngôn ngữ ưu tiên.',
    signOut: 'Đăng xuất',
    accountProgress: 'Tiến độ tài khoản',
    markComplete: 'Đánh dấu bài học đã hoàn thành',
    incomplete: 'Bài học này chưa hoàn thành trong tài khoản.',
    saved: 'Đã lưu bài học vào tài khoản.',
    completed: 'Bài học này đã hoàn thành trong tài khoản.',
    otherResetSubject: 'Reset your password',
    transferTitle: 'Chuyển tiến độ học tập',
    importFromDevice: 'Nhập tiến độ từ thiết bị này',
    importedSummary: 'Đã nhập: 1 bài mới, 0 bài đã hoàn thành, 0 bài không khả dụng.',
    exportButton: 'Tải bản xuất dữ liệu tài khoản',
    exported: 'Đã tải bản xuất dữ liệu tài khoản.',
  },
} as const;

for (const copy of copies) {
  test(`${copy.locale} profile locale and server completion persist across locales and sessions`, async ({ page }) => {
    test.setTimeout(90_000);
    await clearFixture(page);
    const email = `profile-progress-${copy.locale}-${randomUUID()}@example.test`;
    const bookId = 's1-fixture-book-id';
    const lessonId = '01-guest-progress';
    const lessonPath = `/${copy.locale}/books/s1-fixture-book/lessons/${lessonId}`;
    const progressQuery = `/api/progress?bookId=${encodeURIComponent(bookId)}&lessonId=${encodeURIComponent(lessonId)}`;
    const progressWrite = `/api/progress/${lessonId}`;
    const headers = { origin, 'content-type': 'application/json' };
    const progressWriteUrl = new URL(progressWrite, origin).toString();
    const anonymousWrite = await page.request.put(progressWriteUrl, {
      headers,
      data: JSON.stringify({ bookId, lessonId }),
    });
    expect(anonymousWrite.status()).toBe(401);
    const crossOriginWrite = await page.request.put(progressWriteUrl, {
      headers: { ...headers, origin: 'https://attacker.example' },
      data: JSON.stringify({ bookId, lessonId }),
    });
    expect(crossOriginWrite.status()).toBe(403);
    const missingOriginWrite = await page.request.put(progressWriteUrl, {
      headers: { 'content-type': 'application/json' },
      data: JSON.stringify({ bookId, lessonId }),
    });
    expect(missingOriginWrite.status()).toBe(403);
    const nonJsonWrite = await page.request.put(progressWriteUrl, {
      headers: { origin, 'content-type': 'text/plain' },
      data: JSON.stringify({ bookId, lessonId }),
    });
    expect(nonJsonWrite.status()).toBe(403);

    await gotoDomReady(page, copy.signUpPath);
    const createAccountButton = await readyAccountButton(page, copy.createAccount);
    await page.getByLabel(copy.name).fill('Synthetic Profile Learner');
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await createAccountButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.verifyPending);
    const verificationEmail = (await capturedEmails(page))[0];
    expect(verificationEmail).toBeTruthy();
    await gotoDomReady(page, messageURL(verificationEmail!));
    await expect(page.locator('#account-form-message')).toHaveText(copy.verificationResult);

    await gotoDomReady(page, copy.signInPath);
    const signInButton = await readyAccountButton(page, copy.signIn);
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await signInButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.signedIn);

    const account = profileProgressCopy[copy.locale];
    await gotoDomReady(page, `/${copy.locale}/account/profile`);
    await expect(page.getByRole('heading', { name: account.profileTitle })).toBeVisible();
    await expect(page.getByText('Synthetic Profile Learner', { exact: true })).toBeVisible();
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    const savedLocale = copy.locale === 'en' ? 'vi' : 'en';
    const saveLocaleButton = page.getByRole('button', { name: account.saveLocale });
    await expect(saveLocaleButton).toBeEnabled();
    await page.getByLabel(account.preferredLocale).selectOption(savedLocale);
    const profileSave = page.waitForResponse(
      (response) => response.url().endsWith('/api/account/profile') && response.request().method() === 'PATCH',
    );
    await saveLocaleButton.click();
    const savedProfileResponse = await profileSave;
    expect(savedProfileResponse.status()).toBe(200);
    const savedProfile = (await savedProfileResponse.json()) as Record<string, unknown>;
    expect(savedProfile).toEqual({
      name: 'Synthetic Profile Learner',
      email,
      preferredLocale: savedLocale,
    });
    expect(Object.keys(savedProfile).sort()).toEqual(['email', 'name', 'preferredLocale']);
    await expect(page.getByRole('status').filter({ hasText: account.localeSaved })).toHaveText(account.localeSaved);

    await gotoDomReady(page, copy.resetRequestPath);
    const resetRequestButton = await readyAccountButton(page, copy.requestReset);
    await page.getByLabel(copy.email).fill(email);
    await resetRequestButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.resetGeneric);
    await expect.poll(async () => (await capturedEmails(page)).length).toBe(2);
    expect((await capturedEmails(page))[1]).toMatchObject({ subject: account.otherResetSubject });

    const initialStatus = await page.request.get(progressQuery);
    expect(initialStatus.status()).toBe(200);
    expect(await initialStatus.json()).toEqual({ lessonId, status: 'incomplete', completedAt: null });

    const forgedWrite = await page.request.put(progressWrite, {
      headers,
      data: JSON.stringify({
        bookId,
        lessonId,
        userId: 'forged-user-id',
        contentRevisionHash: 'f'.repeat(64),
      }),
    });
    expect(forgedWrite.status()).toBe(400);
    const forgedRead = await page.request.get(`${progressQuery}&contentRevisionHash=${'f'.repeat(64)}`);
    expect(forgedRead.status()).toBe(400);

    await gotoDomReady(page, lessonPath);
    await expect(page.getByRole('heading', { name: account.accountProgress })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: account.incomplete })).toHaveText(account.incomplete);
    await page.getByRole('button', { name: account.markComplete }).click();
    await expect(page.getByRole('status').filter({ hasText: account.saved })).toHaveText(account.saved);
    const completedStatus = await page.request.get(progressQuery);
    expect(await completedStatus.json()).toMatchObject({ lessonId, status: 'complete' });

    await gotoDomReady(page, `/${copy.locale}/account/profile`);
    const signOutButton = page.getByRole('button', { name: account.signOut });
    await expect(signOutButton).toBeEnabled();
    await signOutButton.click();
    await expect(page).toHaveURL(new RegExp(`/${copy.locale}/account/sign-in`));
    const returningSignInButton = await readyAccountButton(page, copy.signIn);
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await returningSignInButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.signedIn);

    const otherLocale = copy.locale === 'en' ? 'vi' : 'en';
    await gotoDomReady(page, `/${otherLocale}/books/s1-fixture-book/lessons/${lessonId}`);
    const otherLocaleCompleted =
      otherLocale === 'en' ? profileProgressCopy.en.completed : profileProgressCopy.vi.completed;
    await expect(page.getByRole('status').filter({ hasText: otherLocaleCompleted })).toHaveText(otherLocaleCompleted);
  });

  test(`${copy.locale} imports device progress and exports only the signed-in account`, async ({ page }) => {
    test.setTimeout(60_000);
    await clearFixture(page);
    const email = `transfer-${copy.locale}-${randomUUID()}@example.test`;
    const lessonId = '01-guest-progress';
    const guestProgress = { version: 1, completedLessons: [{ bookId: 's1-fixture-book-id', lessonId }] };

    const anonymousExport = await page.request.get('/api/account/export');
    expect(anonymousExport.status()).toBe(401);
    const anonymousImport = await page.request.post('/api/progress/import', {
      headers: { origin, 'content-type': 'application/json', 'idempotency-key': randomUUID() },
      data: guestProgress,
    });
    expect(anonymousImport.status()).toBe(401);
    const crossOriginImport = await page.request.post('/api/progress/import', {
      headers: {
        origin: 'https://attacker.example',
        'content-type': 'application/json',
        'idempotency-key': randomUUID(),
      },
      data: guestProgress,
    });
    expect(crossOriginImport.status()).toBe(403);
    const missingOriginImport = await page.request.post('/api/progress/import', {
      headers: { 'content-type': 'application/json', 'idempotency-key': randomUUID() },
      data: guestProgress,
    });
    expect(missingOriginImport.status()).toBe(403);
    const nonJsonImport = await page.request.post('/api/progress/import', {
      headers: { origin, 'content-type': 'text/plain', 'idempotency-key': randomUUID() },
      data: JSON.stringify(guestProgress),
    });
    expect(nonJsonImport.status()).toBe(403);

    await gotoDomReady(page, copy.signUpPath);
    const createAccount = await readyAccountButton(page, copy.createAccount);
    await page.getByLabel(copy.name).fill('Synthetic Transfer Learner');
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await createAccount.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.verifyPending);
    await expect.poll(async () => (await capturedEmails(page)).length).toBe(1);
    const verification = (await capturedEmails(page)).find((message) => message.recipient === email);
    if (!verification) throw new Error('The synthetic transfer verification email was not captured.');
    await gotoDomReady(page, messageURL(verification));
    await expect(page.locator('#account-form-message')).toHaveText(copy.verificationResult);
    await gotoDomReady(page, copy.signInPath);
    const signInButton = await readyAccountButton(page, copy.signIn);
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await signInButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.signedIn);

    await page.evaluate((progress) => {
      localStorage.setItem('bluv:guest-progress:v1', JSON.stringify(progress));
    }, guestProgress);
    await gotoDomReady(page, `/${copy.locale}/account/profile`);
    const account = profileProgressCopy[copy.locale];
    await expect(page.getByRole('heading', { name: account.transferTitle })).toBeVisible();
    const importRequestPromise = page.waitForRequest(
      (request) => new URL(request.url()).pathname === '/api/progress/import' && request.method() === 'POST',
    );
    await page.getByRole('button', { name: account.importFromDevice }).click();
    const importRequest = await importRequestPromise;
    const idempotencyKey = importRequest.headers()['idempotency-key'];
    expect(idempotencyKey).toMatch(/^[A-Za-z0-9._~-]{1,128}$/);
    expect(importRequest.postDataJSON()).toEqual(guestProgress);
    expect(importRequest.postData()).not.toContain('userId');
    expect(importRequest.postData()).not.toContain('contentRevisionHash');
    await expect(page.getByRole('status').filter({ hasText: account.importedSummary })).toHaveText(
      account.importedSummary,
    );
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('bluv:guest-progress:v1')))
      .toBe(JSON.stringify(guestProgress));

    const replay = await page.request.post('/api/progress/import', {
      headers: { origin, 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
      data: guestProgress,
    });
    expect(replay.status()).toBe(200);
    const summary = { acceptedCount: 1, alreadyCompleteCount: 0, rejectedCount: 0 };
    expect(await replay.json()).toEqual(summary);
    const conflict = await page.request.post('/api/progress/import', {
      headers: { origin, 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
      data: { version: 1, completedLessons: [] },
    });
    expect(conflict.status()).toBe(409);
    const unavailablePairs = await page.request.post('/api/progress/import', {
      headers: { origin, 'content-type': 'application/json', 'idempotency-key': randomUUID() },
      data: {
        version: 1,
        completedLessons: [
          { bookId: 's1-fixture-book-id', lessonId },
          { bookId: 'database-draft-id', lessonId: '02-draft-only' },
          { bookId: 'unknown-book', lessonId: '03-unknown' },
        ],
      },
    });
    expect(unavailablePairs.status()).toBe(200);
    const unavailableSummary = await unavailablePairs.json();
    expect(unavailableSummary).toEqual({ acceptedCount: 0, alreadyCompleteCount: 1, rejectedCount: 2 });
    expect(JSON.stringify(unavailableSummary)).not.toContain('database-draft');
    expect(JSON.stringify(unavailableSummary)).not.toContain('03-unknown');

    const exportResponse = await page.request.get('/api/account/export');
    expect(exportResponse.status()).toBe(200);
    expect(exportResponse.headers()['cache-control']).toContain('no-store');
    expect(exportResponse.headers()['content-disposition']).toContain('bluv-account-export.json');
    const exported = (await exportResponse.json()) as Record<string, unknown>;
    expect(exported).toEqual({
      profile: { name: 'Synthetic Transfer Learner', email, preferredLocale: copy.locale },
      completedLessons: [
        {
          lessonId,
          contentRevisionHash: expect.stringMatching(/^[a-f0-9]{64}$/),
          completedAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      ],
    });
    expect(JSON.stringify(exported)).not.toContain('userId');
    expect(JSON.stringify(exported)).not.toContain('idempotencyKey');

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: account.exportButton }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('bluv-account-export.json');
    await expect(page.getByRole('status').filter({ hasText: account.exported })).toHaveText(account.exported);
  });
}

const progressRateLimitCopies = [
  {
    locale: 'en',
    markComplete: 'Mark lesson complete',
    incomplete: 'This lesson is not complete on your account.',
    rateLimited: 'Account progress is temporarily rate limited. Try again in 17 seconds.',
    rateLimitedFallback: 'Account progress is temporarily rate limited. Try again soon.',
    rateLimitedRetryTemplate: 'Account progress is temporarily rate limited. Try again in {seconds} seconds.',
    networkError: 'Account progress could not be confirmed or saved. Try again; reading remains available.',
  },
  {
    locale: 'vi',
    markComplete: 'Đánh dấu bài học đã hoàn thành',
    incomplete: 'Bài học này chưa hoàn thành trong tài khoản.',
    rateLimited: 'Tiến độ tài khoản đang bị giới hạn tạm thời. Hãy thử lại sau 17 giây.',
    rateLimitedFallback: 'Tiến độ tài khoản đang bị giới hạn tạm thời. Hãy thử lại sau.',
    rateLimitedRetryTemplate: 'Tiến độ tài khoản đang bị giới hạn tạm thời. Hãy thử lại sau {seconds} giây.',
    networkError: 'Không thể xác nhận hoặc lưu tiến độ tài khoản. Hãy thử lại; bạn vẫn có thể tiếp tục đọc.',
  },
] as const;

type ProgressRateLimitCopy = (typeof progressRateLimitCopies)[number];
type ProgressOperation = 'GET' | 'PUT';

async function stubProgress429(
  page: import('@playwright/test').Page,
  operation: ProgressOperation,
  retryAfter?: string,
): Promise<void> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (retryAfter !== undefined) headers['retry-after'] = retryAfter;
  const limitedResponse = {
    status: 429,
    headers,
    body: JSON.stringify({ error: 'rate_limited' }),
  };

  if (operation === 'GET') {
    await page.route(/\/api\/progress\?/, (route) => route.fulfill(limitedResponse));
    return;
  }

  await page.route(/\/api\/progress\?/, (route) =>
    route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ lessonId: '01-guest-progress', status: 'incomplete', completedAt: null }),
    }),
  );
  await page.route(/\/api\/progress\/01-guest-progress$/, (route) => route.fulfill(limitedResponse));
}

async function showProgressOperationStatus(
  page: import('@playwright/test').Page,
  copy: ProgressRateLimitCopy,
  operation: ProgressOperation,
  expectedStatus: string | RegExp,
): Promise<string | null> {
  await gotoDomReady(page, '/' + copy.locale + '/books/s1-fixture-book/lessons/01-guest-progress');
  if (operation === 'PUT') {
    await expect(page.getByRole('status').filter({ hasText: copy.incomplete })).toHaveText(copy.incomplete);
    await page.getByRole('button', { name: copy.markComplete }).click();
  }
  const status = page.getByRole('status').filter({ hasText: expectedStatus });
  await expect(status).toHaveText(expectedStatus);
  return status.textContent();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function retrySecondsPattern(template: string): RegExp {
  const token = '{seconds}';
  const index = template.indexOf(token);
  if (index < 0) throw new Error('The localized retry template must contain the seconds token.');
  const prefix = escapeRegExp(template.slice(0, index));
  const suffix = escapeRegExp(template.slice(index + token.length));
  return new RegExp(`^${prefix}\\d+${suffix}$`);
}

async function stubProgressNetworkFailure(
  page: import('@playwright/test').Page,
  operation: ProgressOperation,
): Promise<void> {
  if (operation === 'GET') {
    await page.route(/\/api\/progress\?/, (route) => route.abort());
    return;
  }

  await page.route(/\/api\/progress\?/, (route) =>
    route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ lessonId: '01-guest-progress', status: 'incomplete', completedAt: null }),
    }),
  );
  await page.route(/\/api\/progress\/01-guest-progress$/, (route) => route.abort());
}

for (const copy of progressRateLimitCopies) {
  test(copy.locale + ' progress GET 429 shows localized retry timing', async ({ page }) => {
    await page.route(/\/api\/progress\?/, (route) =>
      route.fulfill({
        status: 429,
        headers: { 'content-type': 'application/json', 'retry-after': '17' },
        body: JSON.stringify({ error: 'rate_limited' }),
      }),
    );

    await gotoDomReady(page, '/' + copy.locale + '/books/s1-fixture-book/lessons/01-guest-progress');
    await expect(page.getByRole('status').filter({ hasText: copy.rateLimited })).toHaveText(copy.rateLimited);
  });

  test(copy.locale + ' progress PUT 429 shows localized retry timing', async ({ page }) => {
    await page.route(/\/api\/progress\?/, (route) =>
      route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lessonId: '01-guest-progress', status: 'incomplete', completedAt: null }),
      }),
    );
    await page.route(/\/api\/progress\/01-guest-progress$/, (route) =>
      route.fulfill({
        status: 429,
        headers: { 'content-type': 'application/json', 'retry-after': '17' },
        body: JSON.stringify({ error: 'rate_limited' }),
      }),
    );

    await gotoDomReady(page, '/' + copy.locale + '/books/s1-fixture-book/lessons/01-guest-progress');
    await expect(page.getByRole('status').filter({ hasText: copy.incomplete })).toHaveText(copy.incomplete);
    await page.getByRole('button', { name: copy.markComplete }).click();
    await expect(page.getByRole('status').filter({ hasText: copy.rateLimited })).toHaveText(copy.rateLimited);
  });
}

for (const copy of progressRateLimitCopies) {
  for (const operation of ['GET', 'PUT'] as const) {
    test(copy.locale + ' progress ' + operation + ' 429 parses HTTP-date Retry-After', async ({ page }) => {
      const httpDateRetryAfter = new Date(Date.now() + 65_000).toUTCString();
      await stubProgress429(page, operation, httpDateRetryAfter);
      const status = await showProgressOperationStatus(
        page,
        copy,
        operation,
        retrySecondsPattern(copy.rateLimitedRetryTemplate),
      );
      const displayedSeconds = Number(/(\d+)/.exec(status ?? '')?.[1]);
      const remainingSeconds = Math.ceil((Date.parse(httpDateRetryAfter) - Date.now()) / 1_000);
      expect(displayedSeconds).toBeGreaterThanOrEqual(remainingSeconds);
      expect(displayedSeconds).toBeLessThanOrEqual(remainingSeconds + 2);
    });

    for (const fallback of [
      { name: 'missing', retryAfter: undefined },
      { name: 'invalid', retryAfter: 'not-a-date' },
    ] as const) {
      test(
        copy.locale + ' progress ' + operation + ' 429 uses fallback for ' + fallback.name + ' Retry-After',
        async ({ page }) => {
          await stubProgress429(page, operation, fallback.retryAfter);
          await showProgressOperationStatus(page, copy, operation, copy.rateLimitedFallback);
        },
      );
    }

    test(
      copy.locale + ' progress ' + operation + ' network failure shows localized generic feedback',
      async ({ page }) => {
        await stubProgressNetworkFailure(page, operation);
        await showProgressOperationStatus(page, copy, operation, copy.networkError);
      },
    );
  }
}

test('two authenticated accounts cannot read or change each other profile or progress', async ({ page }) => {
  test.setTimeout(120_000);
  await clearFixture(page);
  const englishCopy = (() => {
    const copy = copies.find((candidate) => candidate.locale === 'en');
    if (!copy) throw new Error('The English account fixture is required.');
    return copy;
  })();

  const accountA = {
    email: 's2-isolation-a-' + randomUUID() + '@example.test',
    name: 'Synthetic Account A',
  };
  const accountB = {
    email: 's2-isolation-b-' + randomUUID() + '@example.test',
    name: 'Synthetic Account B',
  };

  async function signUpVerifyAndSignIn(account: { email: string; name: string }) {
    await gotoDomReady(page, englishCopy.signUpPath);
    const createAccountButton = await readyAccountButton(page, englishCopy.createAccount);
    await page.getByLabel(englishCopy.name).fill(account.name);
    await page.getByLabel(englishCopy.email).fill(account.email);
    await page.getByLabel(englishCopy.password).fill(initialPassword);
    await createAccountButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(englishCopy.verifyPending, { timeout: 30_000 });

    const verificationEmail = (await capturedEmails(page)).find((email) => email.recipient === account.email);
    if (!verificationEmail) throw new Error('The synthetic verification email was not captured.');
    await gotoDomReady(page, messageURL(verificationEmail));
    await expect(page.locator('#account-form-message')).toHaveText(englishCopy.verificationResult);

    await gotoDomReady(page, englishCopy.signInPath);
    const signInButton = await readyAccountButton(page, englishCopy.signIn);
    await page.getByLabel(englishCopy.email).fill(account.email);
    await page.getByLabel(englishCopy.password).fill(initialPassword);
    await signInButton.click();
    await expect(page.locator('#account-form-message')).toHaveText(englishCopy.signedIn);
  }

  const bookId = 's1-fixture-book-id';
  const lessonId = '01-guest-progress';
  const progressQuery =
    '/api/progress?bookId=' + encodeURIComponent(bookId) + '&lessonId=' + encodeURIComponent(lessonId);
  const progressWrite = '/api/progress/' + lessonId;
  const headers = { origin, 'content-type': 'application/json' };

  const anonymousExport = await page.request.get('/api/account/export');
  expect(anonymousExport.status()).toBe(401);
  const anonymousImport = await page.request.post('/api/progress/import', {
    headers: { origin, 'content-type': 'application/json', 'idempotency-key': randomUUID() },
    data: { version: 1, completedLessons: [] },
  });
  expect(anonymousImport.status()).toBe(401);

  await signUpVerifyAndSignIn(accountA);
  await gotoDomReady(page, '/en/account/profile');
  const accountALocaleSave = page.waitForResponse(
    (response) => response.url().endsWith('/api/account/profile') && response.request().method() === 'PATCH',
  );
  await page.getByLabel(profileProgressCopy.en.preferredLocale).selectOption('vi');
  await page.getByRole('button', { name: profileProgressCopy.en.saveLocale }).click();
  expect((await accountALocaleSave).status()).toBe(200);

  const accountACompletion = await page.request.put(progressWrite, {
    headers,
    data: { bookId, lessonId },
  });
  expect(accountACompletion.status()).toBe(200);
  expect(await (await page.request.get(progressQuery)).json()).toMatchObject({ lessonId, status: 'complete' });

  await page.getByRole('button', { name: profileProgressCopy.en.signOut }).click();
  await expect(page).toHaveURL(/\/en\/account\/sign-in$/);
  await signUpVerifyAndSignIn(accountB);

  await gotoDomReady(page, '/en/account/profile?userId=' + encodeURIComponent(accountA.email));
  await expect(page.getByText(accountB.name, { exact: true })).toBeVisible();
  await expect(page.getByText(accountB.email, { exact: true })).toBeVisible();
  await expect(page.getByText(accountA.email, { exact: true })).toHaveCount(0);
  await expect(page.getByLabel(profileProgressCopy.en.preferredLocale)).toHaveValue('en');
  const accountBExport = await page.request.get('/api/account/export');
  expect(await accountBExport.json()).toEqual({
    profile: { name: accountB.name, email: accountB.email, preferredLocale: 'en' },
    completedLessons: [],
  });

  const forgedProfileUpdate = await page.request.patch('/api/account/profile', {
    headers,
    data: { preferredLocale: 'vi', userId: accountA.email },
  });
  expect(forgedProfileUpdate.status()).toBe(400);
  await expect(page.getByLabel(profileProgressCopy.en.preferredLocale)).toHaveValue('en');

  const forgedProgressRead = await page.request.get(progressQuery + '&userId=' + encodeURIComponent(accountA.email));
  expect(forgedProgressRead.status()).toBe(400);
  expect(await (await page.request.get(progressQuery)).json()).toEqual({
    lessonId,
    status: 'incomplete',
    completedAt: null,
  });

  const forgedProgressWrite = await page.request.put(progressWrite, {
    headers,
    data: { bookId, lessonId, userId: accountA.email },
  });
  expect(forgedProgressWrite.status()).toBe(400);
  expect(await (await page.request.get(progressQuery)).json()).toEqual({
    lessonId,
    status: 'incomplete',
    completedAt: null,
  });

  await page.getByRole('button', { name: profileProgressCopy.en.signOut }).click();
  await expect(page).toHaveURL(/\/en\/account\/sign-in$/);
  await gotoDomReady(page, englishCopy.signInPath);
  const accountASignInButton = await readyAccountButton(page, englishCopy.signIn);
  await page.getByLabel(englishCopy.email).fill(accountA.email);
  await page.getByLabel(englishCopy.password).fill(initialPassword);
  await accountASignInButton.click();
  await expect(page.locator('#account-form-message')).toHaveText(englishCopy.signedIn);

  await gotoDomReady(page, '/en/account/profile');
  await expect(page.getByText(accountA.email, { exact: true })).toBeVisible();
  await expect(page.getByLabel(profileProgressCopy.en.preferredLocale)).toHaveValue('vi');
  expect(await (await page.request.get(progressQuery)).json()).toMatchObject({ lessonId, status: 'complete' });
  const accountAExport = await page.request.get('/api/account/export');
  expect(await accountAExport.json()).toMatchObject({
    profile: { name: accountA.name, email: accountA.email, preferredLocale: 'vi' },
    completedLessons: [{ lessonId, contentRevisionHash: expect.stringMatching(/^[a-f0-9]{64}$/) }],
  });
});

test('forged export and deletion target IDs cannot disclose or change another account', async ({ browser, page }) => {
  test.setTimeout(120_000);
  await clearFixture(page);

  const secondContext = await browser.newContext({ baseURL: origin });
  const secondPage = await secondContext.newPage();
  const accountA = {
    email: 's2-export-delete-a-' + randomUUID() + '@example.test',
    name: 'Synthetic Export Delete A',
    locale: 'en' as const,
  };
  const accountB = {
    email: 's2-export-delete-b-' + randomUUID() + '@example.test',
    name: 'Synthetic Export Delete B',
    locale: 'vi' as const,
  };
  const headers = { origin, 'content-type': 'application/json' };
  const bookId = 's1-fixture-book-id';
  const lessonId = '01-guest-progress';

  async function signUpVerifyAndSignIn(targetPage: Page, account: { email: string; name: string; locale: Locale }) {
    const signUp = await targetPage.request.post(`/${account.locale}/api/auth/sign-up`, {
      headers,
      data: { name: account.name, email: account.email, password: initialPassword },
    });
    expect(signUp.status()).toBe(200);

    const verificationEmail = (await capturedEmails(targetPage)).find((message) => message.recipient === account.email);
    if (!verificationEmail) throw new Error('The synthetic account verification email was not captured.');
    await gotoDomReady(targetPage, messageURL(verificationEmail));

    const signIn = await targetPage.request.post(`/${account.locale}/api/auth/sign-in`, {
      headers,
      data: { email: account.email, password: initialPassword },
    });
    expect(signIn.status()).toBe(200);
  }

  try {
    await signUpVerifyAndSignIn(page, accountA);
    await signUpVerifyAndSignIn(secondPage, accountB);

    const accountBProfile = await secondPage.request.patch('/api/account/profile', {
      headers,
      data: { preferredLocale: 'vi' },
    });
    expect(accountBProfile.status()).toBe(200);
    expect(await accountBProfile.json()).toMatchObject({
      name: accountB.name,
      email: accountB.email,
      preferredLocale: 'vi',
    });

    const accountBCompletion = await secondPage.request.put(`/api/progress/${lessonId}`, {
      headers,
      data: { bookId, lessonId },
    });
    expect(accountBCompletion.status()).toBe(200);

    const accountAExportBefore = await page.request.get('/api/account/export');
    expect(accountAExportBefore.status()).toBe(200);
    const accountAExport = await accountAExportBefore.json();
    expect(accountAExport).toEqual({
      profile: { name: accountA.name, email: accountA.email, preferredLocale: 'en' },
      completedLessons: [],
    });

    const accountBExportBefore = await secondPage.request.get('/api/account/export');
    expect(accountBExportBefore.status()).toBe(200);
    const accountBExport = await accountBExportBefore.json();
    expect(accountBExport).toMatchObject({
      profile: { name: accountB.name, email: accountB.email, preferredLocale: 'vi' },
      completedLessons: [{ lessonId }],
    });

    const forgedExport = await page.request.get(`/api/account/export?userId=${encodeURIComponent(accountB.email)}`);
    expect(forgedExport.status()).toBe(200);
    const forgedExportBody = await forgedExport.text();
    expect(JSON.parse(forgedExportBody)).toEqual(accountAExport);
    expect(forgedExportBody).not.toContain(accountB.email);
    expect(forgedExportBody).not.toContain(accountB.name);

    const forgedDeletion = await page.request.post('/api/account/deletion', {
      headers,
      data: { confirmation: true, userId: accountB.email },
    });
    expect(forgedDeletion.status()).toBe(400);
    expect(await forgedDeletion.json()).toEqual({ error: 'deletion_confirmation_required' });

    const forgedDeletionQuerySelector = await page.request.post(
      `/api/account/deletion?userId=${encodeURIComponent(accountB.email)}`,
      { headers, data: { confirmation: true } },
    );
    expect(forgedDeletionQuerySelector.status()).toBe(200);
    expect(await forgedDeletionQuerySelector.json()).toMatchObject({ status: 'scheduled' });

    const accountAExportAfter = await page.request.get('/api/account/export');
    expect(accountAExportAfter.status()).toBe(401);

    const accountBExportAfter = await secondPage.request.get('/api/account/export');
    expect(accountBExportAfter.status()).toBe(200);
    expect(await accountBExportAfter.json()).toEqual(accountBExport);
    const accountBProgressAfter = await secondPage.request.get(
      `/api/progress?bookId=${encodeURIComponent(bookId)}&lessonId=${encodeURIComponent(lessonId)}`,
    );
    expect(accountBProgressAfter.status()).toBe(200);
    expect(await accountBProgressAfter.json()).toMatchObject({ lessonId, status: 'complete' });
  } finally {
    await secondContext.close();
  }
});

const accountDeletionCopies = [
  {
    locale: 'en',
    email: 'Email address',
    password: 'Password',
    signIn: 'Sign in',
    signedIn: 'You are signed in.',
    requestDeletion: 'Request account deletion',
    deletionConfirm: 'I understand that my account will be disabled and scheduled for deletion.',
    confirmDeletion: 'Confirm account deletion',
    deletionScheduled: 'Your account is scheduled for deletion.',
    deletionSubject: 'Account deletion requested',
    cancelHeading: 'Cancel account deletion?',
    cancelDeletion: 'Cancel deletion and keep my account',
    deletionCancelled: 'Your account deletion was cancelled. Sign in to continue.',
  },
  {
    locale: 'vi',
    email: 'Địa chỉ email',
    password: 'Mật khẩu',
    signIn: 'Đăng nhập',
    signedIn: 'Bạn đã đăng nhập.',
    requestDeletion: 'Yêu cầu xóa tài khoản',
    deletionConfirm: 'Tôi hiểu tài khoản sẽ bị vô hiệu hóa và được lên lịch xóa.',
    confirmDeletion: 'Xác nhận xóa tài khoản',
    deletionScheduled: 'Tài khoản của bạn đã được lên lịch xóa.',
    deletionSubject: 'Yêu cầu xóa tài khoản',
    cancelHeading: 'Hủy yêu cầu xóa tài khoản?',
    cancelDeletion: 'Hủy xóa và giữ tài khoản của tôi',
    deletionCancelled: 'Đã hủy yêu cầu xóa tài khoản. Hãy đăng nhập để tiếp tục.',
  },
] as const;

for (const copy of accountDeletionCopies) {
  test(`${copy.locale} account deletion is confirmed, GET is inert, and proof cancellation is single-use`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await clearFixture(page);
    const email = `delete-${copy.locale}-${randomUUID()}@example.test`;
    const headers = { origin, 'content-type': 'application/json' };

    // The localized auth E2E cases exercise the full sign-up UI. Create this account through its
    // same-origin JSON route so Next dev Fast Refresh cannot clear fields while testing deletion.
    const signupResponse = await page.request.post(`/${copy.locale}/api/auth/sign-up`, {
      headers,
      data: { name: 'Synthetic Deletion Learner', email, password: initialPassword },
    });
    expect(signupResponse.status()).toBe(200);
    const verificationEmail = (await capturedEmails(page)).find((message) => message.recipient === email);
    if (!verificationEmail) throw new Error('The synthetic deletion-account verification email was not captured.');
    await gotoDomReady(page, messageURL(verificationEmail));
    await expect(page).toHaveURL(new RegExp(`/${copy.locale}/account/verification\\?email_verified=true`));

    const signInResponse = await page.request.post(`/${copy.locale}/api/auth/sign-in`, {
      headers,
      data: { email, password: initialPassword },
    });
    expect(signInResponse.status()).toBe(200);
    await gotoDomReady(page, `/${copy.locale}/account/profile`);
    await expect(page.getByRole('button', { name: copy.requestDeletion })).toBeVisible();
    await expectNoSeriousAccessibilityViolations(page);

    await page.getByRole('button', { name: copy.requestDeletion }).click();
    const confirm = page.getByRole('button', { name: copy.confirmDeletion });
    await expect(confirm).toBeDisabled();
    await page.getByRole('checkbox', { name: copy.deletionConfirm }).check();
    const deletionResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/account/deletion') && response.request().method() === 'POST',
    );
    await confirm.click();
    expect((await deletionResponse).status()).toBe(200);
    await expect(page.getByRole('status').filter({ hasText: copy.deletionScheduled })).toHaveText(
      copy.deletionScheduled,
    );

    const deletionEmails = await capturedEmails(page);
    expect(deletionEmails).toHaveLength(2);
    const deletionEmail = deletionEmails[1];
    expect(deletionEmail).toMatchObject({ recipient: email, subject: copy.deletionSubject });
    const cancellationURL = messageURL(deletionEmail);
    const cancellationLink = new URL(cancellationURL);
    expect(cancellationLink.pathname).toBe(`/${copy.locale}/account/deletion/cancel`);
    expect(cancellationLink.searchParams.has('proof')).toBe(false);
    expect(cancellationLink.hash).toMatch(/^#proof=[A-Za-z0-9_-]{43}$/);
    const proof = cancellationLink.hash.slice('#proof='.length);

    const confirmationNavigation = page.waitForRequest(
      (request) =>
        request.resourceType() === 'document' &&
        new URL(request.url()).pathname === `/${copy.locale}/account/deletion/cancel`,
    );
    await gotoDomReady(page, cancellationURL);
    const documentRequest = await confirmationNavigation;
    expect(documentRequest.url()).not.toContain(proof);
    await expect(page).toHaveURL(`${origin}/${copy.locale}/account/deletion/cancel`);
    await expect(page.getByRole('heading', { name: copy.cancelHeading })).toBeVisible();
    await expectNoSeriousAccessibilityViolations(page);

    const blockedSignIn = await page.request.post(`/${copy.locale}/api/auth/sign-in`, {
      headers,
      data: { email, password: initialPassword },
    });
    expect(blockedSignIn.status()).toBe(403);
    expect(
      (await blockedSignIn.headersArray()).filter((header) => header.name.toLowerCase() === 'set-cookie'),
    ).toHaveLength(0);
    expect((await page.request.get('/api/account/export')).status()).toBe(401);

    const cancellationRequest = page.waitForRequest(
      (request) => request.url().endsWith('/api/account/deletion/cancel') && request.method() === 'POST',
    );
    const cancellationResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/account/deletion/cancel') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: copy.cancelDeletion }).click();
    const postedCancellation = await cancellationRequest;
    expect(postedCancellation.url()).not.toContain(proof);
    expect(postedCancellation.postDataJSON()).toEqual({ proof });
    expect((await cancellationResponse).status()).toBe(200);
    await expect(page.getByRole('status').filter({ hasText: copy.deletionCancelled })).toHaveText(
      copy.deletionCancelled,
    );
    expect((await page.request.get('/api/account/export')).status()).toBe(401);

    const replay = await page.request.post('/api/account/deletion/cancel', { headers, data: { proof } });
    expect(replay.status()).toBe(409);

    await gotoDomReady(page, `/${copy.locale}/account/sign-in`);
    await page.getByLabel(copy.email).fill(email);
    await page.getByLabel(copy.password).fill(initialPassword);
    await (await readyAccountButton(page, copy.signIn)).click();
    await expect(page.locator('#account-form-message')).toHaveText(copy.signedIn);
    expect((await page.request.get('/api/account/export')).status()).toBe(200);
  });
}
