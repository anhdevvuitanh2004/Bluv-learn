# S2 transfer and account-flow review

Reviewed 2026-12-15 in Orca Browser against the isolated S2 fixture application. The preview used its disposable PostgreSQL 17.4 cluster over a private socket. No production account, mail provider, or OAuth provider was used.

## Visual review

- Reviewed the Vietnamese profile, guest-progress transfer, export, and deletion sections at a 390 CSS-pixel app width. The profile uses a clear page title and labeled definition list; locale selection and save action are grouped together, and the transfer and deletion actions sit in separate cards with explanatory copy. The import and export buttons have specific accessible names.
- Reviewed the Vietnamese fixture lesson at 390 CSS pixels. Its editorial headings, metadata, expandable section list, bordered example, named copy control, and completion action remain readable in one column. The app body and main measured 390 pixels with no app-content overflow.
- The Orca dev surface reported a 784-pixel document width because its `nextjs-portal` occupied 784 pixels. The app content remained 390 pixels wide; this portal width is recorded as development-tool chrome, not product overflow.
- The dark forest and teal palette, serif lesson headings, rounded account cards, and restrained spacing read consistently across the account and lesson screens. Account entry uses a short entrance animation; reduced-motion behavior is covered by the existing EN/VI browser tests.
- The Next development tools emitted repeated inline-style CSP console messages after navigation. They were associated with the dev harness; no application exception was observed.

## Verification-link state correction

During a synthetic Vietnamese signup, the first captured verification link redirected with both `email_verified=true` and an error code. The page incorrectly displayed the success message, and the following sign-in confirmed that the account was still unverified. This exposed a real status-message defect.

The account route now gives any verification error precedence over the success query and shows localized recovery guidance without echoing the error code. `pnpm test:e2e:s2-auth --grep 'verification callback errors do not claim success'` first failed in both locales against the old behavior and then passed 2/2 after the correction. The existing signup-to-verification flow still checks the successful localized callback.

After the change, the Orca Browser snapshot showed the Vietnamese expired-link message in the status region, with an available email field and resend action. No token or password was included in this evidence.

This was an Orca Browser visual review. VoiceOver was not performed, per the owner's direction.

## Screenshots

![Vietnamese profile and transfer controls at 390 CSS pixels](profile-transfer-mobile-390.png)

![Vietnamese lesson at 390 CSS pixels](lesson-mobile-390.png)

![Localized expired verification state](expired-verification-vi.png)

## Cancellation proof URL cleanup

The deletion link carries its one-time proof in the URL fragment so the browser does not send it in the document request. The EN/VI cancellation E2E found that the page could still leave that fragment in the address bar after extracting it. The page now copies the proof into memory, removes the fragment with `history.replaceState`, then submits it only in the same-origin JSON POST body. The focused EN/VI deletion/cancellation E2E passed 2/2 after the fix.
