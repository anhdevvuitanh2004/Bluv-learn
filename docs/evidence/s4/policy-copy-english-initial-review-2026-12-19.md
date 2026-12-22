# Bluv-learn S4 English policy-copy review

**Date:** 2026-12-19
**Scope:** Read-only review of `messages/en.json`, the Privacy/Terms/About route and renderer, `docs/evidence/s4/policy-copy-review.md`, and local source/S4 plan facts. No tests, builds, servers, browsing, or repository edits were performed. This is an AI product-fact/editorial review, not human editorial, security, or qualified legal sign-off; it makes no legal or compliance determination.

## Findings

### Major — Account-deletion copy describes a flow that currently cannot complete

**Location:** [`messages/en.json`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/messages/en.json:56), `policies.privacy.sections.deletion.paragraph1`; [`messages/en.json`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/messages/en.json:71), `policies.terms.sections.accounts.paragraph1`; [`docs/evidence/s4/policy-copy-review.md`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/docs/evidence/s4/policy-copy-review.md:14).

**Issue:** The strings say a request disables access, starts the 30-day cancellation window, and can be requested. The evidence inventory repeats this as current local behavior. In the current route composition, however, account deletion uses `unconfiguredEmailSender` ([`account-deletion-service.ts`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/modules/identity/infrastructure/account-deletion-service.ts:34)); its `send()` always throws `email_sender_not_configured` ([`email-sender.ts`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/modules/identity/infrastructure/email-sender.ts:3)). The endpoint maps that error to HTTP 503 `email_unavailable` ([`route.ts`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/app/api/account/deletion/route.ts:18)). Because the email send occurs inside the deletion transaction, the failure rolls back the pending-deletion update and session revocation ([`account-deletion-postgres.mjs`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/modules/identity/infrastructure/account-deletion-postgres.mjs:8)). The configured route therefore does not start the described window or disable active access.

**Learner impact:** A learner following Terms/Privacy copy may expect their access to stop and deletion to be scheduled, but the current endpoint returns an unavailable error without committing those changes.

**Recommendation:** Until a working sender is configured, say plainly that account deletion is unavailable in this local preview, and revise the evidence inventory to distinguish the designed/local purge policy from a currently usable request flow. Before restoring present-tense availability claims, verify that a successful request commits the access/session change, sends cancellation instructions, honors the 30-day deadline, and can be purged by the documented local operator command. The same sender is wired to verification and password-reset email paths (`auth.ts:179-183`), so `messages/en.json:52` and evidence line 12 should describe those as templates/instructions only, or identify delivery as unavailable in this preview.

### Minor — Guest-progress sentence gives conflicting persistence timing

**Location:** [`messages/en.json`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/messages/en.json:43), `policies.privacy.sections.learning.paragraph1`.

**Issue:** “may be stored in this browser until you choose to import it” suggests import ends browser storage, while the next clause says import does not remove that copy. The import implementation merges and saves without deleting browser storage ([`guest-progress-store.ts`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/modules/learning/application/guest-progress-store.ts:78)).

**Learner impact:** Learners may expect import to clear browser data or may be surprised that it remains on the device afterward.

**Recommendation:** Replace “until you choose to import it” with wording such as: “Guest progress may remain in this browser. Importing it adds the valid completions to your account and does not remove the browser copy.”

### Minor — Certificate-name storage and public-display consent are not clearly separated

**Location:** [`messages/en.json`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/messages/en.json:47), `policies.privacy.sections.certificates.paragraph1`; related product-fact summary at [`docs/evidence/s4/policy-copy-review.md`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/docs/evidence/s4/policy-copy-review.md:13).

**Issue:** “the display-name choice made when it was issued” does not clearly distinguish the selected display-name value from the separate public-display consent. The certificate stores a required display-name snapshot even if public consent is off, and consent is a separate nullable field ([`schema.ts`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/modules/certificates/infrastructure/schema.ts:21)); the S4 plan also specifies a separate checkbox that defaults off (S4 §3–4).

