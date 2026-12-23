import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const fixtureBaseURL = 'http://127.0.0.1:3101';
const emptyBaseURL = 'http://127.0.0.1:3100';
const overviewPath = '/books/e2e-sample-book';
const lessonPath = '/books/e2e-sample-book/lessons/01-introduction';
const answerSentinels = [
  'S0_LESSON_QUIZ_CORRECT_SENTINEL',
  'S0_LESSON_QUIZ_EXPLANATION_SENTINEL',
  'S0_FINAL_TEST_CORRECT_SENTINEL',
  'S0_FINAL_TEST_EXPLANATION_SENTINEL',
];

test('favicon is served as a static icon without requiring a document nonce', async ({ request }) => {
  const response = await request.get('http://127.0.0.1:3100/favicon.ico');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/^image\/.*icon/i);
  const icon = await response.body();
  expect(icon.length).toBeGreaterThan(22);
  expect(icon.readUInt16LE(0)).toBe(0);
  expect(icon.readUInt16LE(2)).toBe(1);
  expect(icon.readUInt16LE(4)).toBe(1);
});

async function openFixtureLesson(page: Page, locale: 'en' | 'vi') {
  await page.goto(`${fixtureBaseURL}/${locale}`);
  const bookLink = page.getByRole('link', { name: 'Temporary reader fixture' });
  await expect(bookLink).toHaveAttribute('href', `/${locale}${overviewPath}`);
  await expect(bookLink.locator('xpath=ancestor::article')).toHaveCSS('border-top-color', 'rgb(119, 135, 130)');
  if (locale === 'vi') await expect(page.getByText('Sách này hiện chỉ có bằng tiếng Anh.')).toBeVisible();
  await bookLink.click();
  await expect(page).toHaveURL(`${fixtureBaseURL}/${locale}${overviewPath}`);
  const startLesson = page.getByRole('link', {
    name:
      locale === 'en' ? 'Start lesson: Read a short handbook lesson' : 'Bắt đầu bài học: Read a short handbook lesson',
    exact: true,
  });
  await expect(startLesson).toBeVisible();
  await startLesson.click();
  await expect(page).toHaveURL(`${fixtureBaseURL}/${locale}${lessonPath}`);
  await expect(page).toHaveTitle('Read a short handbook lesson');
  await expect(
    page.getByRole('button', {
      name: locale === 'en' ? 'Mark lesson complete' : 'Đánh dấu bài học đã hoàn thành',
    }),
  ).toBeEnabled();
  await page.locator('article').evaluate(async (article) => {
    await Promise.all(
      article.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)),
    );
  });
}

async function tabTo(page: Page, target: Locator, maxTabs = 8) {
  for (let index = 0; index < maxTabs; index += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

test('root redirects to the English empty bookshelf and locale chrome is accessible', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'accept-language': 'vi-VN,vi;q=0.9,en;q=0.8' });
  await page.context().addCookies([{ name: 'NEXT_LOCALE', value: 'vi', domain: '127.0.0.1', path: '/' }]);
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole('heading', { name: 'Developer handbook' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('No books are available yet.');
  await expect(page.getByText('e2e-sample-book')).toHaveCount(0);
  await expect(page).toHaveTitle('AI-Agent Era Dev Handbook');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'A practical handbook for fullstack developers working with AI agents.',
  );
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute('href', '/en');
  await expect(page.locator('link[hreflang="vi"]')).toHaveAttribute('href', '/vi');
  await expect(page.locator('link[hreflang]')).toHaveCount(2);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Bookshelf' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Tiếng Việt' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Account profile' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toHaveCSS('outline-width', '3px');
  const targetHeight = await page
    .getByRole('button', { name: 'Use dark theme' })
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(targetHeight).toBeGreaterThanOrEqual(44);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const themeButton = page.getByRole('button', { name: 'Use dark theme' });
  await expect(themeButton).toHaveText('Use dark theme');
  await themeButton.press('Space');
  await expect(page.getByRole('button', { name: 'Use light theme' })).toHaveText('Use light theme');
});

