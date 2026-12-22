import { describe, expect, it } from 'vitest';
import { findMissingAxeReports } from '../../../scripts/check-e2e-artifacts.mjs';

function reportWithAttachments(names: string[]) {
  return {
    suites: [
      {
        specs: [
          {
            tests: [
              {
                results: [
                  {
                    attachments: names.map((name) => ({ name, contentType: 'application/json' })),
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

const s0Reports = ['en-shelf', 'vi-shelf', 'en-lesson', 'vi-fallback-lesson', 'vi-fallback-lesson-dark'].flatMap(
  (route) => [390, 1440].map((width) => `axe-${route}-${width}.json`),
);
const s1Reports = ['overview-en', 'overview-vi', 'reader-en', 'reader-vi', 'reader-vi-en-fallback'].flatMap((surface) =>
  [
    { profile: 'desktop', width: 1440, height: 900 },
    { profile: 'mobile', width: 390, height: 844 },
  ].map(({ profile, width, height }) => `axe-s1-${surface}-${profile}-${width}x${height}.json`),
);

describe('required Playwright axe report validation', () => {
  it('requires every locale, route, and viewport axe report', () => {
    const missing = findMissingAxeReports(reportWithAttachments(['axe-en-shelf-390.json']));
    expect(missing).toContain('axe-vi-shelf-390.json');
    expect(missing).toContain('axe-en-lesson-1440.json');
    expect(missing).toContain('axe-vi-fallback-lesson-dark-1440.json');
    expect(missing).toContain('axe-s1-overview-en-desktop-1440x900.json');
    expect(missing).toContain('axe-s1-reader-vi-en-fallback-mobile-390x844.json');
    expect(missing).toHaveLength(s0Reports.length + s1Reports.length - 1);
  });

  it('accepts a complete set of required axe reports', () => {
    const names = [...s0Reports, ...s1Reports];
    expect(findMissingAxeReports(reportWithAttachments(names))).toEqual([]);
  });
});
