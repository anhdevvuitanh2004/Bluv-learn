import { expect, test, type Download, type Page } from '@playwright/test';

const s1BaseURL = 'http://127.0.0.1:3103';
const bookSlug = 's1-fixture-book';
const bookId = 's1-fixture-book-id';
const lessonId = '01-guest-progress';
const overviewPath = `/books/${bookSlug}`;
const lessonPath = `${overviewPath}/lessons/${lessonId}`;
const progressStorageKey = 'bluv:guest-progress:v1';
const recoveryStorageKey = 'bluv:guest-progress:v1:recovery';

async function downloadText(download: Download): Promise<string> {
  const stream = await download.createReadStream();
  if (!stream) throw new Error('The browser did not provide the exported progress file.');
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

async function storedProgress(page: Page) {
  return page.evaluate((key) => {
    const serialized = window.localStorage.getItem(key);
    return serialized === null ? null : JSON.parse(serialized);
  }, progressStorageKey);
}

function guestProgressImportBytes(byteLength: number): Buffer {
  const json = Buffer.from(JSON.stringify({ version: 1, completedLessons: [{ bookId, lessonId }] }), 'utf8');
  if (json.byteLength > byteLength) throw new Error('The guest-progress JSON exceeds its target byte length.');
  return Buffer.concat([json, Buffer.alloc(byteLength - json.byteLength, 0x20)]);
}

test('overview search has localized empty feedback, one query-preserving locale switch, and a focused Clear action', async ({
  page,
}) => {
  await page.goto(`${s1BaseURL}/en${overviewPath}`);
  await expect(page.getByRole('heading', { name: 'Temporary S1 learning fixture' })).toBeVisible();

  const siteActions = page.getByRole('navigation', { name: 'Site actions' });
  const languageLink = siteActions.getByRole('link', { name: 'Switch to Vietnamese' });
  await expect(languageLink).toHaveCount(1);
  const searchPanel = page.getByRole('region', { name: 'Search this book' });
  const searchInput = searchPanel.getByRole('searchbox', { name: 'Search available lessons' });
  await searchInput.fill('no-such-lesson');
  await searchPanel.getByRole('button', { name: 'Search', exact: true }).click();

  await expect(searchPanel.getByRole('status')).toHaveText('0 lessons found');
  await expect(searchPanel.getByText('No lessons match that search. Try another title or topic.')).toBeVisible();
  await expect(searchPanel.getByRole('link', { name: 'Build a Tiny Index' })).toHaveCount(0);
  await expect(searchInput).toHaveValue('no-such-lesson');

  await languageLink.click();
  await expect(page).toHaveURL(`${s1BaseURL}/vi${overviewPath}?q=no-such-lesson`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { name: 'Bộ dữ liệu học thử S1' })).toBeVisible();
  const vietnameseSearch = page.getByRole('region', { name: 'Tìm trong sách này' });
  const vietnameseInput = vietnameseSearch.getByRole('searchbox', { name: 'Tìm bài học hiện có' });
  await expect(vietnameseInput).toHaveValue('no-such-lesson');
  await expect(vietnameseSearch.getByRole('status')).toHaveText('Tìm thấy 0 bài học');
  await expect(
    vietnameseSearch.getByText('Không tìm thấy bài học phù hợp. Hãy thử một tiêu đề hoặc chủ đề khác.'),
  ).toBeVisible();
  await expect(vietnameseSearch.getByRole('link', { name: 'Tạo một chỉ mục nhỏ' })).toHaveCount(0);

  const clearButton = vietnameseSearch.getByRole('button', { name: 'Xóa tìm kiếm' });
  await clearButton.click();
  await expect(vietnameseInput).toBeFocused();
  await expect(vietnameseInput).toHaveValue('');
  await expect(vietnameseSearch.getByRole('link', { name: 'Tạo một chỉ mục nhỏ' })).toHaveAttribute(
    'href',
    `/vi${lessonPath}`,
  );
});