test('focused skip link is visible and does not cover page content at narrow mobile widths', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const url of [`${emptyBaseURL}/en`, `${fixtureBaseURL}/en${lessonPath}`]) {
      await page.goto(url);
      await page.keyboard.press('Tab');
      const skipLink = page.getByRole('link', { name: 'Skip to main content' });
      await expect(skipLink).toBeFocused();
      await expect(skipLink).toHaveCSS('outline-width', '3px');
      const boxes = await page.evaluate(() => {
        const skip = document.querySelector('.skip-link')?.getBoundingClientRect();
        const main = document.querySelector('main')?.getBoundingClientRect();
        const content = document.querySelector('article, .bookshelf-section')?.getBoundingClientRect();
        if (!skip || !main || !content) return null;
        return {
          skip: { top: skip.top, bottom: skip.bottom, left: skip.left, right: skip.right },
          main: { top: main.top, bottom: main.bottom, left: main.left, right: main.right },
          content: { top: content.top, left: content.left, right: content.right },
          scrollWidth: document.documentElement.scrollWidth,
        };
      });
      expect(boxes).not.toBeNull();
      expect(boxes!.skip.top).toBeGreaterThanOrEqual(0);
      expect(boxes!.skip.bottom).toBeLessThanOrEqual(844);
      expect(boxes!.skip.bottom).toBeLessThanOrEqual(boxes!.main.top);
      expect(boxes!.skip.bottom).toBeLessThanOrEqual(boxes!.content.top);
      expect(boxes!.skip.left).toBeGreaterThanOrEqual(0);
      expect(boxes!.skip.right).toBeLessThanOrEqual(width);
      expect(boxes!.scrollWidth).toBeLessThanOrEqual(width);
    }
  }
});

test('keyboard users can move from the shelf to a lesson and switch its locale', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${fixtureBaseURL}/en`);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Bookshelf' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Tiếng Việt' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Account profile' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeFocused();
  await page.keyboard.press('Tab');
  const bookLink = page.getByRole('link', { name: 'Temporary reader fixture' });
  await expect(bookLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${fixtureBaseURL}/en${overviewPath}`);
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page.locator('main h1')).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('main h1')).toHaveCSS('outline-width', '3px');
  const startLesson = page.getByRole('link', { name: 'Start lesson: Read a short handbook lesson', exact: true });
  await tabTo(page, startLesson, 16);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${fixtureBaseURL}/en${lessonPath}`);
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page.locator('main h1')).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('main h1')).toHaveCSS('outline-width', '3px');
  await expect(page.locator('article')).toHaveAttribute('lang', 'en');

  const vietnameseLink = page.getByRole('link', { name: 'Tiếng Việt' });
  await tabTo(page, vietnameseLink, 32);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${fixtureBaseURL}/vi${lessonPath}`);
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page.locator('main h1')).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('main h1')).toHaveCSS('outline-width', '3px');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('article')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('Bài học này hiện chỉ có bằng tiếng Anh.', { exact: true })).toBeVisible();
});

test('Vietnamese bookshelf uses localized copy and language switching', async ({ page }) => {
  const response = await page.goto('/vi');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Sổ tay lập trình viên' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Chưa có sách nào để hiển thị.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('link', { name: 'Bỏ qua đến nội dung chính' })).toHaveCount(1);
  await expect(page).toHaveTitle('Sổ tay phát triển trong kỷ nguyên AI agent');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Sổ tay thực hành dành cho lập trình viên fullstack làm việc cùng AI agent.',
  );
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute('href', '/en');
  await expect(page.locator('link[hreflang="vi"]')).toHaveAttribute('href', '/vi');
  await expect(page.locator('link[hreflang]')).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'English' })).toHaveAttribute('href', '/en');
});

test('Vietnamese not-found page inherits localized base metadata', async ({ page }) => {
  const response = await page.goto(`${emptyBaseURL}/vi/books/no-such-book/lessons/01-introduction`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Không tìm thấy trang này.' })).toBeVisible();
  await expect(page).toHaveTitle('Sổ tay phát triển trong kỷ nguyên AI agent');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Sổ tay thực hành dành cho lập trình viên fullstack làm việc cùng AI agent.',
  );
  await expect(page.getByRole('link', { name: 'Tủ sách' })).toHaveAttribute('href', '/vi');
});

