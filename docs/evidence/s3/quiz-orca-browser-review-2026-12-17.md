# S3 quiz UI review with Orca Browser — 2026-12-17

## Scope

This was a local UI review of the synthetic published `s1-fixture-book` quiz, not the Database draft or the S3 release-candidate gate. I used the Orca Browser tab scoped to `s0-implementation`; I did not use Chrome. The isolated fixture runner used local PostgreSQL 17.4 with TCP listening disabled and a disposable database. The recorded PostgreSQL 18.7 lab evidence remains separate. No real email or provider was used, and no credential or verification token is retained here.

## Routes and interaction

- Opened the lesson quiz in English at `http://127.0.0.1:3210/en/books/s1-fixture-book/lessons/01-guest-progress/quiz` and in Vietnamese at `http://127.0.0.1:3210/vi/books/s1-fixture-book/lessons/01-guest-progress/quiz` after signing in with a newly created synthetic `example.test` account and the local capture-mail fixture.
- Confirmed guest navigation first reaches the localized sign-in form. The signed-in quiz presents a labeled region, heading, lesson and final-test navigation, quiz rules, ten fieldsets, four labeled radio choices per question, and a submit button. No answer was submitted during this visual review.
- Keyboard check in Vietnamese: focused the first radio and pressed ArrowDown; focus moved to the next choice and that choice became selected. The focused input matched `:focus-visible`.
- The 390 × 844 mobile view showed the app `main` at 390 px, header/form at 358 px, radio labels at 50 px minimum, and submit button at 47 px. At 320 × 844, the app `main` was 320 px, header/form 288 px, radio labels 50–76 px, and submit button 47 px. In both sizes `document.body.scrollWidth` matched the viewport client width; the app content had no horizontal overflow.
- Orca's mobile harness reported a 784 px visual viewport/document surface while `document.documentElement.clientWidth`, body width, and app bounds remained 390 px or 320 px. This is recorded separately from app overflow, consistent with the previously observed development-portal surface.
- The desktop screenshot showed the quiz hero, concise rules, and the start of the question list in one coherent card layout. Existing dedicated S3 Playwright coverage includes axe scans for both locales; that suite was not rerun during this review.

## Observations and limits

- The Next.js development portal emitted repeated inline-style CSP console messages, as in the earlier S2 local preview.
- During route navigation, the dev runner logged two `Error: aborted` / `ECONNRESET` uncaught-exception traces; the page remained usable and the runner later exited cleanly, but the source of those dev-server traces was not diagnosed. Treat them as an open local-development observation, not as a production finding or a clean-console claim.
- This review did not test VoiceOver or certify accessibility conformance. It supplements the existing axe/E2E evidence and does not close the S3 release-candidate gate, independent Vietnamese editorial review, or publication gate.

## Teardown

I closed only the Orca Browser tab created for this review and sent SIGINT to its exact fixture-runner session. The runner reported `server stopped` and confirmed its temporary PostgreSQL cluster offline. The `/private/tmp/bluv-s3-quiz-uONuXo` root was absent afterward, ports 3210–3215 had no listeners, and Orca listed no ports for the worktree. Existing stale S1/S2 browser tabs were left untouched.
