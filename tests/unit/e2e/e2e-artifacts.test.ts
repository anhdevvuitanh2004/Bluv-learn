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

describe('required Playwright axe report validation', () => {
  it('requires every locale, route, and viewport axe report', () => {
    const missing = findMissingAxeReports(reportWithAttachments(['axe-en-shelf-390.json']));
    expect(missing).toContain('axe-vi-shelf-390.json');
    expect(missing).toContain('axe-en-lesson-1440.json');
    expect(missing).toContain('axe-vi-fallback-lesson-dark-1440.json');
    expect(missing).toHaveLength(9);
  });

  it('accepts a complete set of required axe reports', () => {
    const names = ['en-shelf', 'vi-shelf', 'en-lesson', 'vi-fallback-lesson', 'vi-fallback-lesson-dark'].flatMap(
      (route) => [390, 1440].map((width) => `axe-${route}-${width}.json`),
    );
    expect(findMissingAxeReports(reportWithAttachments(names))).toEqual([]);
  });
});
