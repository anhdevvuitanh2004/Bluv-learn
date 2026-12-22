# Learner experience design

This document defines the learner-facing interaction and visual design for the approved S1 plan and its S2–S4 extensions. The S1 plan was approved by Quản lý on 2026-12-11 for local implementation. This is a design contract, not evidence that proposed screens, VoiceOver behavior, publication, or release gates have passed.

## Context reviewed and evidence boundary

The S1 acceptance plan and product constraints are the source of truth for scope: `/en` and `/vi` remain intentionally empty in production; the Database book stays draft and absent from production catalog, route data, and content inputs; S1 adds only generic published-book reading, bounded book-local search, and same-device completion/import/export. S1 does not add accounts, server progress, quizzes, mastery, or certificates. These constrain the proposed design; they are not claims that release or publication has happened.

The in-progress overview, reader, search, TOC, progress, and styling code was reviewed as source only. That review found an overview header locale link plus a second locale link below search, with only the latter preserving the query; search reports a zero count without a recovery action; and the desktop TOC is sticky and independently scrollable. The direction below resolves those source-level mismatches. It does not certify that the UI behaves as specified.

This document records proposed design guidance and source-level observations only. No browser inspection, tests, screenshots, VoiceOver review, or accessibility scan were performed for this update. Future verification is listed separately under “Future browser review checklist.”

## Experience principles

1. **Teach before asking learners to do.** Put concept prose and a usable mental model first, explain a worked example before its code, then provide guided practice with a result the learner can check.
2. **Keep the next useful action obvious.** A book overview leads into its available lessons. A reader keeps lesson content primary, with orientation and progress controls close by but secondary.
3. **Tell the truth about state.** Opening or scrolling never completes a lesson. S1 progress is completion-only and device-local. A draft is never presented as a public book, and English fallback is never presented as Vietnamese.
4. **Preserve learner context.** Locale changes retain the same book and lesson identity, search intent, and locale-neutral progress where those exist. Keyboard focus moves on route changes but not to script-driven TOC destinations.
5. **Use simple responsive patterns.** Reuse the current editorial system and native controls. Avoid hover-only actions, sticky elements that obstruct focus, and motion that carries essential meaning.

## Page hierarchy and navigation

### Shared shell

- Keep one visible skip link, site identity, localized primary navigation, explicit `en`/`vi` switch, theme control, and one `<main>` landmark per page. Use one page-level `<h1>` and an ordered heading outline beneath it.
- Show exactly one locale switch in the shared header on overview and lesson routes. It keeps the same book and lesson route and carries the submitted overview query when present; do not add a second locale switch below search or in the lesson list.
- The bookshelf is the home destination. A book overview uses a breadcrumb back to the bookshelf. A lesson uses breadcrumbs back to its book overview and bookshelf. Do not introduce routes or destinations that are not present in the published content index.
- Use `<article>` for book and lesson content, named `<nav>` landmarks for global navigation and the lesson TOC, and `<form>` for search and quiz submission. Keep the keyboard order aligned with the visible order.
- The header may wrap into multiple rows on small screens. Keep locale and theme controls visible and independently operable; do not collapse essential navigation into an unlabeled menu.

### Slice map

| Slice        | Learner-facing hierarchy                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S0           | Localized empty bookshelf and shared shell. No sample/coming-soon cards, search over unavailable content, progress, quizzes, or certificates.                                                                                         |
| S1           | Published-only book overview and reader; book-local search, TOC, explicit same-device guest completion, progress import/export, and missing-translation fallback. The Database draft remains outside production inputs and routes.    |
| S2           | The same reading hierarchy with account entry and server-canonical progress. Guest completion import is a distinct, additive sign-in step; quiz and certificate controls are absent.                                                  |
| S3, S3a, S3b | Published book overviews and readers, then signed-in lesson quizzes and a separate final test. Database, Testing, and Working with AI agents content arrive only in their approved slices. Completion and quiz mastery stay distinct. |
| S4           | Version-bound certificate eligibility, issue/download/verification views, and localized Privacy, Terms, and About pages after their dependencies pass.                                                                                |

S5 and later features, including leaderboards, forums, points, badges, and feedback, are outside this design.

## Visual hierarchy and reusable components

### Existing visual language

