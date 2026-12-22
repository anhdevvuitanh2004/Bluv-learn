# ADR 0005: Put the available lesson before the roadmap

- **Status:** Accepted by Quản lý
- **Date:** 2026-12-12
- **Scope:** S1 book overview only

## Context

The S1 browser review found that the single available lesson was repeated as a prominent hero action, in the roadmap, and again in the available-lesson list. The roadmap's introductory text and repeated lesson summary pushed the search result and its action down the narrow page. The accepted overview design previously put the roadmap before the lesson list.

## Decision

Render the book introduction first, followed by available lessons and bounded search, then the localized roadmap and device-progress panel. Render each available lesson once in the result row with its title, concise summary, reading time, fallback cue when needed, and start action. Keep the roadmap as concise context below that row; preserve its authored language and order for books with multiple lessons.

The desktop table of contents remains static in normal flow, and the mobile table of contents remains a collapsed native disclosure, as specified in `docs/design/learner-experience.md`. This decision changes overview order only.

## Consequences

- The first available lesson is near the introduction and does not compete with a duplicate hero action.
- Search results remain adjacent to the form, and no-results feedback retains the roadmap below it.
- S1 acceptance and future browser reviews use the updated overview order and check that the lesson action is visible at 390×844 and within one viewport of scrolling at 320×844.
- The Database draft remains excluded from production routes and catalog data.
