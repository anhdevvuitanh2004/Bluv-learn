# Project Status

## Current phase

- **G0.3 — Design documentation:** authoring and fixes are integrated on `main` through `b68a98d`. Independent reviews resolved final-test ownership, certificate issue-locale behavior, and the S0 non-published fixture boundary. The latest review found an S1 publication-gate gap: Database must remain draft through S1 and stay out of catalogs/routes/content sync until S3 validates and reviews its full content and final test. The working tree now specifies draft-validation and promotion behavior in AGENTS.md, S0/S1/S3, i18n, product, and PROMPT; a fresh independent review is pending.
- **Application code:** none. G0 remains documentation-only; no application implementation has started.
- **Baseline:** `d647fa2` (`docs: record project setup and workflow decisions`) is the approved G0.1/G0.2 baseline. G0.3 additions and fixes are local and have not yet been pushed.
- **Environment:** `docs/environment.md` records the G0.0 checks, including Docker Desktop server `29.0.1`. No staging or production deployment has occurred.

## Phase history

| Phase | Status | Notes |
| --- | --- | --- |
| G0.0 Environment check | Complete | Shell, Node, Git, internet probe, Docker CLI/server, and Orca capabilities are recorded in `docs/environment.md`; AGENTS.md auto-loading was observed in a clean project runtime. |
| G0.1 Repository setup | Complete | Repository setup and initial project workflow are recorded in `d647fa2`. |
| G0.2 Instruction review | Complete | Targeted instruction changes were reviewed and committed in `d647fa2`. |
| G0.3 Design documentation | In re-review | Product, assumptions, architecture, patterns, data model, i18n, scoring/certificates, threat model, deployment, and S0–S4/S3a/S3b specifications are integrated. Earlier findings for final-test ownership, certificate locale, and the S0 fixture/catalog boundary are resolved. The latest review found and the working tree resolves the S1 draft-publication gate; a fresh review must confirm it before G0.3 closes. |
| G0.4 Technology verification | Next | Verify versions, APIs, and tooling against official sources; record dated evidence in `docs/decisions/0001-stack.md`. |
| G0.5 Bootstrap commit/report | After G0.4 | Commit and report the completed G0 documentation. Quản lý must record the G0 decision before S0; owner approval remains required for production releases, secrets/access, and destructive production data changes. |

## Documentation checks

- `git diff --check`: pending after the latest S1 publication-gate edits.
- G0.3 source commits each reported `git diff --check` or `git diff --cached --check` passing.
- No configured Markdown checker or documentation test command is present in the repository.
- Application lint, typecheck, tests, build, and deployment are not applicable yet because there is no application code.

## Risks and remaining work

- Complete a fresh independent G0.3 re-review after the S1 publication-gate fix and address any remaining findings before closing the phase.
- Verify stack versions, current APIs, audit/scanning tools, and exact successful commands in G0.4; do not infer them from memory.
- Resolve account-data retention and other slice-specific open items before the affected implementation begins.
- Owner must supply domain/DNS, server access, credentials, admin identities, and Vietnamese reviewer identity at their relevant gates. No production release or use of owner secrets/access is authorized by the documentation decisions.
- Do not start S0 until G0.3–G0.5 are complete and Quản lý records the G0 approval.