- Reuse the centered 84rem shell and existing semantic color variables: `--canvas`, `--surface`, `--ink`, `--muted`, `--border`, `--accent`, `--focus`, and the `--fallback-*` set. Light and dark themes must both keep text, borders, controls, status messages, and focus indicators legible.
- Use serif display/section headings, sans-serif body/UI, and monospace code. Set reading prose near 18px with 1.65–1.75 line-height on desktop and at least 16px with 1.6 line-height at narrow widths; keep the article near 68ch. Metadata and TOC use shorter measures and never compete in weight or size with the lesson title. Do not add fonts or dependencies for the reader.
- Follow the existing spacing rhythm (0.5, 0.75, 1, 1.5, 2, and 3rem), rounded surfaces, and clear borders. Use spacing and heading scale to establish priority; do not rely on color, shadows, or icons alone to distinguish content or state.
- Soften the paper-and-teal palette with a low-opacity canvas glow, warm-tinted panel surfaces, and diffuse shadows. Keep card edges and control boundaries visible in both themes; shadows and gradients add depth but never carry meaning.
- Keep motion brief and quiet: use a small entrance fade/lift and restrained hover/pressed transitions, without parallax, looping movement, or layout shifts. Motion is decorative; provide the same content and state without it, and disable nonessential animation and smooth scrolling when `prefers-reduced-motion: reduce` is active.
- Assign tokens consistently: canvas for page background, surface for grouped panels and code containers, ink for primary text, muted for secondary metadata, border for separation, accent for actions, and dedicated fallback tokens for language notices. Meet WCAG AA contrast at minimum: 4.5:1 for normal text and 3:1 for large text, control boundaries, and focus indicators against adjacent colors. Verify every token pairing in both themes; do not infer sufficient contrast from token names.
- Define states explicitly: links remain underlined and gain a clear hover treatment without changing layout; buttons gain a visible hover treatment and pressed feedback; keyboard focus uses a 2–3px offset outline that is not color-only; disabled controls remain legible and explain why they are unavailable. Keep targets at least 44px high/wide where feasible. Do not hide actions behind hover.

### Components and their jobs

| Component                        | Role and visual priority                                                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Site header and breadcrumb       | Stable orientation and locale/theme utilities; secondary to the page title.                                                                                                                                   |
| Book hero                        | Book title and concise introduction first; level and other supplied metadata second. Never invent absent metadata.                                                                                            |
| Lesson roadmap/list              | Ordered route into lessons; each row/card has a descriptive lesson-title link, concise summary, and supplied reading-time/completion cues. No fake or disabled destination links.                             |
| Book-local search                | Labeled, bounded utility directly above its result/list region on the book overview; absent when there are no available lessons.                                                                              |
| Lesson header                    | Book context, lesson title, summary, level, estimated minutes, prerequisites, and verified date when supplied. Do not crowd the title with metadata.                                                          |
| Lesson TOC                       | Named navigation with links to stable top-level lesson section IDs. Static on desktop; native collapsed disclosure on narrow screens.                                                                         |
| Pedagogy section blocks          | Separate, clearly headed blocks for concepts, worked example, guided practice, checkable result, and recap. Prose is primary; code sits inside the relevant explanation or practice.                          |
| Code sample and copy action      | Code is contained in a labeled, independently scrollable region when needed. Use a human-readable language label; keep the copy button with its sample and report success/failure in a polite status message. |
| Fallback notice                  | Persistent, high-contrast notice before the lesson title/body, in the requested interface language. It names the actual content language.                                                                     |
| Completion action/status         | At the end of the complete reading flow. Clearly says whether the lesson is complete and, in S1, whether the state was saved on this device.                                                                  |
| Device progress panel            | Secondary, visibly titled area on the book overview, after learning/navigation content; contains guest-progress explanation and import/export actions. Do not duplicate it on the lesson route.               |
| Search, storage, and form status | Persistent text with a programmatic association to its control. Announce concise updates without moving focus unnecessarily.                                                                                  |

## Book overview

The book overview is the learner's launch point for one book. Its hierarchy is:

