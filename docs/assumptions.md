# Assumptions and Decisions

This document separates product decisions already approved by Quản lý, unresolved choices, and information that must come from the owner or be verified externally. Do not treat an open or externally supplied item as a launch-ready fact.

## Approved sourceHash publication waivers

`validate:content --promote` reads only exact book, lesson, locale, and stale-hash waivers recorded in this block. Each waiver must name the Quản lý approval, a reference, and a rationale. An empty list means stale translated hashes block promotion until refreshed.

<!-- source-hash-waivers:start -->
```json
[]
```
<!-- source-hash-waivers:end -->

## Decided

| Topic | Decision |
| --- | --- |
| Launch locales | English (`en`) and Vietnamese (`vi`); English is default and source of truth. URLs always include `/en/` or `/vi/`; `/` redirects to `/en`; do not redirect based on browser locale. |
| Launch books | Database (8–12 lessons), Testing (6–8), and Working with AI agents (6–8), all bilingual. Add S3a and S3b book-content sub-slices before S4. Do not add S5+ features before feedback. |
| Guest learning | Guests may read and mark lessons complete. Store guest progress in same-device `localStorage`. Quizzes and account-only actions require sign-in. |
| Signup progress import | Import validated lesson-completion IDs once and additively. Server progress is canonical and cannot be downgraded by client state. Ignore client quiz scores and attempts; show an import summary. Signed-in progress syncs across devices. |
| Learning state | Lesson completion is an explicit learner action. Quiz mastery is separate and requires at least 70%. A certificate requires every lesson complete plus at least 16/20 (80%) on that same content version's separate book final test. |
| Quiz policy | Five submissions per quiz in a rolling 24 hours and a 60-second cooldown. Show remaining attempts and next eligible time. Reveal correctness and explanations only after submission. This is product policy, not an externally sourced limit. |
| Book final tests | Each launch book has one separate, untimed 20-question final test per immutable content version. Cover every lesson with question counts differing by at most one; at least 30% are scenario questions. Use four options, stable cross-locale IDs, server grading, shuffled questions/options, and the same five-submission rolling-24-hour limit and 60-second cooldown as lesson quizzes. A score of 16/20 passes. S3 authors Database's test; S3a and S3b author their respective tests using the S3 engine. Attempts and completion must reference the same content version; the first qualifying attempt is used for certificate eligibility. |
| Certificate locale | Learner selects `en` or `vi` at issuance, defaulting to saved locale. The immutable issued artifact and later downloads remain in that issue locale; verification-page interface labels follow the route locale and make the credential's issue locale clear. |
| Public certificate data | Ask for separate explicit consent to show the learner-selected display name on verification; default to hidden. Show only a consented display name, book, issue date, and status. Never expose email or account identifiers. Certificate states it is a platform completion certificate, not an accredited credential. |
| OAuth and email | GitHub is the first OAuth provider through the pinned Better Auth 1.7.30 dependency. The local auth foundation requires an explicit URL and secret, omits GitHub unless both credentials are present, and does not use real credentials. Resend remains a candidate; no real mail adapter is activated. |
| Local S2 auth trust and mail boundary | Local dev/test on loopback may use non-Secure cookies for HTTP; the server overwrites `x-real-ip` with `127.0.0.1` and strips client-supplied `x-forwarded-for`/`Forwarded`. Production auth fails closed until an approved trusted server/proxy address source exists; real proxy configuration is deferred. Verification/reset/deletion mail uses the localized `EmailSender` port and fails closed without an adapter. The isolated-fixture capture adapter remains test-only; `createIdentityAuth` accepts the sender port so the isolated fixture can inject capture without adding it to the application graph. |
| S2 account deletion and export | Local active-database policy: account data can be cancelled until the exclusive 30-day deadline after the original request; the local-only purge removes identity/authentication, progress, and import data after that deadline. Repeated requests preserve both the original deadline and proof. If cancellation-mail delivery fails, the deletion transaction rolls back and leaves the account active. The 32-byte raw proof is carried in a URL fragment, stripped from history by the confirmation UI, and sent only in the same-origin POST body; GET never mutates state. Cancellation and purge lock the account before its proof and recheck the state/deadline under that lock; purge uses the proof `expires_at` as its deadline. A PostgreSQL session trigger rejects session-owner reassignment and locks the user row before each session insert so sign-in cannot race past account deletion. The local purge CLI requires an explicitly configured development or test mode. Export includes email, display name, preferred locale, and locale-neutral completion IDs/revision hashes/timestamps; credentials, sessions, provider tokens, limiter buckets, raw guest payloads, and logs are excluded. This is a product behavior decision, not a jurisdiction-specific legal-compliance claim. Production backup retention and jurisdiction-specific export/deletion obligations remain open before production access. See ADR 0006. |
| Database lesson lab runtime | S3 uses the project's pinned PostgreSQL 18.7 stack image for every Database lesson lab and recorded SQL output. The S1 Lesson 01 SQL walkthrough/evidence was refreshed from PostgreSQL 17.12 to 18.7 on 2026-12-17; the earlier 17.4 and 17.12 transcripts remain historical. This is a local authoring/runtime choice, not a change to production database access or deployment gates. |
| Package manager | Choose pnpm, subject to official version and toolchain verification in G0.4. |
| Hosting direction | Choose VPS + Docker Compose + Caddy. Compare with Vercel + Neon + Upstash; all prices remain `[NEEDS VERIFICATION]`. This selects a direction, not a server, vendor account, or deployment. |
| Admin model | Invite-only access for two individually accountable admins named by the owner. Do not invent identities or create shared accounts. |
| Vietnamese review | A native Vietnamese technical reviewer must review content before release. No reviewer identity is known. |
| Skills and MCP | No third-party MCP servers or skills in the learner product. Orca is the current authoring coordination environment. |
| S0 sample and quiz behavior | The sample book and its lesson-quiz/final-test files are test-only fixtures, never published content. S0 validates quiz and final-test data but renders no quiz preview and offers no quiz submission, grading, correctness, or explanations. A zero-book production shelf shows the localized empty state “No books are available yet.” / “Chưa có sách nào để hiển thị.” |
| S0 accessibility checks | Quản lý approves `@axe-core/playwright@4.14.1` as a dev-only dependency for Playwright scans. CI scans `/en`, `/vi`, and the test-harness sample lesson in both locales at 1440×900 and 390×844 using WCAG 2.0/2.1/2.2 A/AA tags; critical and serious axe impacts fail. VoiceOver is a recorded manual check. Chrome DevTools Lighthouse Accessibility-only reports are supplementary evidence, with no score gate or conformance claim. |
| Local S0/S1 review method | On 2026-12-13 the owner directed Quản lý to stop further VoiceOver review and use Orca Browser review for local UX acceptance. The caption walkthrough and screenshots remain recorded evidence, not a claim of raw VoiceOver audio or a VoiceOver pass. Independent Vietnamese editorial approval remains a separate pre-publication gate. |
| S0 security headers | Production/staging CSP: `default-src 'self'; script-src 'self' 'nonce-{per-request-base64}' 'strict-dynamic'; style-src 'self' 'nonce-{per-request-base64}'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`. Use Next.js's documented per-request nonce flow; nonce failure must fail closed. This requires dynamic rendering and gives up static optimization/CDN caching on affected routes. No third-party origins are allowed until separately approved. Development may add `unsafe-eval` to `script-src` and `unsafe-inline` to `style-src` only for Next.js dev. All app responses use `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Permissions-Policy: camera=(), geolocation=(), microphone=(), payment=(), usb=()`. Caddy sends HSTS only over HTTPS with `max-age=31536000`; omit `includeSubDomains` and `preload` while domain scope is unverified; local HTTP omits HSTS. See the Next.js CSP guide and OWASP Secure Headers guidance in ADR 0001. |
| S0 health contract | Public unauthenticated `GET /api/health` supports platform probes; hosting access policy does not restrict it. Run PostgreSQL and Redis checks in parallel, each with a 1-second timeout. Return HTTP 200 and `{"status":"ok","dependencies":{"postgres":"ok","redis":"ok"}}` only when both probes succeed. Return HTTP 503 with `status:"unavailable"` when either fails/times out; mark each dependency independently `ok` or `unavailable`. Do not use a 500 or partial-success 200 for dependency failures. The stable JSON shape has no timestamps, details, addresses, versions, credentials, or exception text. |