test('light and dark theme tokens style the empty shelf and fallback notice', async ({ page }) => {
  await page.goto('/en');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 244, 237)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(32, 44, 42)');
  await expect(page.locator('.empty-state')).toHaveCSS('background-image', /linear-gradient/);
  await expect(page.locator('.empty-state')).toHaveCSS('border-top-color', 'rgb(119, 135, 130)');

  await openFixtureLesson(page, 'vi');
  const lightNotice = page.getByText('Bài học này hiện chỉ có bằng tiếng Anh.', { exact: true });
  await expect(lightNotice).toHaveCSS('color', 'rgb(90, 58, 0)');
  await expect(lightNotice).toHaveCSS('background-color', 'rgb(255, 244, 214)');
  await expect(lightNotice).toHaveCSS('border-left-color', 'rgb(167, 74, 9)');

  await page.getByRole('button', { name: 'Dùng giao diện tối' }).press('Space');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(17, 27, 26)');
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(238, 245, 241)');
  await expect(lightNotice).toHaveCSS('color', 'rgb(255, 233, 181)');
  await expect(lightNotice).toHaveCSS('background-color', 'rgb(52, 42, 25)');
  await expect(lightNotice).toHaveCSS('border-left-color', 'rgb(255, 199, 94)');
});

test('system theme applies before a choice and keeps following system changes while no choice exists', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/en');

  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(17, 27, 26)');
  await expect(page.getByRole('button', { name: 'Use light theme' })).toBeVisible();
  expect(await page.evaluate(() => window.localStorage.length)).toBe(0);

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 244, 237)');
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
});

test('explicit theme choice and localized action label stay synchronized across reload and locale navigation', async ({
  page,
}) => {
  await openFixtureLesson(page, 'en');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.getByRole('button', { name: 'Use light theme' })).toBeVisible();

  await page.getByRole('button', { name: 'Use light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 244, 237)');
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeVisible();
  expect(await page.evaluate(() => Object.fromEntries(Object.entries(window.localStorage)))).toEqual({
    'bluv-learn:theme:v1': 'light',
  });

  await page.getByRole('link', { name: 'Tiếng Việt' }).click();
  await expect(page).toHaveURL(new RegExp(`/vi${lessonPath.replaceAll('/', '\\/')}$`));
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 244, 237)');
  await expect(page.getByRole('button', { name: 'Dùng giao diện tối' })).toBeVisible();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 244, 237)');
  await expect(page.getByRole('button', { name: 'Dùng giao diện tối' })).toBeVisible();

  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(new RegExp(`/en${lessonPath.replaceAll('/', '\\/')}$`));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(246, 244, 237)');
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeVisible();

  await page.getByRole('button', { name: 'Use dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(17, 27, 26)');
  await expect(page.getByRole('button', { name: 'Use light theme' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(17, 27, 26)');
  await expect(page.getByRole('button', { name: 'Use light theme' })).toBeVisible();
});

for (const savedThemeCase of [
  { savedTheme: 'light', systemTheme: 'dark', background: 'rgb(246, 244, 237)', action: 'Use dark theme' },
  { savedTheme: 'dark', systemTheme: 'light', background: 'rgb(17, 27, 26)', action: 'Use light theme' },
] as const) {
  test(`saved ${savedThemeCase.savedTheme} theme is rendered before application scripts and React hydration run`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: savedThemeCase.systemTheme });
    await page.addInitScript(
      (theme) => window.localStorage.setItem('bluv-learn:theme:v1', theme),
      savedThemeCase.savedTheme,
    );
    const hydrationWarnings: string[] = [];
    page.on('console', (message) => {
      if (/hydration|hydrat/i.test(message.text())) hydrationWarnings.push(message.text());
    });
    const bootstrapResponse = page.waitForResponse((response) => response.url().endsWith('/theme-bootstrap.js'));

    let releaseScripts!: () => void;
    let blockedScriptRequests = 0;
    const scriptsMayRun = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route('**/_next/static/**', async (route) => {
      if (route.request().resourceType() === 'script') {
        blockedScriptRequests += 1;
        await scriptsMayRun;
      }
      await route.continue();
    });

    try {
      const response = await page.goto('/en', { waitUntil: 'commit' });
      expect(response?.status()).toBe(200);
      await page.locator('main').waitFor({ state: 'attached' });
      await expect.poll(() => blockedScriptRequests).toBeGreaterThan(0);
      expect((await bootstrapResponse).status()).toBe(200);
      const nonce = response?.headers()['content-security-policy'].match(/script-src[^;]*'nonce-([^']+)'/)?.[1];
      const scriptNonce = await page
        .locator('#theme-bootstrap')
        .evaluate((script) => (script as HTMLScriptElement).nonce);
      expect(scriptNonce).toBeTruthy();
      expect(scriptNonce).toBe(nonce);

      const initialAppearance = await page.evaluate(() => ({
        background: getComputedStyle(document.body).backgroundColor,
        theme: document.documentElement.dataset.theme,
        storedTheme: window.localStorage.getItem('bluv-learn:theme:v1'),
      }));
      expect(initialAppearance.theme, JSON.stringify(initialAppearance)).toBe(savedThemeCase.savedTheme);
      expect(initialAppearance.storedTheme).toBe(savedThemeCase.savedTheme);
      expect(initialAppearance.background).toBe(savedThemeCase.background);
      await expect(page.getByRole('button', { name: savedThemeCase.action })).toBeVisible();
      await page.getByRole('button', { name: savedThemeCase.action }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', savedThemeCase.savedTheme);
    } finally {
      releaseScripts();
    }

    await page.waitForLoadState('load');
    await expect(page.getByRole('button', { name: savedThemeCase.action })).toBeVisible();
    expect(hydrationWarnings).toEqual([]);
  });
}

