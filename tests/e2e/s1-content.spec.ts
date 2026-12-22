import { expect, test, type Download, type Locator, type Page } from '@playwright/test';

const bilingualBaseURL = 'http://127.0.0.1:3104';
const englishOnlyBaseURL = 'http://127.0.0.1:3105';
const bookPath = '/books/database';
const lessonPath = '/books/database/lessons/01-relational-foundations';
const progressStorageKey = 'bluv:guest-progress:v1';
const recoveryStorageKey = 'bluv:guest-progress:v1:recovery';
const sectionIds = [
  'section-outcomes',
  'section-concepts',
  'section-worked-example',
  'section-guided-practice',
  'section-checkable-result',
  'section-pitfalls',
  'section-recap',
  'section-ai-review',
  'section-sources',
];

declare global {
  interface Window {
    __setClipboardFailure?: (shouldFail: boolean) => void;
    __lastCopiedText?: string | null;
  }
}

async function expectSubstantiveLesson(page: Page, locale: 'en' | 'vi', navigationLocale: 'en' | 'vi' = locale) {
  const article = page.locator('article[lang="' + locale + '"]');
  const readerContent = article.locator('[data-reader-content]');
  await expect(article).toBeVisible();
  await expect(article.locator('.metadata')).not.toContainText(/none|không có/iu);
  await expect(readerContent).toBeVisible();
  await expect(readerContent.locator('h1')).toHaveCount(0);
  await expect(article.locator('h1')).toBeVisible();
  await expect.poll(() => readerContent.innerText().then((text) => text.trim().length)).toBeGreaterThan(5_000);
  const renderedHeadingIds = await readerContent
    .locator('h2')
    .evaluateAll((headings) => headings.map((heading) => heading.id));
  expect(renderedHeadingIds.filter((id) => sectionIds.includes(id))).toEqual(sectionIds);
  expect(renderedHeadingIds).toContain('setup-disposable-session');

  const tableOfContentsLabel = navigationLocale === 'en' ? 'Lesson contents' : 'Nội dung bài học';
  const tableOfContentsLinks = await article
    .locator(`nav[aria-label="${tableOfContentsLabel}"]`)
    .evaluateAll((navigations) =>
      navigations.map((navigation) =>
        Array.from(navigation.querySelectorAll('a'), (link) => link.getAttribute('href')),
      ),
    );
  const canonicalSectionLinks = sectionIds.map((id) => `#${id}`);
  expect(tableOfContentsLinks).toEqual([canonicalSectionLinks, canonicalSectionLinks]);
  expect(tableOfContentsLinks.flat()).not.toContain('#setup-disposable-session');

  const articleText = (await readerContent.innerText()).toLocaleLowerCase();
  if (locale === 'en') {
    expect(articleText).toContain('library');
    expect(articleText).toContain('foreign key');
    expect(articleText).toContain('23503');
  } else {
    expect(articleText).toContain('thư viện');
    expect(articleText).toContain('khóa ngoại');
    expect(articleText).toContain('23503');
  }

  const workedExample = readerContent.locator('section[data-section-key="worked-example"]');
  await expect.poll(() => workedExample.locator('pre code').count()).toBeGreaterThanOrEqual(3);
  const sql = await workedExample.locator('pre code').allTextContents();
  expect(sql.join('\n')).toContain('CREATE TEMP TABLE members');
  expect(sql.join('\n')).toContain('REFERENCES members (member_id)');
  expect(sql.join('\n')).toContain('JOIN books AS b ON b.book_id = l.book_id');

  const guidedPracticeLinks = article
    .locator(`nav[aria-label="${tableOfContentsLabel}"]`)
    .getByRole('link', { name: /guided practice|thực hành có hướng dẫn/i })
    .filter({ visible: true });
  if ((await guidedPracticeLinks.count()) === 0) {
    await article.locator('details').locator('summary').click();
  }
  const guidedPracticeLink = guidedPracticeLinks.first();
  await guidedPracticeLink.focus();
  await expect(guidedPracticeLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#section-guided-practice$/);
  const guidedPracticeHeading = readerContent.locator('#section-guided-practice');
  await expect(guidedPracticeHeading).toBeVisible();
  await expectHighContrastTargetCue(guidedPracticeHeading);
  await expect(page.locator('body')).toBeFocused();
  const initialOutlineColor = await guidedPracticeHeading.evaluate(
    (heading) => window.getComputedStyle(heading).outlineColor,
  );
  await page.locator('[data-theme-toggle]').click();
  await expect
    .poll(() => guidedPracticeHeading.evaluate((heading) => window.getComputedStyle(heading).outlineColor))
    .not.toBe(initialOutlineColor);
  await expectHighContrastTargetCue(guidedPracticeHeading);
}

async function expectVietnameseFallbackLanguageBoundary(
  page: Page,
  completionState: 'incomplete' | 'saved' | 'completed',
) {
  const completionCopy = {
    incomplete: {
      status: 'Bài học này chưa được hoàn thành trên thiết bị này.',
      button: 'Đánh dấu bài học đã hoàn thành',
    },
    saved: {
      status: 'Đã lưu trạng thái hoàn thành bài học trên thiết bị này.',
      button: 'Bài học đã hoàn thành trên thiết bị này',
    },
    completed: {
      status: 'Bài học này đã hoàn thành trên thiết bị này.',
      button: 'Bài học đã hoàn thành trên thiết bị này',
    },
  } as const;
  const article = page.locator('article[lang="en"]');

  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(
    page.getByRole('navigation', { name: 'Tủ sách' }).getByRole('link', { name: 'Cơ sở dữ liệu', exact: true }),
  ).toBeVisible();
  await expect(article).toBeVisible();
  await expect(article.locator('h1')).toHaveText('Relational foundations');

  const fallbackNotice = article.getByText('Bài học này hiện chỉ có bằng tiếng Anh.', { exact: true });
  await expect(fallbackNotice).toHaveAttribute('lang', 'vi');
  await expect(article.locator('.metadata')).toHaveAttribute('lang', 'vi');

  const tableOfContents = article.locator('nav[aria-label="Nội dung bài học"]');
  await expect(tableOfContents).toHaveCount(2);
  await expect
    .poll(() =>
      tableOfContents.evaluateAll((navigations) => navigations.map((navigation) => navigation.getAttribute('lang'))),
    )
    .toEqual(['vi', 'vi']);
  await expect(article.locator('nav[aria-label="Nội dung bài học"] h2')).toHaveAttribute('lang', 'vi');
  await expect(article.locator('details')).toHaveAttribute('lang', 'vi');
  await expect(article.locator('details > summary')).toHaveAttribute('lang', 'vi');
  const sectionLinks = tableOfContents.locator('a[href^="#section-"]');
  await expect(sectionLinks).toHaveCount(sectionIds.length * 2);
  await expect
    .poll(() => sectionLinks.evaluateAll((links) => links.every((link) => link.getAttribute('lang') === 'en')))
    .toBe(true);

  const completionHeading = page.getByRole('heading', { name: 'Hoàn thành bài học', exact: true });
  await expect(completionHeading).toHaveAttribute('lang', 'vi');
  const completion = completionHeading.locator('xpath=..');
  const completionButton = completion.getByRole('button', {
    name: completionCopy[completionState].button,
    exact: true,
  });
  await expect(completionButton).toHaveAttribute('lang', 'vi');
  const completionStatus = completion.locator('p[role="status"]');
  await expect(completionStatus).toHaveAttribute('lang', 'vi');
  await expect(completionStatus).toHaveText(completionCopy[completionState].status);
  await expectCodeUiLanguage(article, 'vi', 'Sao chép mã');
}

async function expectCodeUiLanguage(article: Locator, locale: 'en' | 'vi', copyButtonName: string) {
  const copy = {
    en: {
      codeSample: 'Code sample (SQL)',
      copied: 'Code copied.',
      copyFailed: 'Could not copy code. Select and copy it manually.',
      scrollHint: 'Swipe code samples sideways to see full lines.',
    },
    vi: {
      codeSample: 'Mẫu mã (SQL)',
      copied: 'Đã sao chép mã.',
      copyFailed: 'Không thể sao chép mã. Hãy chọn và sao chép thủ công.',
      scrollHint: 'Vuốt ngang mẫu mã để xem đủ dòng.',
    },
  }[locale];
  const page = article.page();
  const readerContent = article.locator('[data-reader-content]');
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  await expect(article).toHaveAttribute('lang', 'en');

  const sqlSample = readerContent.locator('pre code.language-sql').first();
  await expect.poll(() => sqlSample.count()).toBeGreaterThan(0);
  const sqlBlock = sqlSample.locator('xpath=../..');
  const sqlSampleLabel = sqlBlock.locator('span').first();
  await expect(sqlSampleLabel).toBeVisible();
  await expect(sqlSampleLabel).toHaveText(copy.codeSample);
  await expect(sqlSampleLabel).toHaveAttribute('lang', locale);

  const copyButtons = readerContent.getByRole('button', {
    name: new RegExp(`^${copyButtonName}:`),
  });
  await expect.poll(() => copyButtons.count()).toBeGreaterThan(0);
  const copyNames = await copyButtons.evaluateAll((buttons) =>
    buttons.map((button) => button.getAttribute('aria-label')),
  );
  expect(new Set(copyNames).size).toBe(copyNames.length);
  const copyStatuses = copyButtons.locator('xpath=..').locator('[role="status"]');
  await expect(copyStatuses).toHaveCount(await copyButtons.count());
  await expect(copyButtons.first()).toBeVisible();
  await expect
    .poll(() =>
      copyButtons.evaluateAll(
        (buttons, expectedLocale) => buttons.every((button) => button.getAttribute('lang') === expectedLocale),
        locale,
      ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      copyStatuses.evaluateAll(
        (statuses, expectedLocale) => statuses.every((status) => status.getAttribute('lang') === expectedLocale),
        locale,
      ),
    )
    .toBe(true);

  const sqlCopyButton = sqlBlock.getByRole('button', { name: new RegExp(`^${copyButtonName}:`) });
  const sqlCopyStatus = sqlBlock.locator('[role="status"]');
  await expect(sqlCopyButton).toBeVisible();
  await expect(sqlCopyButton).toHaveText(copyButtonName);
  await expect(sqlCopyButton).toHaveAttribute('lang', locale);
  const sqlCopyName = await sqlCopyButton.getAttribute('aria-label');
  expect(sqlCopyName).toContain(copy.codeSample);
  expect(sqlCopyName).toMatch(/, \d+$/);
  await expect(sqlCopyStatus).toHaveAttribute('lang', locale);
  await page.evaluate(() => {
    if (!window.__setClipboardFailure) throw new Error('The deterministic clipboard stub is not installed.');
    window.__setClipboardFailure(false);
  });
  await sqlCopyButton.click();
  await expect(sqlCopyStatus).toHaveText(copy.copied);
  await expect(sqlCopyStatus).toBeVisible();
  await expect(sqlCopyStatus).toHaveAttribute('lang', locale);
  const copiedCode = await page.evaluate(() => window.__lastCopiedText);
  if (typeof copiedCode !== 'string') throw new Error('The deterministic clipboard stub did not capture copied code.');
  expect(copiedCode).toBe(await sqlSample.textContent());

  await page.evaluate(() => {
    if (!window.__setClipboardFailure) throw new Error('The deterministic clipboard stub is not installed.');
    window.__setClipboardFailure(true);
  });
  await sqlCopyButton.click();
  await expect(sqlCopyStatus).toHaveText(copy.copyFailed);
  await expect(sqlCopyStatus).toBeVisible();
  await expect(sqlCopyStatus).toHaveAttribute('lang', locale);

  await expect
    .poll(() =>
      readerContent
        .locator('span[lang]')
        .evaluateAll(
          (labels, expectedLocale) => labels.every((label) => label.getAttribute('lang') === expectedLocale),
          locale,
        ),
    )
    .toBe(true);

  await expect(readerContent.locator('p[role="note"]')).toHaveCount(1);
  const scrollHint = readerContent.locator('p[role="note"]');
  await expect(scrollHint).toBeVisible();
  await expect(scrollHint.locator('svg[aria-hidden="true"]')).toBeVisible();
  await expect(scrollHint).toHaveText(copy.scrollHint);
  await expect(scrollHint).toHaveAttribute('lang', locale);
  await expect
    .poll(() =>
      readerContent
        .locator('pre')
        .evaluateAll(
          (samples, expectedLocale) =>
            samples.length > 0 &&
            samples.every(
              (sample) => sample.parentElement?.querySelector('span')?.getAttribute('lang') === expectedLocale,
            ),
          locale,
        ),
    )
    .toBe(true);
}

async function installClipboardStub(page: Page) {
  await page.addInitScript(() => {
    let shouldFail = false;
    window.__setClipboardFailure = (value) => {
      shouldFail = value;
    };
    window.__lastCopiedText = null;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          if (shouldFail) throw new Error('Deterministic clipboard write failure.');
          window.__lastCopiedText = text;
        },
      },
    });
  });
}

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