test('overview search finds body-only terms from the selected English and Vietnamese lesson content', async ({
  page,
}) => {
  await page.goto(`${s1BaseURL}/en${overviewPath}`);
  const englishSearch = page.getByRole('region', { name: 'Search this book' });
  const englishInput = englishSearch.getByRole('searchbox', { name: 'Search available lessons' });
  await englishInput.fill('locale-neutral');
  await englishSearch.getByRole('button', { name: 'Search', exact: true }).click();

  await expect(englishSearch.getByRole('status')).toHaveText('1 lesson found');
  await expect(englishSearch.getByRole('link', { name: 'Build a Tiny Index' })).toHaveAttribute(
    'href',
    `/en${lessonPath}`,
  );
  await expect(englishSearch.getByText('A synthetic lesson for checking same-device learner progress.')).toBeVisible();
  await expect(englishSearch.getByText('3 minutes')).toBeVisible();

  await page.goto(`${s1BaseURL}/vi${overviewPath}`);
  const vietnameseSearch = page.getByRole('region', { name: 'Tìm trong sách này' });
  const vietnameseInput = vietnameseSearch.getByRole('searchbox', { name: 'Tìm bài học hiện có' });
  await vietnameseInput.fill('ngôn ngữ hiển thị');
  await vietnameseSearch.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();

  await expect(vietnameseSearch.getByRole('status')).toHaveText('Tìm thấy 1 bài học');
  await expect(vietnameseSearch.getByRole('link', { name: 'Tạo một chỉ mục nhỏ' })).toHaveAttribute(
    'href',
    `/vi${lessonPath}`,
  );
  await expect(vietnameseSearch.getByText('Bài học tổng hợp để kiểm tra tiến độ cùng thiết bị.')).toBeVisible();
  await expect(vietnameseSearch.getByText('3 phút')).toBeVisible();
});

test('explicit guest completion survives reload and locale switching as one locale-neutral lesson pair', async ({
  page,
}) => {
  await page.goto(`${s1BaseURL}/en${lessonPath}`);
  const completionHeading = page.getByRole('heading', { name: 'Lesson completion' });
  const completionSection = completionHeading.locator('xpath=..');
  await expect(completionSection.getByRole('status')).toHaveText('This lesson is not completed on this device.');
  await page.getByRole('button', { name: 'Mark lesson complete' }).click();
  await expect(completionSection.getByRole('status')).toHaveText("This lesson's completion was saved on this device.");
  expect(await storedProgress(page)).toEqual({
    version: 1,
    completedLessons: [{ bookId, lessonId }],
  });

  await page.reload();
  await expect(completionSection.getByRole('status')).toHaveText('This lesson is completed on this device.');
  await expect(page.getByRole('button', { name: 'Lesson completed on this device' })).toBeDisabled();
  expect(await storedProgress(page)).toEqual({
    version: 1,
    completedLessons: [{ bookId, lessonId }],
  });

  await page.getByRole('navigation', { name: 'Switch language' }).getByRole('link', { name: 'Tiếng Việt' }).click();
  await expect(page).toHaveURL(`${s1BaseURL}/vi${lessonPath}`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('article')).toHaveAttribute('lang', 'vi');
  const vietnameseCompletionSection = page.getByRole('heading', { name: 'Hoàn thành bài học' }).locator('xpath=..');
  await expect(vietnameseCompletionSection.getByRole('status')).toHaveText(
    'Bài học này đã hoàn thành trên thiết bị này.',
  );
  await expect(
    vietnameseCompletionSection.getByRole('button', { name: 'Bài học đã hoàn thành trên thiết bị này' }),
  ).toBeDisabled();
  expect(await storedProgress(page)).toEqual({
    version: 1,
    completedLessons: [{ bookId, lessonId }],
  });
});