test('theme preference reads and toggles safely when localStorage is unavailable', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Storage is unavailable.', 'SecurityError');
      },
    });
  });

  await page.goto('/en');
  await expect(page.getByRole('button', { name: 'Use dark theme' })).toBeVisible();
  await page.getByRole('button', { name: 'Use dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(17, 27, 26)');
  await expect(page.getByRole('button', { name: 'Use light theme' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('bookshelf and lesson fit mobile and desktop widths without horizontal overflow', async ({ page }) => {
  const routes = [
    `${emptyBaseURL}/en`,
    `${emptyBaseURL}/vi`,
    `${fixtureBaseURL}/en${lessonPath}`,
    `${fixtureBaseURL}/vi${lessonPath}`,
  ];
  for (const route of routes) {
    await page.goto(route);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByRole('main')).toBeVisible();
      const widths = await page.evaluate(() => ({
        client: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
      }));
      expect(widths.scroll, `${route} at ${width}px`).toBeLessThanOrEqual(widths.client);
    }
  }
});

test('security headers and anonymous health response stay bounded', async ({ page, request }) => {
  const response = await page.goto('http://127.0.0.1:3100/en');
  if (!response) throw new Error('The bookshelf response is missing.');
  const headers = response.headers();
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['permissions-policy']).toBe('camera=(), geolocation=(), microphone=(), payment=(), usb=()');
  expect(headers['content-security-policy']).toContain("'nonce-");
  expect(headers['content-security-policy']).toContain("'strict-dynamic'");
  expect(headers['content-security-policy']).toContain("'unsafe-eval'");
  const nonce = headers['content-security-policy'].match(/'nonce-([^']+)'/)?.[1];
  expect(nonce).toBeTruthy();
  const responseMarkup = await response.text();
  const scriptTags = [...responseMarkup.matchAll(/<script\b([^>]*)>/gi)]
    .map((match) => match[1])
    .filter((attributes) => {
      if (/\bsrc\s*=/.test(attributes)) return false;
      const type = attributes.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1].toLowerCase();
      return !type || type === 'module' || type.includes('javascript');
    });
  const inlineScriptNonces = scriptTags.map(
    (attributes) => attributes.match(/\bnonce\s*=\s*["']([^"']+)["']/i)?.[1] ?? '',
  );
  expect(inlineScriptNonces.length).toBeGreaterThan(0);
  expect(inlineScriptNonces.every((scriptNonce) => scriptNonce === nonce)).toBe(true);
  const styleTags = [...responseMarkup.matchAll(/<style\b([^>]*)>/gi)].map((match) => match[1]);
  const styleNonces = styleTags.map((attributes) => attributes.match(/\bnonce\s*=\s*["']([^"']+)["']/i)?.[1] ?? '');
  expect(styleNonces.every((styleNonce) => styleNonce === nonce)).toBe(true);

  const health = await request.get('http://127.0.0.1:3100/api/health');
  expect(health.status()).toBe(503);
  const healthBody = await health.json();
  expect(healthBody).toEqual({
    status: 'unavailable',
    dependencies: { postgres: 'unavailable', redis: 'unavailable' },
  });
  const body = JSON.stringify(healthBody);
  expect(body).not.toContain('fixture:fixture');
  expect(body).not.toContain('127.0.0.1:1');
});

