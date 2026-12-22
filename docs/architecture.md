# Architecture

## Shape and request flow

The product is one deployable modular monolith. Business code lives in `src/modules/<name>/`; routes stay thin. Each module's server-facing public API is `index.ts`. A module with browser-safe runtime contracts may expose a narrowly named `client.ts` entrypoint for client components.

```mermaid
flowchart LR
  UI[Localized App Router] -->|facade imports only| M[Module index.ts]
  UI --> SH[src/shared/index.ts]
  UI --> I18[src/i18n/index.ts]
  M -->|use case| D[Pure domain]
  M -->|transaction + repository| DB[(PostgreSQL)]
  M --> P[src/platform adapters]
  M <-->|public API or events| M2[Other modules]
```

For a write request, the route validates all client input with the module's Zod schema, obtains the session, calls `can(user, action, resource)`, applies rate-limit and CSRF protections, invokes the module facade, and maps a stable `AppError.code` to an HTTP status through the single error mapper. A use case opens the transaction, calls repositories with that transaction, and commits the complete business operation. The route serializes a deliberately limited DTO; it never returns internal records or quiz answers before submission.

## Dependency rules

1. `src/app/**` imports public `src/modules/*/index.ts`, `src/shared/index.ts`, `src/i18n/index.ts`, and presentation-only `src/components/**`. Content client components import only `src/modules/content/client.ts`, never the server-facing content `index.ts`. The content client contract exposes browser-safe values and DTO types and has only one runtime dependency, the shared pure lesson-limit constant; its domain type references are type-only. It cannot reach schemas, application code, infrastructure, Node APIs, or server composition. The shared and i18n facades must not re-export business-module internals.
2. A module may call another module only through that module's `index.ts` or through a documented event contract. It must not import another module's `domain/`, `application/`, or `infrastructure/` files.
3. `domain/` is deterministic and pure: it performs no database, environment, filesystem, or network I/O. Project imports must be relative and resolve inside the same module's `domain/` directory; external packages require an explicit pure-dependency allowlist entry, which is currently empty.
4. A table has one owning module. Only that module's infrastructure queries or changes it. Foreign keys may refer to another module's identifiers, but do not grant table access.
5. Adapters for external services live under `src/platform/`; a business module depends on a narrow port only where it crosses that external boundary.

Enforce these rules in CI with a boundary checker and architecture tests. The checker test suite must include negative fixtures: a route importing `modules/content/infrastructure/...`, a content component importing the server facade, the content client contract importing Node or infrastructure modules, and a module importing another module's `domain/...` must each be rejected; a domain importing a module facade, app route, shared/platform/i18n code, filesystem, network, database, or Next.js APIs, reading environment variables, or calling filesystem/network runtime APIs must also fail. A client dependency-graph regression rejects transitive Node-only imports. A same-domain relative import fixture and an allowed content client contract must pass. Keep fixtures outside production source so they cannot accidentally ship. The checker must report the importing file, target, and violated rule and return a failing exit status.

Module public APIs expose command/query DTOs, not React nodes, rendered markup, or framework components. For S0, content queries return repository-owned MDX source and metadata; `src/components/lesson-body.tsx` is the server presentation edge that validates the restricted syntax and renders it. `src/shared/health-service.ts` is the explicit composition root joining the shared health contract with platform Postgres/Redis probes and logging; app routes call it only through the shared facade.

## Module map and table ownership

| Module | Responsibility | Tables owned |
| --- | --- | --- |
| `content` | Repository content, locale metadata, synced immutable content versions | `books`, `book_translations` (S0); `content_versions`, `lesson_versions`, `lesson_translations`, `quiz_question_versions`, `quiz_question_translations`, `quiz_option_versions` (introduced in S3 and reused by S3a/S3b) |
| `identity` | Accounts, sessions, verification and password-reset state; auth-provider tables | Better Auth-required identity tables (exact schema follows verified G0.4/S0 design) |
| `learning` | Server-canonical lesson completion and progress, including guest-completion import | `lesson_progress`, `progress_imports` |
| `quiz` | Server-issued attempts, answers, grading results and cooldown state | `quiz_attempts`, `quiz_attempt_answers` |
| `certificates` | Issuance, public verification state, revocation and audit | `certificates`, `certificate_audit_events` |
| `read-models` (as needed) | Purpose-built screen queries combining public module DTOs; owns any materialized projection it maintains | No source tables; a projection table belongs to this module if one is introduced |

Table names are a logical design, not a migration contract. S0 migrations establish the first owned table(s); S1–S4 add the scoped records. Later leaderboard, forum, and feedback modules are outside this design's implementation scope. Never use a generic cross-module repository.

## Cross-module screens and read models

When a screen needs data from several modules, implement a dedicated read model with a DTO shaped for that screen. It composes module facade queries or consumes documented events; it never reaches into another module's tables. Start with an in-process query composition. Add a materialized projection only for an evidenced query or latency problem, give its table to the read-model module, and make its rebuild/reconciliation behavior explicit. A read model is not a new write authority: commands still go to the owning module.

## Content and state boundaries

Content IDs (book, lesson, question, option) are stable and locale-neutral. Locale-specific text is keyed by `(content_id, locale)`. A synced content version is immutable and identified by its hash/version; progress, quiz attempts, and certificates retain the version they refer to. Updating content creates a new version rather than mutating historical snapshots. See [Data model](data-model.md) and [Internationalization](i18n.md).

## Extraction thresholds

Keep deployment simple until evidence meets a threshold. Propose extracting a module as a service only when at least one condition is sustained for four consecutive weeks and the owning team can operate it:

- A measured module-specific availability or scaling need causes at least 20% of that module's requests to miss its documented SLO, while other modules remain within SLO, and independent scaling is expected to reduce the miss rate by at least half.
- Module-specific compute consumes over 50% of application CPU or memory for at least 30% of peak hours, and profiling shows independent scaling would avoid at least 25% of total compute cost at the same SLO.
- A module requires an independently scheduled/deployed runtime for a concrete operational or compliance requirement, with a tested data ownership and failure/retry plan.

Record measurements, SLO, operational ownership, data consistency, rollback, and migration cost in an ADR before extraction. These are decision thresholds, not claims that current traffic or cost has reached them. A worker process may be separated from the web process without creating a service boundary when queue load or execution duration requires it; the job remains owned by its module and idempotent.

## Rejected alternatives

- **Global layered architecture:** rejected because layers shared across the whole codebase make table ownership and feature boundaries easy to bypass.
- **Full Clean Architecture:** rejected because separate abstractions and mapping layers for every internal call add ceremony without a demonstrated boundary problem. Keep ports at external edges.
- **Microservices from the start:** rejected because they add network failure, deployment, and data-consistency costs before independent scaling or ownership is evidenced.
- **Cross-module table access:** rejected because it silently transfers ownership and makes migrations unsafe.

## Verification status

Architecture-boundary tooling and negative-fixture behavior are requirements for S0/CI; no implementation or test is claimed by this design document. Dependency/API versions are intentionally omitted; verify official documentation and registries in G0.4 before recording choices.
