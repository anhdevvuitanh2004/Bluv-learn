# S2 account entry: Orca Browser review

Reviewed 2026-12-14 in the isolated, local S2 fixture app at http://127.0.0.1:3210. The runner used its temporary PostgreSQL 17.4 cluster over a private socket; no external email or OAuth provider was contacted.

## Pages and viewports

- English sign-up at desktop 1440 × 900, in system dark mode and a light theme preview.
- Vietnamese sign-up at mobile 390 × 844 and 320 × 844.
- Orca Browser snapshots showed one page H1, localized labels and action text, and a coherent account form. The form fields and primary action have 46px minimum height. The paper surface, teal accent, rounded controls, and centered single-column card remain legible at all checked sizes.
- The card uses a 360ms account-arrive entrance. Inputs and the primary action have restrained focus/hover transitions; status feedback uses a 180ms account-message-arrive animation. The reduced-motion browser tests confirm the card animation is removed for both locales, and the CSS explicitly removes status animation under reduced motion.
- In a synthetic Vietnamese sign-up, the localized check-your-email status appeared in #account-form-message with role=status and aria-live=polite; Orca Browser reported the 180ms feedback animation finished. The synthetic account and captured message were held only in the disposable fixture database and removed when the runner stopped.

At 390px, the app body, main, and document widths were 390px. At 320px, the app body and main were 320px with no app-content overflow. documentElement.scrollWidth was 390px because Next.js Dev Tools mounted a 390px nextjs-portal below the page viewport (top at y=844); that dev-only portal is outside the app layout and does not overlap the page. It is visible at the bottom of the 320px development screenshot and is not treated as a product layout defect.

## Verification

After the account UI polish, pnpm exec prettier --check src/app/globals.css and git diff --check passed. pnpm test:e2e:s2-auth passed all 11 tests, including English and Vietnamese entry/reduced-motion cases, and pnpm build passed. The runner stopped its private PostgreSQL cluster, removed its temporary root, and left ports 3210/3215 free; S1 listeners on 3100–3105 remained running.

This was a visual and responsive Orca Browser review. VoiceOver was not performed, per the owner’s direction.

## Screenshots

![English sign-up, light theme, desktop](en-signup-desktop.png)

![English sign-up, system dark theme, desktop](en-signup-desktop-dark.png)

![Vietnamese sign-up, mobile 390px](vi-signup-mobile-390.png)

![Vietnamese sign-up, mobile 320px](vi-signup-mobile-320.png)

![Vietnamese sign-up status, mobile 320px](vi-signup-status-mobile-320.png)