## Open decisions and verification

| Topic | Current state / next action |
| --- | --- |
| OAuth and email integration details | GitHub is first OAuth provider; Resend is a candidate. Check official APIs, current versions, and integration suitability in G0.4/S2. Owner-supplied credentials are also deferred to G0.4/S2 and must be provided at the appropriate access gate. Do not choose API or SDK versions from memory. |
| Production data-retention inputs | Before production access, owner must choose the applicable jurisdictions and provide an approved backup/log retention and deletion policy. The local 30-day active-database policy is not a compliance determination. |
| pnpm version | Verify the current official version and compatibility in G0.4 before recording stack versions. |
| Hosting comparison | Record pros/cons for VPS + Docker Compose + Caddy and Vercel + Neon + Upstash in deployment planning. Mark every price, plan limit, and changing service claim `[NEEDS VERIFICATION]` and verify against official pricing/service sources before commitment. |
| Analytics | Provider, event schema, retention period, and consent requirements are not selected. Minimize collection as described in `docs/product.md`; resolve in implementation/privacy planning. |
| Content and certificate details | Locale fallback and source-hash release handling follow project instructions. Exact certificate format/download implementation and content versioning need their relevant slice specs; this product brief does not select implementation APIs. |

## Externally supplied by the owner

These inputs are required at the staging/access gate; never guess, create, or use them before provision:

