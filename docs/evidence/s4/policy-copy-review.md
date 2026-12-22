# S4 policy-copy review record

**State:** local S4 policy-copy readiness is supported by separate English and Vietnamese AI review records, route evidence, and the English final rereview recorded in [the 2026-12-20 evidence report](policy-copy-english-final-rereview-2026-12-20.md). The three minor English copy findings were corrected in the English and Vietnamese strings and checked with focused copy assertions. These AI reviews are not human approval. Publication and release remain blocked pending human editorial/security review and qualified legal/policy-copy review.

**Reviewed:** 2026-12-20. This record is not legal advice, a compliance assessment, or approval to publish. It was prepared from the local product implementation and current EN/VI strings, not from owner-supplied jurisdictional or controller details.

## Product facts represented in the draft

- Bluv-learn currently offers English and Vietnamese interfaces and learning materials, with an English fallback notice when translated content is unavailable.
- Account records contain a name, email address, preferred language for account email, and account state. Authentication records support sign-in and account protection.
- Signed-in lesson completion and assessment records are associated with the account. Guest progress and theme preference may remain in browser storage and may be lost if that storage is cleared or unavailable. Importing guest progress adds valid completions to the account and does not delete the browser copy.
- The application uses a session cookie for signed-in access. Verification, password-reset, and deletion-cancellation email templates/instructions exist, but the sender is unconfigured in this local preview; their presence does not mean those messages are delivered.
- The current account export contains profile information and completed lessons, including completions imported from the browser into the account. It excludes guest progress still stored in the browser, assessment attempts, and certificates.
- A certificate stores the learner's selected display name separately from public-display consent, alongside its book/content version, issue language/date, and status. Public verification exposes an allowlisted subset. The name appears on Bluv-learn verification pages, including pages opened from a share link, only while consent is active. Withdrawal removes the name from verification pages opened from a share link and later platform downloads; it does not revoke the certificate. Copies or cached pages held by third parties, or saved outside Bluv-learn, cannot be recalled.
- Account deletion is unavailable in this local preview because the email sender is unconfigured. With the current unconfigured sender, an otherwise valid deletion request returns unavailable and does not start deletion, revoke access, or send a cancellation email. The designed 30-day cancellation window applies only after a request succeeds with a configured sender. The local purge is operator-run after that window; this is not evidence of a production schedule or backup deletion.
- Final assessment results report how a particular attempt performed against the content version used for that attempt and do not promise a job, examination, or professional outcome. Bluv-learn certificates are platform completion certificates, not accredited qualifications or professional licenses.

## Required verification before publication

- **[NEEDS VERIFICATION] Controller and contact:** legal entity/person responsible, address, privacy contact, and complaint channel.
- **[NEEDS VERIFICATION] Jurisdiction and lawful basis:** target countries, applicable privacy/consumer laws, lawful bases, rights and request workflow, deadlines, and any required notices.
- **[NEEDS VERIFICATION] Data location and processors:** hosting region, database/mail providers, support tooling, subprocessors, cross-border transfers, and safeguards.
- **[NEEDS VERIFICATION] Retention:** authentication/security logs, progress and assessment records, certificates/audits, deletion requests, backups, and purge completion evidence.
- **[NEEDS VERIFICATION] Users needing additional protections:** minimum age, minors' consent/guardian rules, and any sensitive-data restrictions.
- **[NEEDS VERIFICATION] Cookies and browser storage:** confirm the complete inventory, duration, purpose, and whether any optional analytics or third-party storage will be added.
- **[NEEDS VERIFICATION] Deletion wording:** confirm legal retention exceptions, the 30-day cancellation period, operator purge procedure, backup treatment, and what the learner can observe.
- **[NEEDS VERIFICATION] Certificate wording:** confirm accreditation/professional-outcome disclaimers and public-display/withdrawal language for every planned launch jurisdiction.
- **[NEEDS VERIFICATION] Vietnamese editorial/security review:** an independent fluent Vietnamese reviewer must check accuracy, natural language, security implications, and parity with the English copy.

## Review gate

The locale-prefixed Privacy, Terms, and About routes are available in the running app and visibly labelled as local-preview product copy. The route code has no publication gate, so this record describes a deployment/release gate rather than an unpublished-route state: do not deploy or release these pages until the owner supplies jurisdiction/controller details and the required reviewers record their decisions. No human Vietnamese editor or qualified legal reviewer has signed off in this record. Local S4 implementation acceptance is tracked separately in the [status record](../../status.md) under the approved plan; the missing human reviews and owner-provided jurisdiction/controller details remain pre-publication and release gates.

## 2026-12-20 copy follow-up evidence

The focused assertions were added before the locale-string corrections. With Node.js 24.24.0 and pnpm 12.28.0, the initial focused run failed as expected: 1 test file, 6 failed and 10 passed. The six failures covered the three changed copy expectations in both locales.

The final focused run used:

```text
npm exec --yes --package=node@24.24.0 --package=pnpm@12.28.0 -- pnpm exec vitest run tests/unit/policies/policy-copy.test.ts
```

Result: 1 test file passed, 16/16 tests passed.

Other scoped checks used the same Node.js/pnpm wrapper and all exited 0:

- `pnpm run validate:i18n` — `Catalog validation passed: en and vi keys match and all keys are used.`
- `pnpm run check:ui-literals` — `UI literal validation passed: 70 app/component source files checked.`
- `pnpm exec eslint tests/unit/policies/policy-copy.test.ts` — passed with no findings.
- `pnpm exec prettier --check tests/unit/policies/policy-copy.test.ts messages/en.json messages/vi.json docs/evidence/s4/policy-copy-review.md` — all matched files use Prettier code style.
- `git diff --check -- tests/unit/policies/policy-copy.test.ts messages/en.json messages/vi.json docs/evidence/s4/policy-copy-review.md` — passed.