async function expectHighContrastTargetCue(heading: Locator) {
  await expect
    .poll(() =>
      heading.evaluate((element) => {
        const style = window.getComputedStyle(element);
        const background = window.getComputedStyle(element.parentElement as HTMLElement).backgroundColor;
        const channels = (value: string) =>
          value
            .match(/[\d.]+/gu)
            ?.slice(0, 3)
            .map(Number) ?? [];
        const [red, green, blue] = channels(style.outlineColor);
        const [backgroundRed, backgroundGreen, backgroundBlue] = channels(background);
        const luminance = (values: number[]) =>
          values
            .map((channel) => {
              const linear = channel / 255;
              return linear <= 0.04045 ? linear / 12.92 : ((linear + 0.055) / 1.055) ** 2.4;
            })
            .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index]!, 0);
        const outlineLuminance = luminance([red ?? 0, green ?? 0, blue ?? 0]);
        const backgroundLuminance = luminance([backgroundRed ?? 0, backgroundGreen ?? 0, backgroundBlue ?? 0]);
        const contrast =
          (Math.max(outlineLuminance, backgroundLuminance) + 0.05) /
          (Math.min(outlineLuminance, backgroundLuminance) + 0.05);
        return (
          style.outlineStyle === 'solid' &&
          Number.parseFloat(style.outlineWidth) >= 3 &&
          Number.parseFloat(style.scrollMarginTop) >= 16 &&
          style.outlineColor !== 'transparent' &&
          contrast >= 3
        );
      }),
    )
    .toBe(true);
}