test('lesson remains readable and completion recoverable when browser storage is denied', async ({ page }) => {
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

  await page.goto(`${s1BaseURL}/en${lessonPath}`);
  await expect(page.getByRole('heading', { name: 'Build a Tiny Index' })).toBeVisible();

  const completionHeading = page.getByRole('heading', { name: 'Lesson completion' });
  const completionSection = completionHeading.locator('xpath=..');
  const completionStatus = completionSection.getByRole('status');
  const completeButton = page.getByRole('button', { name: 'Mark lesson complete' });
  await expect(completionStatus).toHaveText(
    "This lesson's completion could not be confirmed or saved on this device. Reading remains available; resolve storage and retry to confirm.",
  );
  await expect(completeButton).toBeEnabled();

  await completeButton.click();
  await expect(completionStatus).toHaveText(
    "This lesson's completion could not be confirmed or saved on this device. Reading remains available; resolve storage and retry to confirm.",
  );
  await expect(completeButton).toBeEnabled();
  expect(pageErrors).toEqual([]);
});

test('progress export contains only stable IDs and guarded import preserves saved progress', async ({ page }) => {
  await page.goto(`${s1BaseURL}/en${overviewPath}`);
  const progressPanel = page.getByRole('region', { name: 'Device progress' });
  await expect(progressPanel.getByRole('button', { name: 'Export progress' })).toHaveCount(0);
  await expect(
    progressPanel.getByText('Export becomes available after you complete at least one lesson on this device.'),
  ).toBeVisible();
  await expect(progressPanel.getByRole('button', { name: 'Choose progress file' })).toBeVisible();
  await expect(progressPanel.getByLabel('Import progress JSON')).toHaveCount(1);
  const chooseFileButton = progressPanel.getByRole('button', { name: 'Choose progress file' });
  const fileInput = progressPanel.getByLabel('Import progress JSON');
  await expect(progressPanel.getByText('Supported format: version 1 JSON; maximum file size: 16 KiB.')).toBeVisible();
  await expect(chooseFileButton).toHaveAttribute('aria-describedby', 'progress-file-guidance progress-import-status');
  await expect(fileInput).toHaveAttribute('aria-describedby', 'progress-file-guidance progress-import-status');
  await expect(progressPanel.locator('#progress-import-status')).toBeVisible();

  await page.goto(`${s1BaseURL}/en${lessonPath}`);
  await page.getByRole('button', { name: 'Mark lesson complete' }).click();
  await page.goto(`${s1BaseURL}/en${overviewPath}`);

  await expect(progressPanel.getByRole('button', { name: 'Export progress' })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    progressPanel.getByRole('button', { name: 'Export progress' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('learning-progress.json');
  const exportedText = await downloadText(download);
  const exported = JSON.parse(exportedText) as unknown;
  expect(exported).toEqual({ version: 1, completedLessons: [{ bookId, lessonId }] });
  expect(Object.keys(exported as Record<string, unknown>).sort()).toEqual(['completedLessons', 'version']);

  await page.evaluate((key) => window.localStorage.removeItem(key), progressStorageKey);
  await page.reload();
  await expect(progressPanel.getByRole('status')).toHaveText('No lessons complete on this device.');
  const input = progressPanel.locator('input[type="file"]');
  await input.setInputFiles({
    name: 'valid-progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedText),
  });
  await expect(progressPanel.getByRole('status')).toHaveText('Import added 1 new lesson (1 total).');
  await expect(input).not.toHaveAttribute('aria-invalid');
  expect(await storedProgress(page)).toEqual({ version: 1, completedLessons: [{ bookId, lessonId }] });

  await input.setInputFiles({
    name: 'duplicate-progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedText),
  });
  await expect(progressPanel.getByRole('status')).toHaveText('Import added 0 new lessons (1 total).');
  expect(await storedProgress(page)).toEqual({ version: 1, completedLessons: [{ bookId, lessonId }] });

  await input.setInputFiles({
    name: 'unknown-progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        completedLessons: [{ bookId: 'unknown-book', lessonId }],
      }),
    ),
  });
  await expect(progressPanel.getByRole('status')).toHaveText(
    'That progress file is invalid, unsupported, too large, or includes unavailable lessons. Nothing was changed.',
  );
  await expect(fileInput).toHaveAttribute('aria-invalid', 'true');
  expect(await storedProgress(page)).toEqual({ version: 1, completedLessons: [{ bookId, lessonId }] });
});