1. Breadcrumb: Bookshelf.
2. Book title (`h1`) and localized introduction; optional supplied level or other book metadata below.
3. Lesson-list heading, followed by bounded search and then available lesson links/results. Put this learning action directly after the introduction so the first available lesson is easy to find; render each lesson only once, with its title, summary, reading time, fallback cue, and start action. Search replaces the list contents in this region rather than adding a second, unfiltered list below it.
4. Localized roadmap content, preserving its authored order and explanatory context in a compact section below the available lesson list. A no-results state keeps the book title and roadmap available.
5. Secondary “Device progress” panel, clearly separate from roadmap and search. Identify completion as guest data on this browser/device; place import/export controls here, never in the reading article or lesson route.

Each lesson entry links only to a manifest-listed lesson that exists in the published-book DTO. S1 has one lesson; show that real lesson and no previous/next placeholders. If a future approved published book has no available lessons, retain its overview/roadmap but omit search and lesson actions that cannot work. Do not use a draft marker as a reason to expose draft content.

The bookshelf remains distinct from book-local search. While no production book is published, its S0 empty state remains a localized message and explanation; do not add sample content, coming-soon promises, empty search, or empty progress controls to `/en` or `/vi`.

## Lesson reader layout and table of contents

### Desktop

- At widths where the content fits (target breakpoint about 68rem), put the lesson title and metadata over the reader grid. Below them, place a 14–18rem TOC rail beside an article capped near 68ch, with a generous gap. The shell can use remaining width for outer margins; do not stretch the prose to fill the viewport.
- Keep the desktop TOC static in normal document flow, with no sticky positioning and no independently scrolling rail. Avoid a sticky header or rail that can cover a keyboard-focused link or section. The lesson title and content remain the primary visual column.
- The TOC contains the stable top-level required lesson sections in their reading order. Links point to the same deterministic IDs as the rendered headings. Do not add script-driven focus movement or completion side effects when a TOC link is activated. S1 does not require active-section tracking.

### Mobile and narrow tablet

- When the two columns no longer fit, including at 390px and 320px, use one column. Put a native `<details><summary>` TOC before the article, collapsed initially, with a localized label and clear open/closed state. The article follows immediately and gets the available width.
- Allow page title, metadata, header actions, fallback notices, and controls to wrap. At 320px there is no page-level horizontal scrolling. Only long code regions may scroll horizontally; label them, keep copy controls reachable, and do not make prose scroll sideways.
- Avoid sticky controls on narrow layouts. Preserve the visible focus ring and ensure it is not clipped by cards or viewport edges.

### Stable anchors and navigation

Build TOC links from stable section keys, not translated heading text. Render headings with the same tested deterministic IDs in both locales. Keep the locale-neutral book/lesson IDs stable across translations. S1 has one lesson and no real adjacent destination, so omit previous/next links entirely. Later slices may show descriptive previous/next links only for real adjacent lessons.

## Lesson pedagogy and reading flow

Every lesson has one fixed, bilingual section order with localized headings mapped to the same stable keys:

1. Learning outcomes.
2. Concepts and mental model.
3. Contextual worked example: explain the problem, reasoning, and steps before supporting code.
4. Guided practice: give actionable learner steps.
5. Checkable result: state what success looks like and how to verify it.
6. Common pitfalls and diagnosis.
7. Recap and reflection.
8. Working with AI agents: likely agent errors, review steps, and a useful sample prompt/spec.
9. Authoritative sources with descriptive link labels.

Make the concepts block understandable without code. In the worked example, introduce code only after context and reasoning; in practice, make code optional support for the learner's actions, not the exercise itself. Give practice concrete learner actions and put its checkable expected output in a separately labeled result block immediately after the steps; distinguish output from executable code and let it wrap at narrow widths. Use headings, short explanatory paragraphs, numbered steps, expected output, and concise callouts to support scanning. Do not replace pedagogy with a long code block or decorative “step” styling. The content validator/renderer and S1 E2E acceptance must verify section presence/order and meaningful prose, not infer lesson quality from arbitrary headings alone.

After sources, show the explicit “Mark lesson complete” action and completion status. Opening, reading, scrolling, searching, copying, TOC use, or quiz success never marks a lesson complete. S1 has no “in progress” state. S2 may render server-canonical progress after account sign-in; quiz mastery arrives in S3 and stays separate.

## Search and progress behavior

### Book-local search

