# S4 — Certificates and Public Verification

## 1. Goal

Issue a localized platform completion certificate only after every lesson in the selected book is explicitly complete and the learner passes a separate final test at 80% or higher. Provide a privacy-limited public verification page, downloadable/shareable certificate, and authorized audited revocation.

## 2. In scope / out of scope

**In scope:** certificate eligibility/domain rules; idempotent issuance; unguessable verification code; public `/{locale}/verify/{code}` page; localized PDF/image download and sharing; selected display name; book, issue date, status; administrator revocation and audit log; localized Privacy, Terms, and About pages. S4 depends on S2 accounts/server-canonical progress, S3 server grading/content versions, S3a Testing and S3b AI-agent launch content, and approved copy/locale review.

**Out of scope:** accredited credentials, public learner profiles or progress, leaderboard/forum/feedback, production release without owner approval, and using per-lesson quiz mastery as the separate final test. Do not expose email, user ID, attempt history, or unselected profile fields on public verification pages.

## 3. Acceptance criteria

- **Given** a learner has not completed every lesson in the book or has not passed the separate final test at 80%, **when** issuance is requested, **then** no certificate is issued and the response gives a localized eligibility explanation without leaking private progress.
- **Given** every lesson is explicitly complete and the separate final-test score is at least 80%, **when** issuance is requested more than once, **then** one certificate is returned idempotently, tied to the learned content version and issue locale.
- **Given** a learner issues a certificate, **when** they choose whether their selected display name may appear publicly, **then** the choice is explicit and defaults to hidden. A public verification page shows only the consented display name (if any), book, issue date, and current status; it never exposes account or quiz history.
- **Given** a verification code is unknown, malformed, or nonexistent, **when** its public route is requested, **then** the response is 404 with no distinction that enables record enumeration.
- **Given** an authorized administrator revokes a certificate, **when** the action succeeds, **then** the revocation is visible on the public page and an audit record stores actor, time, reason, and certificate; unauthorized actors cannot revoke or alter the audit record.
- **Given** a valid certificate is downloaded or shared, **when** the learner selects `en` or `vi`, **then** the localized document and public page use that locale while preserving the original issue locale and locale-neutral book/version identity.
- **Given** certificate documents or verification routes are used with keyboard/assistive technology, **when** controls or status are encountered, **then** names, errors, and status are accessible with visible focus; automated desktop/mobile accessibility scans target zero critical/serious findings and manual VoiceOver review is recorded. Do not claim formal WCAG conformance.
- **Given** the certificate is displayed or downloaded, **when** its explanatory text is read, **then** it states that it is a platform completion certificate and not an accredited credential.

## 4. Data changes

- Certificates module owns issuance records: learner/user reference, locale-neutral book and immutable content version, final-test attempt reference/score, selected display name snapshot, nullable timestamp recording explicit public-display consent, issue locale/date, unguessable code digest or securely managed code representation, status, and revocation metadata. Consent defaults to absent; public output omits the name unless consent is recorded.
- Store revocation audit events append-only with actor, timestamp, reason, and target certificate. Use foreign keys, unique code constraint, indexes for verification lookup/user list, and transactions for eligibility check plus idempotent issuance.
- Public pages query a dedicated minimal read model/DTO; they do not query identity/progress tables directly or expose raw certificate rows.
- Avoid storing a reusable raw verification secret if a one-way lookup design can satisfy verification; use vetted cryptographic primitives only. Determine retention and deletion behavior for certificate records before implementation.

## 5. Routes/APIs, authorization, and rate limits

- Signed-in learner routes: localized eligibility/status, issuance request, certificate list/download/share. Derive user identity from session; require `can(user, action, resource)` authorization, CSRF protection, and route-specific rate limiting on writes/download generation.
- Public verification: `/{locale}/verify/{code}` accepts only the opaque code and returns minimal fields; unknown codes return 404. Apply a route-specific rate limit and uniform response/timing policy appropriate to prevent enumeration.
- Admin revocation is authenticated, admin-authorized through the central policy, CSRF-protected, rate-limited, reason-validated, and audited. No scattered role check.
- Final test uses the server-side grading/security foundation from S3 but remains a distinct book-level assessment with its own eligibility record and >=80% threshold. Public API never accepts a client score.

## 6. Security risks and mitigations

- Enumeration: high-entropy codes from approved crypto library; never expose sequential IDs; 404 for fake codes; rate-limit; minimal public fields and consistent responses.
- Early/forged issue: compute eligibility from session-scoped server records and immutable content version in a transaction; require all explicit completions plus separate final-test >=80%; use idempotency and test concurrency.
- Revocation abuse: central authorization, reason validation, append-only audit, visible revoked status, and tests for unauthorized and repeated actions.
- Privacy: expose only selected display name, book, issue date, status; escape/sanitize selected name; prevent cache leakage of private learner routes and avoid user ID/email/history in PDF metadata or URLs.
- Content/version integrity: certificate references the content version learned; retain versions needed to verify historical awards. Deletion/retention obligations must be resolved before destructive account deletion behavior is finalized.
- Rendering/documents: escape user-selected text, avoid unsafe HTML/PDF injection, localize labels and accessibility text, and secure download authorization.

## 7. i18n impact

All routes are prefixed. Localize eligibility messages, verification status, certificate document, Privacy/Terms/About, metadata, dates, and sharing labels in `en` and `vi`. Store issue locale and preserve it for historical artifacts; allow localized viewing/download without changing certificate identity. Missing translation visibly falls back to English. Vietnamese policy/legal text requires human review before publication.

## 8. Test plan

- Unit: pure eligibility boundary (all lessons, one missing, final score 79/80/81), idempotent issue rules, revocation transitions, and version/locale handling.
- Integration with real PostgreSQL: transactional issuance, foreign keys/uniques, concurrent duplicate requests, audit append-only behavior, code lookup, and user scoping.
- API/security: fake code 404; minimal public DTO; code unpredictability through library usage review (do not test own crypto); auth/CSRF/rate-limit for writes; admin authorization; revocation visible/audited; no IDOR; public-cache correctness.
- E2E: in `en` and `vi`, complete book, pass separate final test, issue, download/share, verify, revoke as authorized admin, and observe revoked status; fail eligibility paths before threshold.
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