test('published-copy Database overview localizes its roadmap, search, and keyboard lesson navigation', async ({
  page,
}) => {
  const localized = {
    en: {
      bookTitle: 'Database',
      roadmap: 'Roadmap',
      lessonTitle: 'Relational foundations',
      firstLessonAction: 'Start lesson: Relational foundations',
      query: 'foreign keys',
      searchName: 'Search this book',
      searchLabel: 'Search available lessons',
      submit: 'Search',
      resultCount: '1 lesson found',
      lessonList: 'Available lessons',
    },
    vi: {
      bookTitle: 'Cơ sở dữ liệu',
      roadmap: 'Lộ trình',
      lessonTitle: 'Nền tảng quan hệ',
      firstLessonAction: 'Bắt đầu bài học: Nền tảng quan hệ',
      query: 'khóa ngoại',
      searchName: 'Tìm trong sách này',
      searchLabel: 'Tìm bài học hiện có',
      submit: 'Tìm kiếm',
      resultCount: 'Tìm thấy 1 bài học',
      lessonList: 'Bài học hiện có',
    },
  } as const;

  await page.setViewportSize({ width: 390, height: 844 });
  for (const locale of ['en', 'vi'] as const) {
    const copy = localized[locale];
    await page.goto(`${bilingualBaseURL}/${locale}`);
    const shelfBookName = locale === 'en' ? 'Database' : 'Cơ sở dữ liệu';
    const shelfBook = page.getByRole('link', { name: shelfBookName, exact: true });
    await expect(shelfBook).toHaveAttribute('href', `/${locale}${bookPath}`);
    await shelfBook.focus();
    await expect(shelfBook).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`${bilingualBaseURL}/${locale}${bookPath}`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: copy.bookTitle, exact: true })).toBeVisible();
    const overviewOrderIsCorrect = await page.locator('main').evaluate((main) => {
      const roadmap = main.querySelector('#book-roadmap');
      const lessons = main.querySelector('#available-lessons');
      return Boolean(
        roadmap && lessons && (lessons.compareDocumentPosition(roadmap) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      );
    });
    expect(overviewOrderIsCorrect).toBe(true);
    await expect(page.getByRole('heading', { name: copy.roadmap, exact: true })).toBeVisible();
    await expect(page.locator('#book-roadmap').getByRole('heading', { level: 3 })).toHaveCount(0);

    const lessonList = page.getByRole('list', { name: copy.lessonList });
    const searchPrecedesAvailableLessons = await page.locator('#available-lessons').evaluate((section) => {
      const form = section.querySelector('form');
      const list = section.querySelector('ol');
      return Boolean(form && list && (form.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    });
    expect(searchPrecedesAvailableLessons).toBe(true);
    await expect(lessonList.getByRole('link')).toHaveCount(1);
    const lessonLink = lessonList.getByRole('link', { name: copy.firstLessonAction, exact: true });
    await expect(lessonLink).toHaveAttribute('href', `/${locale}${lessonPath}`);
    await expect
      .poll(() => lessonLink.evaluate((link) => link.getBoundingClientRect().bottom <= window.innerHeight))
      .toBe(true);

    // Exercise keyboard navigation from the overview's only available lesson link.
    await lessonLink.focus();
    await expect(lessonLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`${bilingualBaseURL}/${locale}${lessonPath}`);
    await expect(page.getByRole('heading', { level: 1, name: copy.lessonTitle })).toBeVisible();

    await page.goto(`${bilingualBaseURL}/${locale}${bookPath}`);

    await page.setViewportSize({ width: 320, height: 844 });
    const narrowLessonLink = page.getByRole('link', { name: copy.firstLessonAction, exact: true });
    await expect
      .poll(() => narrowLessonLink.evaluate((link) => link.getBoundingClientRect().top < window.innerHeight * 2))
      .toBe(true);
    const appFitsNarrowViewport = await page
      .locator('main')
      .evaluate((main) => main.scrollWidth <= main.clientWidth + 1);
    expect(appFitsNarrowViewport).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });

    const searchPanel = page.getByRole('region', { name: copy.searchName });
    const searchInput = searchPanel.getByRole('searchbox', { name: copy.searchLabel });
    await searchInput.fill(copy.query);
    await searchPanel.getByRole('button', { name: copy.submit, exact: true }).click();
    await expect(searchPanel.getByRole('status')).toHaveText(copy.resultCount);
    const matchingRow = searchPanel
      .getByRole('list', { name: locale === 'en' ? 'Matching lessons' : 'Bài học phù hợp' })
      .getByRole('listitem');
    const searchPrecedesMatchingResults = await searchPanel.evaluate((section) => {
      const form = section.querySelector('form');
      const list = section.querySelector('ol');
      return Boolean(form && list && (form.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    });
    expect(searchPrecedesMatchingResults).toBe(true);
    await expect(matchingRow.getByRole('link', { name: copy.firstLessonAction, exact: true })).toHaveAttribute(
      'href',
      `/${locale}${lessonPath}`,
    );
    await expect(matchingRow.locator('p').first()).toHaveText(/\S/);
    await expect(matchingRow).toContainText(locale === 'en' ? '35 minutes' : '35 phút');

    const otherLocale = locale === 'en' ? 'vi' : 'en';
    const siteActions = page.getByRole('navigation', {
      name: locale === 'en' ? 'Site actions' : 'Thao tác trang',
    });
    await siteActions
      .getByRole('link', { name: locale === 'en' ? 'Switch to Vietnamese' : 'Chuyển sang tiếng Anh' })
      .click();
    await expect(page).toHaveURL(`${bilingualBaseURL}/${otherLocale}${bookPath}?q=${encodeURIComponent(copy.query)}`);
    await expect(
      page.getByRole('searchbox', {
        name: otherLocale === 'en' ? 'Search available lessons' : 'Tìm bài học hiện có',
      }),
    ).toHaveValue(copy.query);
  }
});