- Search lives on the book overview, directly above the lesson list/results. It is local and bounded to the selected published book's learner-safe index of localized titles, summaries, tags, and lesson text; it never searches the root bookshelf, draft content, arbitrary paths, or a server endpoint.
- Provide a persistent localized label, search field, explicit Search submit, and Clear action. Enter submits. The one shared-header locale switch preserves the submitted query and book route. Use the requested-locale lesson index when available; when content falls back to English, label the result as English and expose its content language correctly.
- Set the maximum normalized query length to 100 Unicode code points. Reject an over-limit query with a localized explanation and keep the field value so the learner can edit it. Announce the result count after submission; do not read the full result list on every keystroke. S1 can return zero or one result.
- No query shows the available lesson list. A match shows a localized result count and matching link. Zero matches show both the localized zero count and a distinct “No lessons match” message, plus a visible, keyboard-operable Clear action that restores the full list. Do not leave a zero count as the only feedback. A search-processing error keeps the query and list context, gives a retry/recovery action, and does not change progress.

### S1 guest completion and transfer

- Show completion only from the explicit completion record keyed by locale-neutral `{bookId, lessonId}`. The visible state says “not completed” or “completed on this device”; never imply account sync or quiz mastery. Locale switching cannot duplicate a completion.
- Put the completion button after all lesson sections and sources. After activation, announce the result politely and identify whether it was saved. If storage is available, persist locally. If it is blocked or fails, keep reading usable, report that the change is not saved, and retain session state where possible.
- Place import/export in the separate Device progress panel on the book overview. Explain that S1 data is local to this device. Import validates the strict supported format and known lesson pairs, merges additively, and shows a localized summary; invalid import leaves prior state untouched. Export contains only completed `{bookId, lessonId}` pairs. Do not show score, attempts, timestamps, account data, or “in progress.”
- If there is no completed lesson to export, show an explanatory message and omit the unusable export action. Keep import available. Do not silently clear or overwrite corrupt/unsupported saved data; explain recovery while preserving reading.

S2 makes server progress canonical after sign-in and imports guest completions additively with a result summary. It does not trust client-supplied quiz state. No account, server progress, or server API is part of S1.

## Loading, empty, error, and fallback states

| State                              | Design response                                                                                                                                                                                                                                                                                           |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page data loading                  | Keep the shell and route context. Use a restrained skeleton for title/metadata and list or article blocks; set the changing region busy and provide one localized loading status. Do not show fake links or controls, and do not animate essential information.                                           |
| Empty S0 bookshelf                 | Preserve the current localized heading, informative status, and short explanation. No cards, search, progress, sample content, or “coming soon” copy.                                                                                                                                                     |
| Book with no available lessons     | Show the published book title and roadmap. Omit lesson search and lesson actions because there is nothing to search/open. Do not imply the book is draft or expose draft-only records.                                                                                                                    |
| Search with no matches             | Keep query and roadmap; show a localized no-results message and an obvious Clear action. Distinguish this from an empty bookshelf.                                                                                                                                                                        |
| Missing/unpublished book or lesson | Use a localized not-found page with a working bookshelf/book link. Production Database draft paths remain not found. Never turn a draft into a public route or describe it as an empty published book.                                                                                                    |
| Content/server error               | Show a localized, nontechnical message, a retry action when retry is meaningful, and a route back to the bookshelf/book. Preserve the learner's query where relevant. Do not render an error as a successful empty catalog.                                                                               |
| Local progress unavailable/corrupt | Keep the lesson readable. Show a localized, non-blocking explanation that device progress could not be read or saved, distinguish unsaved session state from persisted completion, and offer a safe retry where supported. Do not discard or replace the old record automatically.                        |
| Import rejected                    | Associate the error with the file control, describe the supported format/size/lesson requirements, and keep existing progress unchanged. Do not move focus unless the learner must correct a blocking form error.                                                                                         |
| English content fallback           | Put the requested-language notice immediately before the lesson title/content. Keep interface and document `lang` in the requested locale (for example `vi`) and set the article/content `lang="en"`. Use English canonical metadata and do not claim a Vietnamese alternate for the untranslated lesson. |
| Empty device progress              | In the Device progress panel, say that no lessons are complete on this device. Keep import available; explain that export becomes available after a completion rather than showing a nonfunctional control.                                                                                               |

