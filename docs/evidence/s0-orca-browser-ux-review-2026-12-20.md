# S0 keyboard and Orca Browser UX review

Date: 2026-12-20 (Asia/Ho_Chi_Minh)

## Scope and method

Reviewed the current local S0 empty bookshelf and S1 fixture lesson through Orca's embedded browser using `scripts/run-e2e-fixture-app.mjs`. The runner copied only its allowlisted synthetic fixture into temporary app directories and bound its apps and readiness endpoint to loopback ports 3100–3105. No account, production data, provider credential, or external service was used. The owner accepted Orca Browser for local UX review and waived further VoiceOver review; this is not a VoiceOver pass or a formal accessibility-conformance claim.

## Observations

- The EN and VI empty shelves expose a page heading, localized empty-state status, language switch, account/sign-in links, theme action, and policy navigation in the accessibility tree. No book or draft card appeared in the empty catalog.
- On the EN empty shelf, the first Tab focused “Skip to main content.” Pressing Enter changed the URL fragment to `#main-content` and focused the `main` element. Further Tab presses followed the Bookshelf, language, account-profile, sign-in, and theme controls in order.
- With the theme button focused, Space changed the theme from light to dark and changed its accessible action from “Use dark theme” to “Use light theme”; a second Space restored light mode. The selected state was stored under the versioned local preference key; reload persistence is covered by the automated S0 E2E tests.
- The synthetic lesson's language link changed `/en/books/s1-fixture-book/lessons/01-guest-progress` to `/vi/books/s1-fixture-book/lessons/01-guest-progress`, preserving the locale-neutral lesson identity and the fixture's existing completion state. The page headings, navigation, metadata, and completion labels were localized in Vietnamese.
- At 390×844, `innerWidth` was 390 and document/client/scroll/main widths were 375 CSS pixels. At 320×780, `innerWidth` and scroll width were 320 pixels, client width was 305 pixels because of the 15-pixel vertical scrollbar, and main width was 320 pixels. No horizontal overflow was present at either viewport.
- No material visual or keyboard-navigation issue was observed in these sampled routes. The dev fixture console emitted its known CSP inline-style diagnostics; console cleanliness is not claimed.

## Captures

- [EN empty shelf, initial light theme](s0-orca-browser-ux-review-2026-12-20/en-empty-shelf-initial.png)
- [EN empty shelf, keyboard-selected dark theme](s0-orca-browser-ux-review-2026-12-20/en-empty-shelf-dark.png)
- [EN empty shelf, restored light theme](s0-orca-browser-ux-review-2026-12-20/en-empty-shelf-light.png)
- [VI fixture lesson after locale navigation](s0-orca-browser-ux-review-2026-12-20/vi-reader-skip-link-focus.png)

The runner received SIGTERM after review and completed its own shutdown. Its temporary app copies were removed; ports 3100–3105 were verified free. Automated S0/S1 Playwright coverage remains recorded separately; this manual review adds a fresh keyboard check for the current shared controls and routes.