- Domain and DNS ownership/configuration.
- VPS/server access and any account invitations needed to set up staging.
- Secrets, OAuth credentials, Resend credentials if selected, and other deployment credentials.
- Names and individual email identities of the two admins to invite.
- Identity/availability of a native Vietnamese technical reviewer before release.

No production release, secret use, or access grant is authorized by these documentation decisions.

## Hosting options and price verification

| Direction | Pros | Cons / unresolved items |
| --- | --- | --- |
| **VPS + Docker Compose + Caddy (chosen direction)** | One self-managed deployment target; Compose matches the project's Docker-based local/staging workflow; Caddy is the selected reverse-proxy direction. | Owner must supply server access, domain/DNS, and secrets. The project must plan backups, restore, updates, monitoring, and recovery. VPS, bandwidth, backup, and operational prices: `[NEEDS VERIFICATION]`. |
| **Vercel + Neon + Upstash (comparison)** | Managed hosting, Postgres, and Redis services are a plausible alternative stack to compare. | Adds multiple managed service accounts and vendor-specific operational choices. Current capabilities, limits, compatibility, and all prices: `[NEEDS VERIFICATION]`. |

No price or service limit is asserted here. Verify current official provider documentation and pricing at the time of G0.4/deployment planning.

## Questions from `PROMPT.md`

| Prompt question | Answer / status |
| --- | --- |
| a) Hosting choice and trade-offs | VPS + Docker Compose + Caddy chosen as direction; compare Vercel + Neon + Upstash. All prices `[NEEDS VERIFICATION]`; server/access details are owner-provided. See hosting table above. |
| b) First OAuth provider | GitHub decided; APIs, versions, and owner-supplied credentials deferred to G0.4/S2 and the appropriate access gate. |
| c) Domain and transactional email provider | Domain is externally supplied by owner. Resend is the transactional-email candidate; final integration, current API/version, and owner-supplied credentials deferred to G0.4/S2 and the appropriate access gate. |
| d) npm or pnpm | pnpm chosen, subject to G0.4 official version check. |
| e) Initial admin/moderator accounts | Two invite-only, individually accountable owner-named admins. Names/emails are externally supplied; do not invent. No additional moderator accounts are decided. |
| f) Locale URL strategy | Decided: always-prefixed `/en/...` and `/vi/...`, root redirects to `/en`, no browser-locale redirect. |
| g) Vietnamese content reviewer | Native Vietnamese technical reviewer required before release; identity is externally supplied and currently unknown. |
| h) Skills/MCP policy and location | No third-party MCP/skills in the learner product. Orca is the current authoring coordination environment. No learner-product installation/location is selected. |
