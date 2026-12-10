# Product Design

## Product and users

AI-Agent Era Dev Handbook is a bilingual learning platform for fullstack developers who want to build and review software effectively as AI agents become part of development work. The V1 catalog contains exactly three available launch books and twelve clearly labeled coming-soon topics, with a clear path from reading to demonstrated learning. S0 production shelves intentionally remain empty: they show no sample or coming-soon content. Content remains in the repository as reviewed, versioned lessons and quizzes; learner progress belongs to the learner's account after sign-in.

Primary users are:

- **Learners:** browse and read lessons without an account, keep guest progress on the same device, and sign in to take quizzes, sync progress, and qualify for a completion certificate.
- **Content maintainers:** write and review English source lessons and Vietnamese translations, keeping technical terms, examples, and stable content IDs consistent.
- **Administrators:** two individually accountable admins named by the owner, invited to administer access and revoke certificates when needed. Their identities are not yet supplied.

## Launch order

1. **Locale-aware bookshelf and reading foundation (S0–S1):** provide English and Vietnamese routes, localized book metadata and lessons, visible English fallback notices, and guest lesson completion saved in same-device `localStorage`. Database content authored in S1 remains draft and outside production catalog/routes/content sync until S3 validates and reviews the full book and final test. Any production release that exposes it still requires owner approval.
2. **Accounts and progress sync (S2):** let learners sign in and import validated completed-lesson IDs once. Merge additively; existing server completions cannot be removed by an import. Ignore client-supplied quiz scores and attempts, show an import summary, and sync canonical progress across devices.
3. **Database book and assessments (S3):** publish the bilingual Database book with 8–12 lessons, server-graded lesson quizzes, and its separate final test.
4. **Testing book content and assessment (S3a):** publish the bilingual Testing book with 6–8 lessons, lesson quizzes, and its separate final test using the S3 assessment engine.
5. **Working with AI agents book content and assessment (S3b):** publish the bilingual Working with AI agents book with 6–8 lessons, lesson quizzes, and its separate final test using the S3 assessment engine.
6. **Completion certificates (S4):** issue, verify, download, and administer platform completion certificates for learners who meet both requirements below.

Each launch book has one separate final test per immutable book version. A final test contains 20 questions, covers every lesson with question counts differing by at most one, and includes at least 30% scenario questions. It uses the same four-option, stable-ID, server-grading, answer-hiding, shuffle, and attempt-limit rules as lesson quizzes; 16 correct answers pass at the 80% threshold. S3a and S3b author their book's final test as part of the content slice and use the engine delivered in S3. Other topics may be labeled “coming soon”; do not add S5+ features before launch feedback.

## Core learner journeys

### Read as a guest, then create an account

1. A learner opens a locale-prefixed bookshelf or lesson in `/en/...` or `/vi/...`; `/` redirects to `/en` and browser locale does not select a route. Switching locale from a lesson preserves that same book and lesson path.
2. They read a lesson and mark it complete. The completion is stored on that device in `localStorage`.
3. When they sign up, the server validates the imported lesson IDs and merges them once, additively. Client quiz scores and attempts are ignored. The learner sees a summary of the import; their server progress is the canonical state and syncs across devices.

### Learn and demonstrate mastery

1. A signed-in learner submits a quiz. Grading happens on the server; correct answers and explanations are withheld until after submission.
2. A quiz score of at least 70% marks that lesson as mastered. Mastery does not mark the lesson complete; lesson completion is the learner's explicit action.
3. Each quiz permits at most five submissions in a rolling 24-hour window, with a 60-second cooldown. The interface shows remaining attempts and the next eligible time when applicable. These limits are product policy.

### Earn and share a completion certificate

1. A learner completes every lesson in a book version and separately scores at least 16/20 (80%) on that version's final test.
2. The platform issues a certificate that states it is a platform completion certificate, not an accredited credential.
3. At issuance, the learner chooses `en` or `vi` as the certificate's issue locale (preselected from their saved locale) and chooses a display name; separate consent to show that name publicly defaults to off. The issued artifact and later downloads stay in the immutable issue locale. The verification page localizes its interface to the route locale while keeping the credential's issued text and locale clear. It exposes only a consented display name, book, issue date, and status, never email or account identifiers. An invited admin can revoke it with an audit record.

## Measurable launch acceptance