Loading, search, copy, import/export, and completion statuses use concise localized text and a polite live region. Reserve urgent alerts for blocking errors. Do not use color or motion as the only signal. For search, announce the result count and no-results state after submit, not on every keystroke; keep focus in the search field and make Clear a real button.

## Bilingual, keyboard, and responsive contract

- All routes and interface labels are locale-prefixed and localized in English and Vietnamese. Preserve content IDs and route identity on locale changes. English remains the source of truth; do not machine-translate content. Format metadata and dates for the interface locale.
- On fallback, the interface language and lesson language remain distinct: the localized notice explains the fallback, `<html lang>` stays the requested locale, and `<article lang>` reflects the actual lesson language. Search results identify fallback text as English.
- Keyboard order follows visual order: skip link; site identity/navigation; locale/theme controls; page controls; TOC; article; completion; real adjacent-lesson navigation if present. Use native links, buttons, disclosures, labels, file inputs, radios, and fieldsets. Do not use positive `tabindex` or make prose tabbable.
- The skip link moves focus to main. Client route navigation focuses the new page `h1` with a visible focus style. Native TOC anchors do not run focus scripts. Search keeps focus in its field after submission; asynchronous actions announce a concise outcome without unnecessary focus movement.
- Every input has a persistent label and associated help/error text. Focus indicators remain visible in both themes and around the mobile TOC. Body text, metadata, status, and headings reflow at 320px without clipping. Respect `prefers-reduced-motion` and never make smooth scrolling necessary to understand a state.

## Rationale and future browser review

### Rationale

The overview gives learners a simple sequence—understand the book, find an available lesson, then review the roadmap and manage local progress—while keeping progress secondary to learning. The lesson action appears before the roadmap because the first browser review showed that long roadmap copy pushed the only available lesson far down the page. Render the lesson once and keep the roadmap concise. Inside a lesson, a non-sticky TOC supports orientation without competing with the article or obscuring keyboard focus. A single locale switch avoids duplicate controls and preserves search context; an explicit no-results message and Clear action make search recoverable. A restrained type, spacing, and surface system keeps long-form reading primary, while localized language notices and explicit device-local status make content and progress state truthful.

### Future browser review checklist (not performed for this update)

- At 1440×900, inspect overview and reader in `en` and `vi`: title and summary lead; available lessons/search precede the compact roadmap; search sits immediately before its result list; each lesson appears once; device progress is the only secondary panel; reader prose stays near 68ch; desktop TOC is in normal flow, has no independent scrollbar, and does not stick during scrolling.
- At 390×844 and 320×844, inspect both pages in both locales: content uses one column, all header/search/import/export/completion controls wrap and remain reachable, focus outlines are not clipped, and the page has no horizontal app-content overflow. Long code may scroll only within its labeled code region; prose and expected output do not.
- Follow the learner path from bookshelf to the available lesson, open the mobile TOC, follow anchors through practice and expected output, and mark the lesson complete only at the end. Confirm the TOC disclosure is keyboard-operable and the static desktop TOC does not obscure the focused link or target heading.
- On the overview, verify exactly one locale switch appears in the header. Submit a query, switch locale, and confirm the book route and submitted `q` are preserved. Confirm a zero-result query shows localized no-results copy and a Clear action; activating Clear restores the full available lesson list.
- Review the lesson hierarchy in both locales: concepts and reasoning precede code; runnable code is labeled and its copy action/status is adjacent; practice directions are actionable; expected output is separately labeled and visually distinguishable from executable code; completion status says whether it is saved on this device.
- Trigger or inspect the explicit English fallback case: the notice is visible in the requested interface language, the lesson content is identified as English, and the learner is not told it is a Vietnamese translation. Check locale switching retains the same lesson and completion identity.
- Check the empty production bookshelf in `/en` and `/vi`: it remains empty with its localized explanatory state and has no sample/coming-soon cards, book search, progress panel, or Database draft link. Confirm the draft Database route remains not found in the production context; use only the isolated published fixture for reader review.
- With keyboard navigation, verify skip link, landmarks, heading order, single header locale control, search label/help/errors, TOC links, code-copy status, completion, and progress import/export have useful names and visible focus in both themes. Check hover, pressed, disabled, fallback, and status states; confirm reduced motion removes nonessential transitions. Verify text and control contrast against WCAG AA thresholds in both themes.
- Record route, locale, viewport, content/fallback state, and any issue found. These are future checks: this document does not report that any browser, keyboard, screenshot, VoiceOver, automated scan, or test pass has occurred.