test('guest progress import accepts exactly 16 KiB and rejects one byte over without changing saved progress', async ({
  page,
}) => {
  await page.goto(`${s1BaseURL}/en${lessonPath}`);
  await page.getByRole('button', { name: 'Mark lesson complete' }).click();
  await page.goto(`${s1BaseURL}/en${overviewPath}`);

  const progressPanel = page.getByRole('region', { name: 'Device progress' });
  const input = progressPanel.locator('input[type="file"]');
  const exactLimitBytes = guestProgressImportBytes(16 * 1024);
  const overLimitBytes = guestProgressImportBytes(16 * 1024 + 1);
  expect(exactLimitBytes.byteLength).toBe(16 * 1024);
  expect(overLimitBytes.byteLength).toBe(16 * 1024 + 1);

  await input.setInputFiles({
    name: 'exact-limit-progress.json',
    mimeType: 'application/json',
    buffer: exactLimitBytes,
  });
  await expect(progressPanel.getByRole('status')).toHaveText('Import added 0 new lessons (1 total).');
  await expect(input).not.toHaveAttribute('aria-invalid');
  const savedProgress = await page.evaluate((key) => window.localStorage.getItem(key), progressStorageKey);
  expect(savedProgress).not.toBeNull();
  expect(JSON.parse(savedProgress ?? 'null')).toEqual({ version: 1, completedLessons: [{ bookId, lessonId }] });

  await input.setInputFiles({ name: 'over-limit-progress.json', mimeType: 'application/json', buffer: overLimitBytes });
  await expect(progressPanel.getByRole('status')).toHaveText(
    'That progress file is invalid, unsupported, too large, or includes unavailable lessons. Nothing was changed.',
  );
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate((key) => window.localStorage.getItem(key), progressStorageKey)).toBe(savedProgress);
});

test('failed guest progress import write preserves existing storage and reports unavailable status', async ({
  page,
}) => {
  const initialProgress = JSON.stringify({ version: 1, completedLessons: [] });
  await page.addInitScript(
    ({ key, serialized }) => {
      const storage = window.localStorage;
      const originalSetItem = Storage.prototype.setItem;
      originalSetItem.call(storage, key, serialized);
      Storage.prototype.setItem = function (item, value) {
        if (item === key) throw new DOMException('Storage is full.', 'QuotaExceededError');
        return originalSetItem.call(this, item, value);
      };
    },
    { key: progressStorageKey, serialized: initialProgress },
  );
  await page.goto(`${s1BaseURL}/en${overviewPath}`);

  const progressPanel = page.getByRole('region', { name: 'Device progress' });
  const input = progressPanel.locator('input[type="file"]');
  await expect(progressPanel.getByRole('status')).toHaveText('No lessons complete on this device.');
  await input.setInputFiles({
    name: 'valid-progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, completedLessons: [{ bookId, lessonId }] })),
  });

  await expect(progressPanel.getByRole('status')).toHaveText(
    'Browser storage is unavailable. Reading remains available, but progress was not saved.',
  );
  await expect(input).not.toHaveAttribute('aria-invalid');
  expect(await page.evaluate((key) => window.localStorage.getItem(key), progressStorageKey)).toBe(initialProgress);
});

