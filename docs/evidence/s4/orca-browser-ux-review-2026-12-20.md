# S4 Orca Browser UX review — 2026-12-20

Read-only review of the local S4 preview at `http://127.0.0.1:3210`. No material visual or navigation findings.

## Policy pages

Visited all six routes at desktop **1440×900** and mobile **390×844 CSS pixels** (iPhone emulation, DPR 3):

- `/en/privacy`, `/en/terms`, `/en/about`
- `/vi/privacy`, `/vi/terms`, `/vi/about`

Each page showed the expected localized title and `html lang`, one H1 followed by ordered section headings, and footer links targeting the same locale’s Privacy, Terms, and About routes. Main and footer content had no horizontal overflow at either size: both measured 1344 CSS pixels wide at desktop and 390 at mobile. The mobile header navigation wrapped onto two rows and remained within the viewport. A footer click from Vietnamese About to Vietnamese Terms navigated correctly. On Vietnamese Privacy, the first Tab focused the localized skip-to-main link.

Representative screenshots were inspected for English Privacy at 1440×900 and Vietnamese About at 390×844. The pages displayed a clear card hierarchy and a visible local-preview/draft-review notice.

## Certificate states

An invented, non-recorded verification code at `/{locale}/verify/{fabricated-code}` produced a localized generic not-found page with Bookshelf and policy navigation and no personal information. The corresponding English public verification API GET returned 404 with only `certificate_not_found`.

Anonymous GETs of `/en/account/certificates` and `/vi/account/certificates` redirected to their localized sign-in pages. The issue/eligibility screen was therefore not available without authentication.

## Browser and limitations

- Orca CLI: **1.4.313**; embedded desktop Chromium: **156.0.8078.129**.
- Navigations repeatedly logged Next development-harness CSP warnings: inline styles were blocked by `style-src`. These are recorded as local dev-harness output, not production behavior.
- No credentials were entered. No account, consent, issuance, revocation, or database state was changed or inspected; no real certificate code was used. The issue screen for an authenticated learner was not reviewed.
- No tests/builds were run for this visual review. No VoiceOver pass, human editorial review, or qualified legal review is claimed. This review does not establish WCAG conformance or publication approval.

The review left the Orca tab at `/en/privacy`; the viewport was reset to the browser default.