**Learner impact:** A learner could read “hidden publicly” as “the selected name is not stored,” or could mistake choosing a name for opting into public display.

**Recommendation:** Name both facts explicitly, for example: “Your certificate stores the display name you select and a separate public-display setting. Your name appears on public verification pages only while that consent is active.” Confirm that wording against the issue form before publication.

### Minor — Withdrawal wording omits the platform share-link/preview behavior

**Location:** [`messages/en.json`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/messages/en.json:48), `policies.privacy.sections.certificates.paragraph2`; the evidence summary at [`docs/evidence/s4/policy-copy-review.md`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/docs/evidence/s4/policy-copy-review.md:13) similarly mentions pages/downloads but not previews.

**Issue:** The copy promises that withdrawal hides the name from “new platform pages and downloads.” S4 requires withdrawal to invalidate platform-controlled verification pages/DTOs, images/downloads, and share links/previews before success (S4 §3, §5 and ADR 0008 §3–5). The copy separately mentions copies shared elsewhere, but does not distinguish a platform share URL/preview from a third-party copy or cached preview.

**Learner impact:** Learners may not know whether an existing Bluv-learn share link or preview will continue displaying their name after withdrawal, or which copies cannot be changed.

**Recommendation:** State that withdrawal removes the name from platform verification pages, share links/previews, and later downloads; separately say that copies or previews cached outside Bluv-learn may remain and cannot be recalled. Verify the distinction against all platform-controlled share surfaces before publication.

### Minor — “Keep the routes unpublished” is ambiguous because the routes are registered and linked

**Location:** [`docs/evidence/s4/policy-copy-review.md`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/docs/evidence/s4/policy-copy-review.md:31).

**Issue:** The review record says to “Keep the routes unpublished.” The three route definitions call `PolicyPage` directly for either supported locale, and the locale layout adds links to all three in the footer ([`privacy/page.tsx`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/app/[locale]/privacy/page.tsx:7), [`terms/page.tsx`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/app/[locale]/terms/page.tsx:7), [`about/page.tsx`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/app/[locale]/about/page.tsx:7), [`layout.tsx`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/app/[locale]/layout.tsx:21)). The renderer has no publication or environment gate and always displays the “Local preview” label ([`policy-page.tsx`](/Users/tb/orca/workspaces/Bluv-learn/s0-implementation/src/components/policies/policy-page.tsx:98)). Thus the routes are available in any running app; the source does not implement an unpublished state.

**Learner impact:** If the app is deployed before the review gate is cleared, learners can reach draft policy pages labelled as a local preview. The evidence wording could also be mistaken for a route-level control that does not exist.

**Recommendation:** If the intended gate is deployment/release, say “Do not deploy or release the policy pages until…” and record that the local routes remain reachable. If the routes must be inaccessible in a deployed preview, add and verify an explicit route/feature gate before claiming they are unpublished.

## No-finding areas

- The three route files use the shared renderer for their matching English keys. Titles, introductions, sections, the preview label, and update date render in the page; the introduction also supplies the metadata description. Locale validation and same-page language switching are consistent in the renderer.
- The Terms statement that assessment results are tied to the content version and do not promise job, exam, or professional outcomes is consistent with S4’s version-bound assessment/certificate model and disclaimer. The platform-certificate/non-accreditation claims in Terms and About match the S4 plan.
- The Privacy copy’s broad statements about signed-in completions/assessment history, browser-held guest progress, issue language/date, and public verification omitting email/account ID/assessment history align with the local modules and S4 public DTO policy. The English fallback notice description is consistent with the locale/content fallback behavior reviewed.
- Public-name consent and certificate revocation are distinct in the S4 plan and implementation. The copy correctly says withdrawal does not revoke the certificate and that copies outside platform control cannot be recalled; the finding above asks for clearer coverage of the platform share surfaces and the third-party boundary.
- The local-preview status and review record correctly say that human Vietnamese editorial/security and qualified legal review remain open. No jurisdiction, controller, or compliance conclusion was made here.

No tests or runtime checks were run, as requested.
