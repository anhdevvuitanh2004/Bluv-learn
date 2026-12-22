import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const databasePreviewBaseURL = 'http://127.0.0.1:3104';
const englishOnlyPreviewBaseURL = 'http://127.0.0.1:3105';
const databasePath = '/books/database';
const lessonPath = `${databasePath}/lessons/01-relational-foundations`;

const surfaces = [
  {
    id: 'overview-en',
    surface: 'overview',
    locale: 'en',
    contentLocale: 'en',
    baseURL: databasePreviewBaseURL,
    route: `/en${databasePath}`,
  },
  {
    id: 'overview-vi',
    surface: 'overview',
    locale: 'vi',
    contentLocale: 'vi',
    baseURL: databasePreviewBaseURL,
    route: `/vi${databasePath}`,
  },
  {
    id: 'reader-en',
    surface: 'reader',
    locale: 'en',
    contentLocale: 'en',
    baseURL: databasePreviewBaseURL,
    route: `/en${lessonPath}`,
  },
  {
    id: 'reader-vi',
    surface: 'reader',
    locale: 'vi',
    contentLocale: 'vi',
    baseURL: databasePreviewBaseURL,
    route: `/vi${lessonPath}`,
  },
  {
    id: 'reader-vi-en-fallback',
    surface: 'reader',
    locale: 'vi',
    contentLocale: 'en',
    baseURL: englishOnlyPreviewBaseURL,
    route: `/vi${lessonPath}`,
  },
] as const;

const viewports = [
  { profile: 'desktop', width: 1440, height: 900 },
  { profile: 'mobile', width: 390, height: 844 },
] as const;

for (const surface of surfaces) {
  for (const viewport of viewports) {
    test(`S1 axe scan: ${surface.id} at ${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const response = await page.goto(`${surface.baseURL}${surface.route}`);
      expect(response?.status(), `${surface.route} must render successfully`).toBe(200);
      await expect(page.getByRole('main')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', surface.locale);

      if (surface.surface === 'reader') {
        await expect(page.locator('article')).toHaveAttribute('lang', surface.contentLocale);
        if (surface.id === 'reader-vi-en-fallback') {
          await expect(page.getByText('Bài học này hiện chỉ có bằng tiếng Anh.', { exact: true })).toBeVisible();
        }
        await expect(page.locator('article pre:not([tabindex="0"])')).toHaveCount(0);
      }

      await page.getByRole('main').evaluate(async (main) => {
        await Promise.all(
          main.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)),
        );
      });

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const report = {
        ...results,
        metadata: {
          surface: surface.surface,
          locale: surface.locale,
          contentLocale: surface.contentLocale,
          route: surface.route,
          viewport: { width: viewport.width, height: viewport.height },
        },
      };
      const reportName = `axe-s1-${surface.id}-${viewport.profile}-${viewport.width}x${viewport.height}.json`;
      const reportBody = JSON.stringify(report, null, 2);
      const reportPath = resolve('test-results', reportName);
      await mkdir(resolve('test-results'), { recursive: true });
      await writeFile(reportPath, `${reportBody}\n`, 'utf8');
      await testInfo.attach(reportName, {
        body: Buffer.from(reportBody),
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