test('corrupt guest progress is preserved until a valid import and can be downloaded afterward', async ({ page }) => {
  const oldRaw = '{ corrupt legacy data  }';
  const validImport = { version: 1, completedLessons: [{ bookId, lessonId }] };
  await page.goto(`${s1BaseURL}/en${overviewPath}`);
  await page.evaluate(({ progressKey, serialized }) => window.localStorage.setItem(progressKey, serialized), {
    progressKey: progressStorageKey,
    serialized: oldRaw,
  });
  await page.reload();
  const progressPanel = page.getByRole('region', { name: 'Device progress' });
  await expect(progressPanel.getByRole('status')).toHaveText(
    'Saved progress could not be read. The original is preserved; a valid import can replace it after a recovery copy is saved.',
  );

  const input = progressPanel.locator('input[type="file"]');
  await input.setInputFiles({
    name: 'invalid-progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await expect(progressPanel.getByRole('status')).toHaveText(
    'That progress file is invalid, unsupported, too large, or includes unavailable lessons. Nothing was changed.',
  );
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate((key) => window.localStorage.getItem(key), progressStorageKey)).toBe(oldRaw);
  expect(await page.evaluate((key) => window.localStorage.getItem(key), recoveryStorageKey)).toBeNull();

  await input.setInputFiles({
    name: 'valid-progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(validImport)),
  });
  await expect(progressPanel.getByRole('status')).toHaveText('Import added 1 new lesson (1 total).');
  await expect(input).not.toHaveAttribute('aria-invalid');
  expect(await storedProgress(page)).toEqual(validImport);
  expect(await page.evaluate((key) => window.localStorage.getItem(key), recoveryStorageKey)).toBe(oldRaw);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    progressPanel.getByRole('button', { name: 'Download recovery copy' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('learning-progress-recovery.json');
  expect(await downloadText(download)).toBe(oldRaw);
});

test('lesson learn-do-check sections and localized file trigger remain usable across viewport sizes', async ({
  page,
}) => {
  for (const locale of ['en', 'vi']) {
    await page.goto(`${s1BaseURL}/${locale}${lessonPath}`);

    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      for (const sectionKey of ['worked-example', 'guided-practice', 'checkable-result']) {
        const section = page.locator(`section[data-section-key="${sectionKey}"]`);
        await expect(section).toBeVisible();
        await expect(section.locator('h2')).toHaveAttribute('id', `section-${sectionKey}`);
      }
      const content = await page.evaluate(() => {
        const main = document.querySelector('main');
        const article = document.querySelector('article');
        return {
          mainWidth: main?.scrollWidth ?? 0,
          mainClientWidth: main?.clientWidth ?? 0,
          articleWidth: article?.scrollWidth ?? 0,
          articleClientWidth: article?.clientWidth ?? 0,
        };
      });
      expect(content.mainWidth).toBeLessThanOrEqual(content.mainClientWidth);
      expect(content.articleWidth).toBeLessThanOrEqual(content.articleClientWidth);
    }
  }

  await page.goto(`${s1BaseURL}/vi${overviewPath}`);
  const progressPanel = page.getByRole('region', { name: 'Tiến độ trên thiết bị' });
  const chooseFileButton = progressPanel.getByRole('button', { name: 'Chọn tệp tiến độ' });
  const fileInput = progressPanel.getByLabel('Nhập JSON tiến độ');
  await expect(fileInput).toHaveCount(1);
  await expect(
    progressPanel.getByText('Định dạng được hỗ trợ: JSON phiên bản 1; dung lượng tệp tối đa: 16 KiB.'),
  ).toBeVisible();
  await expect(chooseFileButton).toHaveAttribute('aria-describedby', 'progress-file-guidance progress-import-status');
  await expect(fileInput).toHaveAttribute('aria-describedby', 'progress-file-guidance progress-import-status');
  await expect(progressPanel.locator('#progress-import-status')).toBeVisible();
  expect(await chooseFileButton.evaluate((button) => (button as HTMLButtonElement).tabIndex)).toBe(0);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await expect(chooseFileButton).toBeVisible();
    const content = await progressPanel.evaluate((panel) => ({
      panelWidth: panel.scrollWidth,
      panelClientWidth: panel.clientWidth,
    }));
    expect(content.panelWidth).toBeLessThanOrEqual(content.panelClientWidth);
  }

  const [fileChooser] = await Promise.all([page.waitForEvent('filechooser'), chooseFileButton.press('Enter')]);
  await fileChooser.setFiles({
    name: 'progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, completedLessons: [{ bookId, lessonId }] })),
  });
  await expect(progressPanel.getByRole('status')).toHaveText('Đã nhập thêm 1 bài học (tổng cộng 1).');
});
