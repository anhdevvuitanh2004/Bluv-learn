# S0 accessibility evidence

Date: 2026-12-10 (Asia/Ho_Chi_Minh)

## Automated Playwright and axe checks

- Command: `pnpm test:e2e`
- Runtime: Node.js 24.24.0; Playwright 1.65.2; Chrome for Testing 159.0.8154.6 (Playwright Chromium build v1255); `@axe-core/playwright` 4.14.1.
- Host: macOS 26.4, arm64.
- Latest result: exit code 0; 22 tests passed in 56.4 seconds, with ten axe reports for WCAG 2.0, 2.1, and 2.2 A/AA tags. The axe tests fail on `critical` or `serious` violations.
- Report: `playwright-report/index.html`, with ten attached axe JSON results named `axe-<route>-<viewport-width>.json`. `test-results/.last-run.json` recorded `{"status":"passed","failedTests":[]}`.

| Route and state                                                      | Viewports         | Axe result                        |
| -------------------------------------------------------------------- | ----------------- | --------------------------------- |
| `/en` empty bookshelf                                                | 1440×900, 390×844 | No critical or serious violations |
| `/vi` empty bookshelf                                                | 1440×900, 390×844 | No critical or serious violations |
| `/en/books/e2e-sample-book/lessons/01-introduction` fixture reader   | 1440×900, 390×844 | No critical or serious violations |
| `/vi/books/e2e-sample-book/lessons/01-introduction` English fallback | 1440×900, 390×844 | No critical or serious violations |
| Vietnamese fallback in dark theme                                    | 1440×900, 390×844 | No critical or serious violations |

The E2E suite also checks the shelf-to-lesson keyboard path, localized route metadata and hreflang links, requested-locale `<html lang>`, English fallback article language and visible notice, fallback color tokens, 320/390/1440-pixel overflow, reduced-motion styling, skip link and focus visibility, static favicon response, and health response. It scans answer/explanation sentinels across empty and fixture app response surfaces and fetched assets. These are automated browser assertions, not a manual accessibility sign-off.

## Manual Orca Browser keyboard review

- Review record: 2026-12-10; current uncommitted snapshot at Git HEAD `c12157424c8f5ee227a7cc6eb29fb611f799a3c3`; worktree aggregate fingerprint from the Developer final report `844a61b5deaf912c8355239df44668ac2200514ff5a81c4c02b45b7bf1326b81`; macOS 26.4; Orca `1.4.301`. This was keyboard-only Orca Browser evidence, not VoiceOver evidence.
- From the isolated EN fixture shelf, Tab visibly focused the skip link and Enter moved focus to `main`. Tab order reached Bookshelf, locale, theme, and the fixture book link; Enter opened the EN lesson, and client navigation focused the lesson `h1`.
- At 390×844 and 320×844, the focused skip link bounds were x=16/y=12 and 44px high; the header started at y=84, with no overlap. Body widths matched the viewport widths, and app main had no overflowing descendants.
- At 390×844, keyboard Tab/Enter on the lesson locale link preserved the lesson route, set `html lang=vi`, kept `article lang=en`, showed the Vietnamese fallback notice, and focused the page `h1`. Keyboard theme toggle changed appearance and action label; switching back to EN preserved dark theme and showed “Use light theme”.
- At 1440×900, the bookshelf empty state and lesson reader looked as intended. Lesson MDX lists visibly showed bullets and numbering.
- At narrow sizes the dev-only `nextjs-portal` adds 784px to document/visual viewport scroll width even though body and app content remain within the viewport. The portal also appears in tab order after the route `h1` in this development harness. Treat these as development-tooling noise/limitations, not production app findings.

## Manual review status

- Keyboard-only review: complete. The earlier partial supervised review exercised bookshelf → lesson → locale switch and found three issues: Vietnamese fallback left the outer `html lang` set to English, dark fallback text had insufficient contrast, and `/favicon.ico` returned HTTP 500. The route language, dark palette, and static favicon were corrected, and the latest E2E run passed their regression assertions. The fresh 2026-12-10 Orca Browser keyboard review recorded above covered the isolated fixture shelf/lesson flows at 320×844, 390×844, and 1440×900, including skip link, locale navigation, and theme control. Under the owner's later waiver, this completes the local keyboard/Orca UX review item; it does not claim formal WCAG conformance.
- VoiceOver review: not performed; spoken behavior remains unverified. During this 2026-12-10 evidence pass, the Orca computer attempt returned `screen_locked` and the owner was asked to unlock the Mac. On 2026-12-13 the owner instead directed that no further VoiceOver review be done and accepted Orca Browser as sufficient for local UX review. No VoiceOver pass is claimed.
- Lighthouse Accessibility-only review: complete. Eight JSON/HTML report pairs cover all four required routes at 1440×900 and 390×844 using ephemeral official Lighthouse CLI 13.8.0 with Chrome 159.0.8154.58. All scored 100, with 23 passing binary audits on bookshelf routes or 24 on lesson routes, zero failed binary audits, 10 manual audits, and 43 or 44 not-applicable audits. Reports plus exact route/viewport settings and per-run summaries are in [`lighthouse/`](lighthouse/index.md). No project dependency or lockfile was changed.
- CI artifact retention: the approved `actions/upload-artifact@v7.0.2` action is pinned to full SHA `cf430e030ddbb5b0abf93d22962f4752f3646cd9` and configured for `playwright-report/` with 14-day retention. Run [48468733493](https://github.com/anhdevvuitanh2004/Bluv-learn/actions/runs/48468733493) uploaded `s0-playwright-axe-report` (441,926 bytes), and GitHub reports expiry at `2026-12-24T04:03:47Z`.

This is partial evidence targeting WCAG 2.2 AA, not a conformance claim. VoiceOver remains unverified. The owner's waiver applies only to local UX review; S0 remains incomplete for the separate registry publication/deploy, staging HTTPS smoke, rollback, off-host backup/restore, and production access/release gates.