test('S1 entry motion respects the reduced-motion preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${bilingualBaseURL}/en${bookPath}`);
  const title = page.locator('main h1');
  const entranceDuration = await title.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).animationDuration),
  );
  expect(entranceDuration).toBeGreaterThan(0.3);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedDuration = await title.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).animationDuration),
  );
  expect(reducedDuration).toBeLessThanOrEqual(0.001);
});

test('published-copy Database completion persists across reload and locale and transfers through overview progress UI', async ({
  page,
}) => {
  const expectedProgress = {
    version: 1,
    completedLessons: [{ bookId: 'database', lessonId: '01-relational-foundations' }],
  };
  const completionStatus = {
    en: {
      heading: 'Lesson completion',
      incomplete: 'This lesson is not completed on this device.',
      saved: "This lesson's completion was saved on this device.",
      completed: 'This lesson is completed on this device.',
      completedButton: 'Lesson completed on this device',
      action: 'Mark lesson complete',
    },
    vi: {
      heading: 'Hoàn thành bài học',
      incomplete: 'Bài học này chưa được hoàn thành trên thiết bị này.',
      saved: 'Đã lưu trạng thái hoàn thành bài học trên thiết bị này.',
      completed: 'Bài học này đã hoàn thành trên thiết bị này.',
      completedButton: 'Bài học đã hoàn thành trên thiết bị này',
      action: 'Đánh dấu bài học đã hoàn thành',
    },
  } as const;

  await page.goto(`${bilingualBaseURL}/en${lessonPath}`);
  const completion = completionStatus.en;
  const completionSection = page.getByRole('heading', { name: completion.heading }).locator('xpath=..');
  await expect(completionSection.getByRole('status')).toHaveText(completion.incomplete);
  expect(await storedProgress(page)).toBeNull();
  await expect(page.getByRole('link', { name: /previous lesson|next lesson|bài trước|bài tiếp theo/i })).toHaveCount(0);
  await expect(page.getByText(/in progress/i)).toHaveCount(0);

  await page.getByRole('button', { name: completion.action }).click();
  await expect(completionSection.getByRole('status')).toHaveText(completion.saved);
  expect(await storedProgress(page)).toEqual(expectedProgress);

  await page.reload();
  await expect(completionSection.getByRole('status')).toHaveText(completion.completed);
  await expect(page.getByRole('button', { name: completion.completedButton })).toBeDisabled();
  expect(await storedProgress(page)).toEqual(expectedProgress);

  await page.getByRole('navigation', { name: 'Switch language' }).getByRole('link', { name: 'Tiếng Việt' }).click();
  await expect(page).toHaveURL(`${bilingualBaseURL}/vi${lessonPath}`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('article')).toHaveAttribute('lang', 'vi');
  const vietnameseCompletion = completionStatus.vi;
  const vietnameseSection = page.getByRole('heading', { name: vietnameseCompletion.heading }).locator('xpath=..');
  await expect(vietnameseSection.getByRole('status')).toHaveText(vietnameseCompletion.completed);
  await expect(page.getByRole('button', { name: vietnameseCompletion.completedButton })).toBeDisabled();
  await expect(page.getByRole('link', { name: /previous lesson|next lesson|bài trước|bài tiếp theo/i })).toHaveCount(0);
  await expect(page.getByText(/in progress/i)).toHaveCount(0);
  expect(await storedProgress(page)).toEqual(expectedProgress);

  await page.goto(`${bilingualBaseURL}/vi${bookPath}`);
  const progressPanel = page.getByRole('region', { name: 'Tiến độ trên thiết bị' });
  await expect(progressPanel.getByRole('status')).toHaveText('Đã hoàn thành 1 bài học trên thiết bị này.');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    progressPanel.getByRole('button', { name: 'Xuất tiến độ' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('learning-progress.json');
  const exportedText = await downloadText(download);
  expect(JSON.parse(exportedText) as unknown).toEqual(expectedProgress);

  await page.evaluate((key) => window.localStorage.removeItem(key), progressStorageKey);
  await page.reload();
  await expect(progressPanel.getByRole('status')).toHaveText('Chưa có bài học hoàn thành trên thiết bị này.');
  await progressPanel.locator('input[type="file"]').setInputFiles({
    name: 'database-progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exportedText),
  });
  await expect(progressPanel.getByRole('status')).toHaveText('Đã nhập thêm 1 bài học (tổng cộng 1).');
  expect(await storedProgress(page)).toEqual(expectedProgress);

  await page.evaluate(
    ({ progressKey, recoveryKey, raw }) => {
      window.localStorage.setItem(progressKey, raw);
      window.localStorage.removeItem(recoveryKey);
    },
    { progressKey: progressStorageKey, recoveryKey: recoveryStorageKey, raw: '{bad legacy data}' },
  );
  await page.reload();
  await expect(progressPanel.getByRole('status')).toHaveText(
    'Không thể đọc tiến độ đã lưu. Dữ liệu gốc được giữ nguyên; một tệp nhập hợp lệ có thể thay thế sau khi lưu bản sao khôi phục.',
  );
  await progressPanel.locator('input[type="file"]').setInputFiles({
    name: 'database-progress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(expectedProgress)),
  });
  await expect(progressPanel.getByRole('status')).toHaveText('Đã nhập thêm 1 bài học (tổng cộng 1).');
  expect(await page.evaluate((key) => window.localStorage.getItem(key), recoveryStorageKey)).toBe('{bad legacy data}');
  const [recoveryDownload] = await Promise.all([
    page.waitForEvent('download'),
    progressPanel.getByRole('button', { name: 'Tải bản sao khôi phục' }).click(),
  ]);
  expect(recoveryDownload.suggestedFilename()).toBe('learning-progress-recovery.json');
  expect(await downloadText(recoveryDownload)).toBe('{bad legacy data}');
});

test('published-copy Database lesson renders substantive English and Vietnamese content', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${bilingualBaseURL}/en${lessonPath}`);
  await expect(page.locator('h1')).toHaveText('Relational foundations');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectSubstantiveLesson(page, 'en');

  await page.goto(`${bilingualBaseURL}/vi${lessonPath}`);
  await expect(page.locator('h1')).toHaveText('Nền tảng quan hệ');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expectSubstantiveLesson(page, 'vi');
});

test('EN-only Database lesson fallback keeps localized VI book context and English lesson canonical metadata', async ({
  page,
}) => {
  await page.goto(`${englishOnlyBaseURL}/vi${bookPath}`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByText('Sách này hiện chỉ có bằng tiếng Anh.', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Cơ sở dữ liệu', exact: true })).toBeVisible();
  const localizedRoadmap = page.locator('#book-roadmap');
  await expect(localizedRoadmap.getByRole('heading', { level: 2, name: 'Lộ trình', exact: true })).toBeVisible();
  await expect(localizedRoadmap.getByRole('heading', { level: 3 })).toHaveCount(0);
  await expect(localizedRoadmap).toContainText('Cuốn sách nhập môn này bắt đầu với mô hình quan hệ');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/vi\/books\/database$/);
  const fallbackSearch = page.getByRole('region', { name: 'Tìm trong sách này' });
  await fallbackSearch.getByRole('searchbox', { name: 'Tìm bài học hiện có' }).fill('relational foundations');
  await fallbackSearch.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(fallbackSearch.getByRole('status')).toHaveText('Tìm thấy 1 bài học');
  await expect(fallbackSearch.getByText('(Nội dung tiếng Anh)')).toBeVisible();
  await expect(
    fallbackSearch.getByRole('link', { name: 'Bắt đầu bài học: Relational foundations', exact: true }),
  ).toHaveAttribute('href', `/vi${lessonPath}`);
  await expect(page.locator('link[rel="alternate"][hreflang="vi"]')).toHaveAttribute('href', '/vi/books/database');
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', '/en/books/database');

  await page.goto(`${englishOnlyBaseURL}/vi${lessonPath}`);

  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('article')).toHaveAttribute('lang', 'en');
  await expect(page.locator('h1')).toHaveText('Relational foundations');
  const lessonFallback = page.getByText('Bài học này hiện chỉ có bằng tiếng Anh.', { exact: true });
  await expect(lessonFallback).toHaveAttribute('role', 'status');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/en\/books\/database\/lessons\/01-relational-foundations$/,
  );
  await expect(page.locator('link[rel="alternate"][hreflang="vi"]')).toHaveCount(0);
  await expectSubstantiveLesson(page, 'en', 'vi');
});

test('EN-only VI fallback localizes reader controls on direct load and client navigation', async ({ page }) => {
  const fallbackLessonUrl = `${englishOnlyBaseURL}/vi${lessonPath}`;
  const englishCanonicalUrl = `/en${lessonPath}`;

  await page.setViewportSize({ width: 320, height: 844 });
  await installClipboardStub(page);
  await page.goto(fallbackLessonUrl);
  await expectVietnameseFallbackLanguageBoundary(page, 'incomplete');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', englishCanonicalUrl);
  await expect(page.locator('link[rel="alternate"][hreflang="vi"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Đánh dấu bài học đã hoàn thành', exact: true }).click();
  await expectVietnameseFallbackLanguageBoundary(page, 'saved');

  await page.goto(`${englishOnlyBaseURL}/en${lessonPath}`);
  const englishArticle = page.locator('article[lang="en"]');
  await expect(englishArticle).toBeVisible();
  await expectCodeUiLanguage(englishArticle, 'en', 'Copy code');
  await page.getByRole('navigation', { name: 'Switch language' }).getByRole('link', { name: 'Tiếng Việt' }).click();
  await expect(page).toHaveURL(fallbackLessonUrl);
  await expectVietnameseFallbackLanguageBoundary(page, 'completed');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', englishCanonicalUrl);
  await expect(page.locator('link[rel="alternate"][hreflang="vi"]')).toHaveCount(0);

  await page.goto(`${englishOnlyBaseURL}/vi${bookPath}`);
  const lessonList = page.getByRole('list', { name: 'Bài học hiện có' });
  const lessonLink = lessonList.getByRole('link', {
    name: 'Bắt đầu bài học: Relational foundations',
    exact: true,
  });
  await expect(lessonLink).toHaveAttribute('href', `/vi${lessonPath}`);
  await lessonLink.click();
  await expect(page).toHaveURL(fallbackLessonUrl);
  await expectVietnameseFallbackLanguageBoundary(page, 'completed');
});
