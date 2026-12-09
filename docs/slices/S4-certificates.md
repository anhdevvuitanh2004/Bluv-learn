# S4 — Certificates and Public Verification

## 1. Goal

Issue a localized platform completion certificate only after every lesson in the selected immutable book version is explicitly complete and the learner has a qualifying 20-question final-test attempt for that same version (at least 16/20). Provide a privacy-limited public verification page, downloadable/shareable certificate, and authorized audited revocation.

## 2. In scope / out of scope

**In scope:** certificate eligibility/domain rules; idempotent issuance; unguessable verification code; public `/{locale}/verify/{code}` page; localized PDF/image download and sharing; selected display name; book, issue date, status; administrator revocation and audit log; localized Privacy, Terms, and About pages. S4 depends on S2 accounts/server-canonical progress, S3 server grading/content versions, S3a Testing and S3b AI-agent launch content, and approved copy/locale review.

**Out of scope:** accredited credentials, public learner profiles or progress, leaderboard/forum/feedback, production release without owner approval, and using per-lesson quiz mastery as the separate final test. Do not expose email, user ID, attempt history, or unselected profile fields on public verification pages.

## 3. Acceptance criteria

- **Given** a learner has not completed every lesson in a content version or has no passing final-test attempt for that version, **when** issuance is requested, **then** no certificate is issued and the response gives a localized eligibility explanation without leaking private progress.
- **Given** every lesson is explicitly complete on one content version and its untimed final test has a score of at least 16/20, **when** issuance is requested more than once, **then** one certificate is returned idempotently, tied to that version, the first qualifying attempt, and the issue locale.
- **Given** a learner issues a certificate, **when** they choose whether their selected display name may appear publicly, **then** the choice is explicit and defaults to hidden. A public verification page shows only the consented display name (if any), book, issue date, and current status; it never exposes account or quiz history.
- **Given** a verification code is unknown, malformed, or nonexistent, **when** its public route is requested, **then** the response is 404 with no distinction that enables record enumeration.
- **Given** an authorized administrator revokes a certificate, **when** the action succeeds, **then** the revocation is visible on the public page and an audit record stores actor, time, reason, and certificate; unauthorized actors cannot revoke or alter the audit record.
- **Given** a learner issues a certificate, **when** they choose `en` or `vi`, **then** that locale is stored immutably as the issue locale (defaulted from saved locale); the issued artifact and all later downloads use it. A verification route may use either locale for interface labels, but it clearly identifies and preserves the credential's issue locale and issued text.
- **Given** certificate documents or verification routes are used with keyboard/assistive technology, **when** controls or status are encountered, **then** names, errors, and status are accessible with visible focus; automated desktop/mobile accessibility scans target zero critical/serious findings and manual VoiceOver review is recorded. Do not claim formal WCAG conformance.
- **Given** the certificate is displayed or downloaded, **when** its explanatory text is read, **then** it states that it is a platform completion certificate and not an accredited credential.

## 4. Data changes

- Certificates module owns issuance records: learner/user reference, locale-neutral book and immutable content version, FK to the first qualifying final-test attempt and its score, selected display name snapshot, nullable timestamp recording explicit public-display consent, immutable issue locale/date, unguessable code digest or securely managed code representation, status, and revocation metadata. Consent defaults to absent; public output omits the name unless consent is recorded.
- Store revocation audit events append-only with actor, timestamp, reason, and target certificate. Use foreign keys, unique code constraint, indexes for verification lookup/user list, and transactions for eligibility check plus idempotent issuance.
- Public pages query a dedicated minimal read model/DTO; they do not query identity/progress tables directly or expose raw certificate rows.
- Avoid storing a reusable raw verification secret if a one-way lookup design can satisfy verification; use vetted cryptographic primitives only. Determine retention and deletion behavior for certificate records before implementation.

## 5. Routes/APIs, authorization, and rate limits

- Signed-in learner routes: localized eligibility/status, issuance request, certificate list/download/share. Derive user identity from session; require `can(user, action, resource)` authorization, CSRF protection, and route-specific rate limiting on writes/download generation.
- Public verification: `/{locale}/verify/{code}` accepts only the opaque code and returns minimal fields; unknown codes return 404. Apply a route-specific rate limit and uniform response/timing policy appropriate to prevent enumeration.
- Admin revocation is authenticated, admin-authorized through the central policy, CSRF-protected, rate-limited, reason-validated, and audited. No scattered role check.
- Final test is a distinct, untimed 20-question book-level assessment authored in S3, S3a, or S3b and delivered by S3's server-side engine. It covers every lesson with counts differing by at most one, contains at least 30% scenario questions, and passes at 16/20. Apply five submissions per assessment/content version per rolling 24 hours and a 60-second cooldown. Public API never accepts a client score.

