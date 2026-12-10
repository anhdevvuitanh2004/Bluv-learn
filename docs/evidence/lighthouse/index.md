# S0 Lighthouse accessibility reports

## Run metadata

- Run completed: 2026-12-10 07:29:32 +07 (Asia/Ho_Chi_Minh), based on Lighthouse CLI output timestamps.
- Chrome: Google Chrome 159.0.8154.58 (`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`).
- Lighthouse CLI: 13.8.0, run ephemerally with `npx --yes --package=lighthouse@13.8.0 lighthouse`; verified from the official npm registry package at [registry.npmjs.org/lighthouse](https://registry.npmjs.org/lighthouse/-/lighthouse-13.8.0.tgz), maintained at [GoogleChrome/lighthouse](https://github.com/GoogleChrome/lighthouse).
- Runtime used for the CLI: Node.js v25.4.0 and npm 11.7.0. No dependency or lockfile was added or changed for Lighthouse.
- Scope: `--only-categories=accessibility`; 77 accessibility audit references per report. No numeric score gate applies.
- Desktop emulation: 1440×900, desktop preset, device scale factor 1. Mobile emulation: 390×844, mobile form factor, device scale factor 1.
- The isolated supervisor was left running. The Next.js development tools portal was not disabled or hidden. Earlier keyboard review records its 784px document scroll width and extra tab stop in this development harness; see [S0 accessibility evidence](../s0-accessibility.md). The fixture response included its configured Content-Security-Policy header, which was not bypassed. No Lighthouse runtime error or CSP-related interruption was observed, and all eight reports have zero failed accessibility audits. Lighthouse was restricted to the Accessibility category, so no separate console-error or CSP audit was run and CSP console warnings are not ruled out.

## Results

Each report has a 100 accessibility score. All 77 audit references were evaluated: bookshelf routes have 23 passing binary audits, fixture lesson routes have 24, every route has zero failed binary audits and 10 manual audits, and 43 (lesson) or 44 (bookshelf) audits were not applicable.

| Route                                                                                  | Viewport         | Score | Passing | Failed | Manual | Not applicable | JSON                                           | HTML                                           |
| -------------------------------------------------------------------------------------- | ---------------- | ----: | ------: | -----: | -----: | -------------: | ---------------------------------------------- | ---------------------------------------------- |
| `/en` (empty bookshelf, `127.0.0.1:3100`)                                              | Desktop 1440×900 |   100 |      23 |      0 |     10 |             44 | [JSON](en-home-desktop-1440x900.report.json)   | [HTML](en-home-desktop-1440x900.report.html)   |
| `/en` (empty bookshelf, `127.0.0.1:3100`)                                              | Mobile 390×844   |   100 |      23 |      0 |     10 |             44 | [JSON](en-home-mobile-390x844.report.json)     | [HTML](en-home-mobile-390x844.report.html)     |
| `/vi` (empty bookshelf, `127.0.0.1:3100`)                                              | Desktop 1440×900 |   100 |      23 |      0 |     10 |             44 | [JSON](vi-home-desktop-1440x900.report.json)   | [HTML](vi-home-desktop-1440x900.report.html)   |
| `/vi` (empty bookshelf, `127.0.0.1:3100`)                                              | Mobile 390×844   |   100 |      23 |      0 |     10 |             44 | [JSON](vi-home-mobile-390x844.report.json)     | [HTML](vi-home-mobile-390x844.report.html)     |
| `/en/books/e2e-sample-book/lessons/01-introduction` (fixture reader, `127.0.0.1:3101`) | Desktop 1440×900 |   100 |      24 |      0 |     10 |             43 | [JSON](en-reader-desktop-1440x900.report.json) | [HTML](en-reader-desktop-1440x900.report.html) |
| `/en/books/e2e-sample-book/lessons/01-introduction` (fixture reader, `127.0.0.1:3101`) | Mobile 390×844   |   100 |      24 |      0 |     10 |             43 | [JSON](en-reader-mobile-390x844.report.json)   | [HTML](en-reader-mobile-390x844.report.html)   |
| `/vi/books/e2e-sample-book/lessons/01-introduction` (fixture reader, `127.0.0.1:3101`) | Desktop 1440×900 |   100 |      24 |      0 |     10 |             43 | [JSON](vi-reader-desktop-1440x900.report.json) | [HTML](vi-reader-desktop-1440x900.report.html) |
| `/vi/books/e2e-sample-book/lessons/01-introduction` (fixture reader, `127.0.0.1:3101`) | Mobile 390×844   |   100 |      24 |      0 |     10 |             43 | [JSON](vi-reader-mobile-390x844.report.json)   | [HTML](vi-reader-mobile-390x844.report.html)   |

The 10 manually scored Lighthouse audits require human review; they are not represented by the numeric score. These automated reports do not establish WCAG conformance or replace keyboard and VoiceOver review.
