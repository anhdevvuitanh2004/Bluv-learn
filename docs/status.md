# Project Status

## Current phase

- **G0.3 — Design documentation:** authoring is integrated on `main` through `9eee507`. An independent review found two major gaps: the final-test contract had no clear owning slice, and certificate locale behavior conflicted. The working tree now assigns and specifies final tests across S3/S3a/S3b and defines immutable issue-locale behavior; a fresh independent re-review is pending.
- **Application code:** none. G0 remains documentation-only; no application implementation has started.
- **Baseline:** `d647fa2` (`docs: record project setup and workflow decisions`) is the approved G0.1/G0.2 baseline. G0.3 additions and fixes are local and have not yet been pushed.
- **Environment:** `docs/environment.md` records the G0.0 checks, including Docker Desktop server `29.0.1`. No staging or production deployment has occurred.

## Phase history

| Phase | Status | Notes |
| --- | --- | --- |
| G0.0 Environment check | Complete | Shell, Node, Git, internet probe, Docker CLI/server, and Orca capabilities are recorded in `docs/environment.md`; AGENTS.md auto-loading was observed in a clean project runtime. |
| G0.1 Repository setup | Complete | Repository setup and initial project workflow are recorded in `d647fa2`. |
| G0.2 Instruction review | Complete | Targeted instruction changes were reviewed and committed in `d647fa2`. |
| G0.3 Design documentation | In re-review | Product, assumptions, architecture, patterns, data model, i18n, scoring/certificates, threat model, deployment, and S0–S4/S3a/S3b specifications are integrated. Review findings are addressed in the working tree; a fresh independent review must confirm them before G0.3 closes. |
| G0.4 Technology verification | Next | Verify versions, APIs, and tooling against official sources; record dated evidence in `docs/decisions/0001-stack.md`. |
| G0.5 Bootstrap commit/report | After G0.4 | Commit and report the completed G0 documentation. Quản lý must record the G0 decision before S0; owner approval remains required for production releases, secrets/access, and destructive production data changes. |

## Documentation checks

- `git diff --check`: passed after the latest final-test and certificate-locale edits (exit 0, no output).
- G0.3 source commits each reported `git diff --check` or `git diff --cached --check` passing.
- No configured Markdown checker or documentation test command is present in the repository.
- Application lint, typecheck, tests, build, and deployment are not applicable yet because there is no application code.

## Risks and remaining work

- Complete the fresh independent G0.3 re-review and address any remaining findings before closing the phase.
- Verify stack versions, current APIs, audit/scanning tools, and exact successful commands in G0.4; do not infer them from memory.
- Resolve account-data retention and other slice-specific open items before the affected implementation begins.
- Owner must supply domain/DNS, server access, credentials, admin identities, and Vietnamese reviewer identity at their relevant gates. No production release or use of owner secrets/access is authorized by the documentation decisions.
- Do not start S0 until G0.3–G0.5 are complete and Quản lý records the G0 approval.