## S2–S4 interaction extensions

### S2 — accounts and server progress

Keep guest reading and completion paths recognizable. Account controls are secondary to reading. During sign-in, explain that local completion can be imported once and merged additively; show the number of imported completions and clearly identify server progress as canonical afterward. Do not offer client quiz score/attempt import. No quiz or certificate screen appears in S2.

### S3 — quizzes and final test

- Place a lesson quiz after the relevant reading content as a distinct assessment task, separate from the explicit lesson-completion action. The final test is a separate book-level assessment. Require sign-in and clearly state the assessment's attempt/cooldown rules when relevant.
- Use a native `<fieldset>` and `<legend>` for each question, with labeled radio options. Before submission, expose no correct answer, explanation, correctness hint, or grading metadata. Preserve answers on recoverable validation/submission errors and associate each error with its field. State the product limit of five submissions in a rolling 24-hour window and the 60-second cooldown when either applies.
- After server grading, show a result heading, score, pass/mastery state, and option explanations. A lesson quiz's 70% mastery and a final-test pass at 16/20 are separate from lesson completion. Localize remaining attempts and next eligible time. Do not silently resubmit or discard answers on locale changes.

### S4 — certificates and legal/about pages

- Show certificate eligibility as two separate requirements: every lesson in the same immutable book version is complete, and the final-test score is at least 16/20. Explain the missing requirement without revealing another account's data.
- At issue time, let the learner select `en` or `vi` and a display name. Ask separate, optional consent for the display name to appear on public verification; default consent off and state exactly which public fields are shown. Explain that the credential is a platform completion certificate, not an accredited qualification. Keep issue locale on the artifact/download; verification interface follows its route locale and identifies the issue locale.
- Public verification shows only validity/status, book title, issue date, and the consented display name. Never expose email, user ID, score, lesson history, or internal audit reason. Unknown codes appear not found.
- Privacy, Terms, and About pages use a localized title, concise purpose, ordered `h2` sections and only necessary `h3` sections, readable paragraphs/lists, and descriptive links. Keep the heading outline and links usable on narrow screens and by keyboard.

## Concise text wireframes

These wireframes describe proposed hierarchy, not captured screens. Bracketed text is a localized control/content role, not final copy.

### Book overview — desktop

```text
┌ Site name ─────────────────────────────── Language · Theme ┐
│ Bookshelf / [Book title]                                  │
│ [Book title]                                               │
│ [One-paragraph introduction]                               │
│ Available lessons                                           │
│ [Search lessons____________________] [Search] [Clear]       │
│ [Result count/status]                                      │
│ ┌ Lesson 01 ─────────────────────────────────────────────┐ │
│ │ [Descriptive lesson title link] · [time] · [completion]│ │
│ │ [Short summary]                                        │ │
│ └────────────────────────────────────────────────────────┘ │
│ Roadmap · [ordered topics and short context]                 │
│ Device progress · [same-device explanation]                │
│ [completed count/status] [Import progress] [Export progress]│
└────────────────────────────────────────────────────────────┘
```

At narrow widths the shell, lesson search/entry, compact roadmap, and Device progress panel stack in this same order. Each section spans the available width; controls wrap without clipping. On S0, the bookshelf remains the empty-state page, not this book overview.

### Lesson page — desktop

```text
┌ Site name · [Book overview] ────────────── Language · Theme ┐
│ Bookshelf / [Book title] / [Lesson title]                   │
│ [Fallback notice when needed]                               │
│ [Lesson title]                                              │
│ [Summary]                                                   │
│ [Level] · [reading time] · [prerequisites] · [verified date]│
│ ┌ Lesson contents ┐  ┌ Article · max ~68ch ──────────────┐ │
│ │ Outcomes        │  │ Outcomes: what learner can do     │ │
│ │ Concepts        │  │ Concepts and mental model         │ │
│ │ Worked example  │  │ Example context → reasoning → code│ │
│ │ Guided practice │  │ Practice steps                    │ │
│ │ Checkable result│  │ Expected result + how to check    │ │
│ │ Pitfalls        │  │ Pitfalls and diagnosis            │ │
│ │ Recap           │  │ Recap/reflection                  │ │
│ │ AI-agent review │  │ Working with AI agents            │ │
│ │ Sources         │  │ Sources                           │ │
│ └─────────────────┘  │ [Mark lesson complete]             │ │
│                      │ [saved / not saved status]         │ │
│                      └───────────────────────────────────┘ │
└────────────────────────────────────────────────────────────┘
```

