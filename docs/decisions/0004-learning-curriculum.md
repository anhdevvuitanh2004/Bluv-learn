# ADR 0004: Bilingual launch curriculum and lesson quality

- **Status:** Accepted by Quản lý
- **Date:** 2026-12-11
- **Scope:** G0/S0–S4 learning content; no S5+ work

## Context

The owner asked for the missing lessons to be authored in English and Vietnamese, with complete theory and hands-on practice rather than code-only pages. `content/books/` has no production books yet. The approved product scope calls for Database (8–12 lessons), Testing (6–8), and Working with AI agents (6–8). S1, S3, S3a, and S3b define a sequential path; S0 must keep the production bookshelf empty.

## Decision

Set launch targets to 10 Database lessons, 7 Testing lessons, and 8 Working with AI agents lessons. The ordered topics, learning outcomes, and practice checks are recorded in `docs/content/launch-curriculum.md`.

Every lesson must include observable outcomes and prerequisites; a prose concept explanation and mental model; a contextual, reasoned worked example; guided hands-on practice with steps and a checkable result; common mistakes and diagnosis; review, reflection, and transfer; authoritative verified sources; and a topic-specific “Working with AI agents” review section. Code supports the explanation and practice; it cannot replace them. EN and VI content must preserve the same concepts, examples, outcomes, and checks. Headings alone are not evidence of lesson quality.

Implement content sequentially: S1 creates only the first Database draft lesson pair; S2 accounts and server progress sync precede S3 and add no curriculum book or lesson-authoring scope; S3 completes Database and its assessments; S3a creates Testing and its assessments; S3b creates Working with AI agents and its assessments; S4 follows those content slices. Do not expose draft content in the S0 catalog, learner routes, content sync, or production artifacts. Keep all books unpublished until their slice validation and editorial review pass. A named Vietnamese reviewer must review translations before publication. Production release remains owner-approved.

## Consequences

- The 10/7/8 counts and lesson sequence are curriculum targets; no lesson is considered delivered until both locale versions meet the rubric and pass the slice's review.
- S1 implementation must not add lessons 2–10, lesson quizzes, or a final test.
- Quiz and final-test requirements remain separate from lesson teaching quality.
- Deployment and staging are deferred under the owner's local-first direction; no deployment or release readiness is implied by this curriculum decision.
