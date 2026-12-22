# S2 GitHub sign-in UI review and correction record

**Date:** 2026-12-20. **Scope:** Localized GitHub sign-in entry points, callback-failure feedback, and Orca Browser visual review. This is local implementation evidence, not external OAuth verification or human security sign-off.

## Independent review findings

A read-only review of the new S2 GitHub UI found two Minor issues and no blocker, major, or security defect:

1. The provider-availability getter read `process.env` outside the shared Zod-validated environment module.
2. A failed OAuth callback returned to `/account/sign-in?error=oauth_failed`, but the page did not display an explanation.

## Corrections

- Availability is now derived from parsed shared auth environment configuration in `src/shared/env.ts`; the identity facade exposes only a boolean and does not read raw environment variables.
- The localized account page recognizes only the exact `oauth_failed` state and displays translated recovery copy in English and Vietnamese.
- Focused unit coverage checks valid/invalid provider configuration and both localized rendering states. E2E coverage checks callback-error feedback, safe configured-provider initiation, and the no-credential unavailable state in both locales.

## Verification

- Before correction, the callback-error E2E regression failed in both locales because no recovery state was rendered. After correction, the focused GitHub E2E command passed all six EN/VI cases.
- On Node.js 24.24.0/pnpm 12.28.0, `pnpm-native exec playwright test --config playwright.s2-auth.config.ts --grep "GitHub"` passed 6/6 in 25.2 seconds. The test-only configured provider used synthetic fixture configuration and intercepted GitHub navigation; the no-credential path verified the provider is absent and direct initiation is rejected.
- The isolated runner applied migrations, started its app on 3210, and reported `server stopped` plus `Stopped isolated PostgreSQL for S2 auth and confirmed its temporary cluster is offline` at teardown. A subsequent full `pnpm test:e2e:s2-auth` run passed 46/46 in 2.6 minutes; it repeated the GitHub cases alongside signup, locale, profile/progress, import/export, two-account isolation, and deletion flows. The post-run check found no listeners on 3210/3215 and confirmed `/private/tmp/bluv-s2-auth-VBGHaw` was removed.
- The focused identity unit run passed 5/5; `typecheck`, `validate:i18n`, `check:ui-literals` (70 files), scoped lint/Prettier, and the S1 preview-inventory regression passed during the correction work.

## Orca Browser visual review

- Reviewed the actual localized sign-in pages in the isolated S2 app at 320×844 and 799×820 CSS pixels. In both locales the sign-in card, fields, unavailable-provider explanation, and account/navigation links fit within the viewport; at 320px the Vietnamese reset-password link wraps cleanly and no horizontal overflow or clipped text was visible.
- The English `/account/sign-in?error=oauth_failed` accessibility snapshot exposed the expected recovery message in a status region. EN/VI rendering for this callback error remains covered by the focused E2E cases.
- GitHub is correctly presented as unavailable in this local fixture because no provider credentials are configured. No signup/sign-in form was submitted and no external OAuth navigation was performed.
- The configured-provider button screenshots below come from the isolated test-only `github-entry` component fixture, not the complete account-page wrapper; they document the control styling only.
- Orca reported repeated CSP inline-style violations from the local Next development harness while rendering the pages. This review does not claim a clean browser console or establish whether those development-only messages occur in a production build.
- Screenshots: [English sign-in at 320px](github-sign-in-ui-2026-12-20/sign-in-en-unavailable-320.png), [Vietnamese sign-in at 320px](github-sign-in-ui-2026-12-20/sign-in-vi-unavailable-320.png), [English sign-in at 799px](github-sign-in-ui-2026-12-20/sign-in-en-unavailable-desktop.png), [Vietnamese sign-in at 799px](github-sign-in-ui-2026-12-20/sign-in-vi-unavailable-desktop.png), [English synthetic provider button](github-sign-in-ui-2026-12-20/sign-in-en-provider-button-component.png), and [Vietnamese synthetic provider button](github-sign-in-ui-2026-12-20/sign-in-vi-provider-button-component.png).

- The review runner reported `server stopped` and confirmed the temporary PostgreSQL cluster offline. Follow-up checks found 3210/3215 free and `/private/tmp/bluv-s2-auth-hnDq9F` removed.

No real GitHub credentials, external OAuth callback, or real mail were used. Full repository verification remains in progress before the current worktree snapshot is finalized.
