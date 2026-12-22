# S1 Orca Browser UX review — 2026-12-20

This review supplements the interrupted 2026-12-12 report at `ux-review-2026-12-12.md`. It completes the route and visual checks listed below; it does not claim fresh VoiceOver or screen-reader testing.

## Setup

- Reviewed the local S1 fixture through Orca Browser 1.4.313, using an iPhone 15 viewport of 393 × 852 CSS pixels.
- Started `scripts/run-e2e-fixture-app.mjs` with Node.js 24.24.0. The fixture managed the isolated 3100–3105 port range and used synthetic content. The working tree was dirty; screenshots show this local tree, not a committed revision.
- The separate S4 fixture on ports 3210/3215 was left running and untouched. No account, progress, or theme preference was changed during this review.

## Routes inspected

| Route                                                                       | Result | Observation                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `http://127.0.0.1:3100/en`                                                  | 200    | Empty English shelf with its heading and explanation; no book links.                                                                                                                                                                                                                                            |
| `http://127.0.0.1:3100/vi`                                                  | 200    | Empty Vietnamese shelf with localized heading and explanation; no book links. At 393 px, document width and client width were both 393 px.                                                                                                                                                                      |
| `http://127.0.0.1:3103/en/books/s1-fixture-book/lessons/01-guest-progress`  | 200    | Published fixture lesson and English navigation rendered. The page had no horizontal overflow at 393 px; `main` measured 393 px and `article` 361 px. Existing same-device completion was visible and left unchanged.                                                                                           |
| `http://127.0.0.1:3103/vi/books/s1-fixture-book/lessons/01-guest-progress`  | 200    | Vietnamese title, navigation, and lesson section names rendered with `html[lang=vi]`; no page-level overflow at 393 px. The existing same-device completion was left unchanged.                                                                                                                                 |
| `http://127.0.0.1:3101/vi/books/e2e-sample-book`                            | 200    | English-only fixture showed the Vietnamese fallback notice.                                                                                                                                                                                                                                                     |
| `http://127.0.0.1:3103/en/books/database`                                   | 404    | Draft Database remained unavailable in the public S1 fixture; the error page exposed a working “Bookshelf” recovery link to `/en`.                                                                                                                                                                              |
| `http://127.0.0.1:3105/vi/books/database/lessons/01-relational-foundations` | 200    | The isolated fallback preview showed the Vietnamese notice “Bài học này hiện chỉ có bằng tiếng Anh.” and English lesson content with `article[lang=en]`; at 393 px, document, client, and main widths were all 393 px, and article width was 361 px. This is a preview route, not public Database availability. |

At the 393 px viewport, navigation wrapped cleanly, the lesson contents control remained usable, and the Vietnamese fixture had no raw `none` prerequisite sentinel or lesson-ID strings in its rendered text. Existing captures at 320 × 844 remain in this directory; 320 px was not re-emulated in this pass. The existing `interaction-skip-focus-en-1440.png` shows the visible 3 px skip-link focus outline. Orca's browser page stayed in the background during this pass, so a synthetic Tab press did not establish a fresh actual-focus result; this review does not claim a new keyboard-focus pass.

## Saved screenshots

- `orca-browser-vi-empty-shelf-393x852-2026-12-20.png`
- `orca-browser-vi-s1-lesson-393x852-2026-12-20.png`

Orca's Next.js development fixture emitted repeated CSP inline-style warnings while routes loaded. They were not reproduced against a production build here and are recorded as a development-harness limitation, not as production CSP evidence. The inspected routes otherwise rendered without browser navigation errors.

## Teardown

The S1 runner was stopped with Ctrl-C and exited 0. `lsof -nP -iTCP:3100-3105 -sTCP:LISTEN` returned no listeners, and no `run-e2e-fixture-app.mjs` process remained. The S4 preview remained on 3210/3215.

## Follow-up: visible keyboard focus — 2026-12-22

- Rechecked the English S1 fixture overview in Orca Browser 1.4.315 at a 393 × 852 CSS-pixel mobile viewport. After clicking the page heading to activate the document, Tab moved through the search field and Search button to “Start lesson: Build a Tiny Index”; the active link matched `:focus-visible` and rendered the existing global solid 3 px outline with a 3 px offset in the theme focus color (`rgb(164, 66, 19)`). The earlier absent outline was caused by the background document not having keyboard focus; no product CSS change was needed.
- Pressing Enter navigated to `/en/books/s1-fixture-book/lessons/01-guest-progress`. The follow-up capture is [the focused CTA screenshot](orca-browser-start-lesson-focus-en-393x852-2026-12-22.png). This is synthetic fixture state only.
- The fixture was stopped with Ctrl-C; `lsof -nP -iTCP:3100-3105 -sTCP:LISTEN` returned no listeners and no `run-e2e-fixture-app.mjs` process remained.