- **Locales and navigation:** all learner-facing routes carry `/en/` or `/vi/`; the unprefixed root redirects to `/en`; no browser-locale redirect occurs. English is the default and source of truth. Switching locale from a lesson preserves its lesson path. Missing Vietnamese lesson content falls back to English with a visible localized notice; the article's `lang` remains `en` while the outer document language follows the requested route locale.
- **Launch content:** the V1 catalog contains exactly three available launch books—Database (8–12 lessons), Testing (6–8), and Working with AI agents (6–8)—plus exactly twelve coming-soon topics without lessons or quizzes. S0 production shelves remain intentionally empty and expose no sample or coming-soon items. Each launch book has English and Vietnamese roadmaps, lessons, lesson quizzes, and one separate 20-question final test per content version. The final test covers every lesson, has at least 30% scenario questions, and is authored in S3/S3a/S3b respectively. Content validation checks schemas and cross-locale stable IDs and quiz consistency. Every lesson includes a “Working with AI agents” section.
- **Guest progress and import:** a guest can read and mark a lesson complete; completion survives reload on the same device. Signup imports only validated completion IDs once, additively; cannot downgrade server state; ignores client quiz scores/attempts; and displays an import summary. Signed-in progress is available across devices.
- **Quiz behavior:** only signed-in learners can take quizzes. The server grades submissions, reveals correctness and explanations only after submission, applies the five-submission rolling 24-hour limit and 60-second cooldown, and presents remaining attempts and next eligible time when constrained. At least 70% marks mastery independently from lesson completion.
- **Certificate behavior and privacy:** issue only after all lessons and the final-test pass belong to the same immutable book version; final-test score must be at least 16/20. The first qualifying attempt for that version is referenced by the certificate. The learner chooses the issue locale at issuance; the issued artifact and downloads remain in that locale, while verification-page interface labels follow the route locale. Public verification defaults to no display name; if the learner explicitly opts in, it shows only that name, book, issue date, and status. No email or account identifier is public. Certificate text identifies it as non-accredited platform completion.
- **Administration:** only two owner-named, individually accountable admins are invited; do not create shared or guessed identities. Certificate revocation is attributable and auditable.
- **Vietnamese quality:** a native Vietnamese technical reviewer approves Vietnamese learner content before release. No reviewer identity is known yet, so this is a release gate.
- **Scope:** no leaderboard, forum, feedback system, streaks, badges, or other S5+ feature ships before feedback and an approved follow-up scope.

## V1 boundary and later topics

V1 is the bilingual handbook, its three launch books, guest reading and progress, accounts and cross-device progress, server-graded quizzes, and completion certificates. Operational/admin capability is limited to the two invited admins and certificate revocation required by the launch flow.

The remaining planned topics—API design, Git & team workflow, Docker, CI/CD, Cloud (AWS), Application security, System design, Observability, Message queues & async, Performance & optimization, Kubernetes, and Infrastructure as Code—are later content candidates. They may appear as “coming soon” without lessons or quizzes. Leaderboard, forum, feedback, and additional engagement or administration features remain post-feedback work requiring a new decision and slice spec.

No third-party MCP server or skill is part of the learner product. Orca is the current authoring coordination environment, not a learner-facing feature.

## Analytics and privacy

Use only the minimum aggregate product signals needed to understand whether learners reach and complete the launch journeys: book/lesson views, lesson completions, quiz submissions and outcomes, account-progress imports, and certificate issuance. Do not collect quiz answer payloads for analytics, infer personal traits, or expose account identifiers on public certificate pages. Prefer aggregate counts and short retention; exact event schema, retention, consent, and analytics provider remain open for the relevant implementation and privacy review. No analytics vendor is selected here.

## Product risks and controls

| Risk | Product control |
| --- | --- |
| Guest progress is lost with browser storage or device changes | Explain that guest progress is device-local; offer account import and cross-device sync after signup. |
| Client data could falsify progress or quiz results | Validate imported lesson IDs server-side, merge only completion IDs, ignore client quiz scores/attempts, and keep quiz grading server-side. |
| Quiz answers leak before submission or attempts are abused | Withhold answer correctness and explanations until submission; apply the stated server-side attempt window and cooldown. |
| Certificate verification reveals personal data | Publish only learner-selected display name, book, issue date, and status; exclude email and account identifiers. |
| Vietnamese translation is technically inaccurate | Require approval by a native Vietnamese technical reviewer before release; reviewer remains to be identified. |
| Content or external pricing changes | Verify sources and prices before publication or commitment; mark unknown or changing claims `[NEEDS VERIFICATION]`. |
| A single VPS outage or data loss interrupts service | VPS is the hosting direction, with Docker Compose and Caddy; backup, restore, and recovery acceptance must be established in deployment planning before staging/release. |