test('bookshelf links resolve to the MDX lesson and Vietnamese fallback stays visible', async ({ page }) => {
  await openFixtureLesson(page, 'en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle('Read a short handbook lesson');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'A temporary fixture used only by isolated S0 browser checks.',
  );
  await expect(page.getByRole('heading', { name: 'Read a short handbook lesson' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Read the lesson', level: 2 })).toBeVisible();
  await expect(page.locator('[data-reader-content] li')).toHaveCount(4);
  await expect(page.locator('[data-reader-content] ul')).toHaveCSS('list-style-type', 'disc');
  await expect(page.locator('[data-reader-content] ul')).toHaveCSS('padding-inline-start', '24px');
  await expect(page.locator('[data-reader-content] ol li').first()).toHaveText('first numbered item');
  await expect(page.locator('[data-reader-content] ol')).toHaveCSS('list-style-type', 'decimal');
  await expect(page.locator('[data-reader-content] ol')).toHaveCSS('padding-inline-start', '24px');
  await expect(page.getByText('bold phrase', { exact: true })).toBeVisible();
  await expect(page.locator('em')).toHaveText('emphasis');
  await expect(page.locator('pre code')).toContainText('const ready = true;');
  await expect(page.getByRole('note')).toContainText('Repository-owned callout');
  await expect(page.locator('article')).toHaveAttribute('lang', 'en');
  const englishCanonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(englishCanonical).toContain(`/en${lessonPath}`);
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute('href', `/en${lessonPath}`);
  await expect(page.locator('link[hreflang="vi"]')).toHaveCount(0);

  await openFixtureLesson(page, 'vi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page).toHaveTitle('Read a short handbook lesson');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'A temporary fixture used only by isolated S0 browser checks.',
  );
  await expect(page.getByText('Bài học này hiện chỉ có bằng tiếng Anh.', { exact: true })).toBeVisible();
  await expect(page.locator('article')).toHaveAttribute('lang', 'en');
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(canonical).toContain(`/en${lessonPath}`);
  await expect(page.locator('link[hreflang="en"]')).toHaveAttribute('href', `/en${lessonPath}`);
  await expect(page.locator('link[hreflang="vi"]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'English' })).toHaveAttribute('href', `/en${lessonPath}`);
});

test('assessment answer and explanation sentinels never reach fixture reader responses or client assets', async ({
  page,
  request,
}) => {
  const responses: string[] = [];
  const responseReads: Promise<void>[] = [];
  const responseReadFailures: string[] = [];
  const readablePageResponses = new Map([
    [emptyBaseURL, 0],
    [fixtureBaseURL, 0],
  ]);
  const scriptAssets = new Set<string>();
  page.on('response', (response) => {
    if (response.url().startsWith(emptyBaseURL) || response.url().startsWith(fixtureBaseURL)) {
      if (response.status() === 304) return;
      responseReads.push(
        response
          .text()
          .then((body) => {
            responses.push(body);
            if (response.status() === 200) {
              const origin = new URL(response.url()).origin;
              readablePageResponses.set(origin, (readablePageResponses.get(origin) ?? 0) + 1);
            }
          })
          .catch(() => {
            const url = new URL(response.url());
            responseReadFailures.push(`${response.status()} ${url.pathname}`);
          }),
      );
    }
  });
  await page.goto(`${emptyBaseURL}/en`);
  for (const asset of await page
    .locator('script[src]')
    .evaluateAll((scripts) => scripts.map((script) => (script as HTMLScriptElement).src))) {
    scriptAssets.add(asset);
  }
  await page.goto(`${emptyBaseURL}/vi`);
  for (const asset of await page
    .locator('script[src]')
    .evaluateAll((scripts) => scripts.map((script) => (script as HTMLScriptElement).src))) {
    scriptAssets.add(asset);
  }
  await openFixtureLesson(page, 'en');
  for (const asset of await page
    .locator('script[src]')
    .evaluateAll((scripts) => scripts.map((script) => (script as HTMLScriptElement).src))) {
    scriptAssets.add(asset);
  }
  await openFixtureLesson(page, 'vi');
  for (const asset of scriptAssets) {
    const assetResponse = await request.get(asset);
    responses.push(await assetResponse.text());
  }
  await Promise.all(responseReads);
  expect(responseReadFailures, 'every empty and fixture response body must be readable for sentinel scanning').toEqual(
    [],
  );
  expect(readablePageResponses.get(emptyBaseURL)).toBeGreaterThan(0);
  expect(readablePageResponses.get(fixtureBaseURL)).toBeGreaterThan(0);
  for (const sentinel of answerSentinels) expect(responses.join('\n')).not.toContain(sentinel);
});

test('client locale navigation keeps the requested html language and synchronized dark theme', async ({ page }) => {
  await openFixtureLesson(page, 'en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Use dark theme' }).press('Space');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('link', { name: 'Tiếng Việt' }).click();
  await expect(page).toHaveURL(new RegExp(`/vi${lessonPath.replaceAll('/', '\\/')}$`));
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('article')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('Bài học này hiện chỉ có bằng tiếng Anh.', { exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Dùng giao diện sáng' })).toBeVisible();
});

const axeRoutes = [
  { label: 'en-shelf', base: 'http://127.0.0.1:3100', path: '/en' },
  { label: 'vi-shelf', base: 'http://127.0.0.1:3100', path: '/vi' },
  { label: 'en-lesson', locale: 'en' as const },
  { label: 'vi-fallback-lesson', locale: 'vi' as const },
  { label: 'vi-fallback-lesson-dark', locale: 'vi' as const, theme: 'dark' as const },
];

for (const route of axeRoutes) {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`axe reports no serious issues for ${route.label} at ${viewport.width}x${viewport.height}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(viewport);
      if (route.locale) await openFixtureLesson(page, route.locale);
      else await page.goto(`${route.base}${route.path}`);
      if ('theme' in route && route.theme === 'dark') {
        await page.getByRole('button', { name: 'Dùng giao diện tối' }).press('Space');
        const fallbackNotice = page.getByText('Bài học này hiện chỉ có bằng tiếng Anh.', { exact: true });
        await expect(fallbackNotice).toHaveCSS('color', 'rgb(255, 233, 181)');
        await expect(fallbackNotice).toHaveCSS('background-color', 'rgb(52, 42, 25)');
        await expect(fallbackNotice).toHaveCSS('border-left-color', 'rgb(255, 199, 94)');
        await expect(page.locator('.theme-toggle')).toHaveCSS('background-color', 'rgb(25, 39, 36)');
      }
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      await testInfo.attach(`axe-${route.label}-${viewport.width}.json`, {
        body: Buffer.from(JSON.stringify(results, null, 2)),
        contentType: 'application/json',
      });
      expect(
        results.violations
          .filter((violation) => ['critical', 'serious'].includes(violation.impact ?? ''))
          .map((violation) => `${violation.id}: ${violation.help}`),
      ).toEqual([]);
    });
  }
}