## 6. Security risks and mitigations

- Enumeration: high-entropy codes from approved crypto library; never expose sequential IDs; 404 for fake codes; rate-limit; minimal public fields and consistent responses.
- Early/forged issue: compute eligibility from session-scoped server records and one immutable content version in a transaction; require all explicit completions plus a final-test attempt of at least 16/20 on that same version; use idempotency and test concurrency.
- Revocation abuse: central authorization, reason validation, append-only audit, visible revoked status, and tests for unauthorized and repeated actions.
- Privacy: expose only selected display name, book, issue date, status; escape/sanitize selected name; prevent cache leakage of private learner routes and avoid user ID/email/history in PDF metadata or URLs.
- Content/version integrity: certificate references the content version learned; retain versions needed to verify historical awards. Deletion/retention obligations must be resolved before destructive account deletion behavior is finalized.
- Rendering/documents: escape user-selected text, avoid unsafe HTML/PDF injection, localize labels and accessibility text, and secure download authorization.

## 7. i18n impact

All routes are prefixed. Localize eligibility messages, verification status, Privacy/Terms/About, metadata, dates, and sharing labels in `en` and `vi`. The learner chooses an immutable issue locale when issuing; the issued certificate and every later certificate download remain in that locale. Verification-page interface labels follow the route locale and identify the credential's issue locale. Missing translation visibly falls back to English. Vietnamese policy/legal text requires human review before publication.

## 8. Test plan

- Unit: eligibility requires all lessons and the first qualifying final-test attempt to reference the same version; test 15/20 fail, 16/20 pass, 17/20 pass, idempotent issue rules, revocation transitions, and immutable issue-locale handling.
- Integration with real PostgreSQL: transactional issuance, foreign keys/uniques, concurrent duplicate requests, audit append-only behavior, code lookup, and user scoping.
- API/security: fake code 404; minimal public DTO; code unpredictability through library usage review (do not test own crypto); auth/CSRF/rate-limit for writes; admin authorization; revocation visible/audited; no IDOR; public-cache correctness.
- E2E: in `en` and `vi`, complete book, pass its 20-question final test, issue in a selected locale, download in that immutable issue locale, verify using either localized route, revoke as authorized admin, and observe revoked status; fail eligibility when lessons or final-test attempt use a different version or the score is below 16/20.
- Accessibility and content: keyboard/visible focus, accessible names/errors/status, automated desktop/mobile scans with zero critical/serious findings, manual VoiceOver, localized disclaimer and policy pages.
- Applicable lint/typecheck/tests/boundary/content+i18n validation/build and staging smoke. Report actual output; production release remains a separate owner approval.

## 9. Deploy and rollback

Deploy after S2, S3, S3a, and S3b are complete and reviewed, using additive migrations and version-compatible certificate generation. Preserve issued certificate/version/audit history on app rollback. Do not silently erase or rewrite issued records; revoke through the audited process. Exercise issuance/verification/revocation in staging with non-production accounts and data. Production release requires explicit owner approval.

## 10. Open questions

- Specify the learner-facing display-name selection and explicit consent controls in the UI plan; consent defaults to off. Decide what occurs to certificates when an account is deleted, including legal retention requirements.
- Select document format/rendering approach and retention policy without adding an unapproved dependency; record stack decisions after current official documentation review.
- Confirm policy-page content and Vietnamese legal/translation reviewer; `[NEEDS VERIFICATION]` any jurisdiction-specific legal statement.
- Confirm route-specific limits and operational alerts for public verification before implementation.

## 11. Definition of done

Eligibility, idempotent issuance, version/locale preservation, minimal public verification, fake-code 404, secure download/share, and audited visible revocation are demonstrated by tests. All three launch books are complete and reviewed in `en`/`vi`; Privacy/Terms/About are localized and reviewed. Applicable checks and staging smoke have real evidence. The certificate clearly disclaims accreditation; formal accessibility conformance is not claimed, and production release awaits owner approval.
