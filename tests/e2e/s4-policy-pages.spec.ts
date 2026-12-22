import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const copies = {
  en: {
    nav: 'Site information',
    privacy: 'Privacy',
    terms: 'Terms',
    aboutLink: 'About',
    titles: { privacy: 'Privacy', terms: 'Terms of use', about: 'About Bluv-learn' },
    disclaimer: 'It is not an accredited qualification',
    language: 'Tiếng Việt',
  },
  vi: {
    nav: 'Thông tin trang web',
    privacy: 'Quyền riêng tư',
    terms: 'Điều khoản',
    aboutLink: 'Giới thiệu',
    titles: { privacy: 'Quyền riêng tư', terms: 'Điều khoản sử dụng', about: 'Về Bluv-learn' },
    disclaimer: 'Đây không phải văn bằng được công nhận',
    language: 'English',
  },
} as const;

const viewports = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
  { width: 320, height: 844 },
];

for (const locale of ['en', 'vi'] as const) {
  const copy = copies[locale];
  for (const pageName of ['privacy', 'terms', 'about'] as const) {
    test(`${locale} ${pageName} page is localized, keyboard navigable, and fits supported widths`, async ({ page }) => {
      for (const viewport of viewports) {
        await page.setViewportSize(viewport);
        const response = await page.goto(`/${locale}/${pageName}`, { waitUntil: 'domcontentloaded' });
        expect(response?.status()).toBe(200);
        expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
        expect(response?.headers()['content-security-policy']).not.toContain("default-src 'none'");
        await expect(page.getByRole('main')).toBeVisible();
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(copy.titles[pageName]);

        const hierarchy = await page
          .getByRole('main')
          .evaluate((main) =>
            Array.from(main.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((heading) =>
              Number(heading.tagName.slice(1)),
            ),
          );
        expect(hierarchy[0]).toBe(1);
        expect(hierarchy.filter((level) => level === 1)).toHaveLength(1);
        expect(hierarchy.every((level, index) => index === 0 || level <= hierarchy[index - 1]! + 1)).toBe(true);

        const dimensions = await page.getByRole('main').evaluate((main) => ({
          clientWidth: main.clientWidth,
          scrollWidth: main.scrollWidth,
          viewportWidth: window.innerWidth,
        }));
        expect(dimensions.clientWidth).toBeLessThanOrEqual(viewport.width);
        expect(dimensions.scrollWidth).toBeLessThanOrEqual(viewport.width);
        expect(dimensions.viewportWidth).toBe(viewport.width);
        const footerDimensions = await page.getByRole('contentinfo').evaluate((footer) => ({
          clientWidth: footer.clientWidth,
          scrollWidth: footer.scrollWidth,
        }));
        expect(footerDimensions.clientWidth).toBeLessThanOrEqual(viewport.width);
        expect(footerDimensions.scrollWidth).toBeLessThanOrEqual(viewport.width);

        const policyNav = page.getByRole('navigation', { name: copy.nav });
        await expect(policyNav.getByRole('link', { name: copy.privacy })).toHaveAttribute('href', `/${locale}/privacy`);
        await expect(policyNav.getByRole('link', { name: copy.terms })).toHaveAttribute('href', `/${locale}/terms`);
        await expect(policyNav.getByRole('link', { name: copy.aboutLink })).toHaveAttribute('href', `/${locale}/about`);

        if (pageName === 'terms') await expect(page.getByText(copy.disclaimer, { exact: false })).toBeVisible();

        if (viewport.width === 1440) {
          const results = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze();
          expect(
            results.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact ?? '')),
          ).toEqual([]);

          await page.keyboard.press('Tab');
          await expect(page.locator(':focus')).toHaveAttribute('class', 'skip-link');
        }
      }
    });
  }
}