S1 has no previous/next controls because its only lesson has no adjacent destination. Code-copy control sits beside its own code sample, not in a detached toolbar.

### Lesson page — mobile

```text
┌ Site name                                      Theme       ┐
│ [Book overview]                              [EN / VI]     │
│ Bookshelf / [Book title] / [Lesson title]                  │
│ [Fallback notice when needed]                              │
│ [Lesson title]                                             │
│ [Summary]                                                  │
│ [Level] · [time] · [prerequisites]                        │
│ ▸ [Lesson contents]                                        │
│ Outcomes                                                   │
│ Concepts and mental model                                  │
│ Worked example: context, reasoning, then contained code    │
│ Guided practice                                            │
│ Checkable result                                           │
│ Pitfalls and diagnosis                                     │
│ Recap and reflection                                       │
│ Working with AI agents                                     │
│ Sources                                                    │
│ [Mark lesson complete]                                     │
│ [saved / not saved status]                                 │
└────────────────────────────────────────────────────────────┘
```

The TOC disclosure starts collapsed. Opening it reveals the same ordered section links above the article. At 320px all prose and controls remain within the page width; long code may scroll only within its own labeled block.

## Acceptance and review gates

- S1 interaction acceptance follows the approved `docs/slices/S1-implementation-plan.md` and `docs/slices/S1-reading-guest-progress.md`: published-only overview/reader; available lesson links only; bounded in-memory book-local search; stable TOC; explicit locale-neutral guest completion; guarded additive import/export; visible truthful fallback; and no previous/next for the one-lesson slice.
- Keep the Database EN/VI book as draft and out of production catalog, routes, build data, and Docker inputs until its later publication gate. S1's temporary published fixture exists only in the isolated test/performance harness. S1 has no content-sync path/input, so sync exclusion/execution is N/A until S3 adds that pipeline. Generic route code may exist in production while draft Database paths return not found.
- Required S1 review evidence includes 12 base screenshots total: book overview and lesson reader × `en` and `vi` × 1440×900, 390×844, and 320×844 CSS px, with one screenshot for every page/locale/viewport combination (six per page type). Record screenshot observations for reading hierarchy, TOC, wrapping, focus, and code subordination; also capture the keyboard path, axe scans with zero critical/serious findings, and a recorded VoiceOver pass. Lighthouse Performance acceptance is the approved plan's per-route/profile median gate (at least 90 from three valid runs); the S0 accessibility-only score is not that evidence.
- Keep S1 acceptance open if VoiceOver or any other required gate is unavailable or incomplete. Publication remains blocked until an independent human Vietnamese technical editorial review is recorded with reviewer, date, scope, and outcome; no reviewer is known in the inspected plan. Production release still requires owner approval. No deployment or staging work is implied.
- Do not claim browser, screenshot, VoiceOver, S1 performance, publication, or deployment review from this document. Do not claim formal accessibility conformance.

## Decisions and remaining tradeoffs

- **Chosen:** static desktop TOC and collapsed native mobile disclosure; TOC covers the nine stable top-level lesson sections. This keeps navigation predictable and avoids focus being covered by sticky UI.
- **Chosen:** explicit search submission and a 100-code-point normalized query limit; announce counts on submit, not the full result list during typing. S1 returns at most one result.
- **Chosen:** keep Device progress below book learning/navigation content and completion after sources. This keeps guest data available without interrupting the learning task.
- **Remaining:** validate the 68rem two-column target against the required viewport screenshots; adjust only if the TOC and 68ch reading column cannot both fit comfortably. The layout switches when content no longer fits.
- **Remaining:** the approved progress contract defines safe error handling but does not specify a learner-facing “undo completion” or destructive repair flow for corrupt data. Do not add either in S1 without an approved scope change; preserve the existing record and keep reading usable.
