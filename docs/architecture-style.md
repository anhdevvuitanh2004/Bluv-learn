# Architecture style

Use a modular monolith with pragmatic Ports & Adapters. The module is the unit of business ownership; its `index.ts` is its server-facing public API. A module that needs browser-safe runtime contracts may also expose a narrowly named `client.ts` entrypoint. The module layout is:

```text
src/modules/<module>/
  index.ts                 # exported commands and query DTOs only
  schemas.ts               # Zod boundary DTOs
  domain/                  # pure rules and types
  application/             # use cases; transaction boundaries
  infrastructure/          # repositories and external-port adapters
```

`src/app/[locale]/` handles transport concerns: parse and validate request input, establish identity and authorization, call a facade, and map its result to a response. It contains no business rules or direct repository calls. Presentation-only components live in `src/components/`; they may import browser-safe module APIs but never module internals, repositories, or schemas. The content module's server-facing `index.ts` is not client-safe, so components use its narrowly named `client.ts` contract. That contract contains browser-safe constants and DTO types, has one runtime dependency on the pure content lesson-limit constant, and may use type-only references to its domain. Keep filesystem, database, environment, network, application, infrastructure, schema, and framework dependencies out. `src/shared/` holds cross-cutting primitives (`AppError`, clock, validated environment, logger, narrow ports); `src/platform/` implements external adapters. `src/i18n/` owns locale routing and message helpers. These facades expose no module internals.

Module `index.ts` files return command/query DTOs, including repository-owned content source and metadata. They do not import React, evaluate MDX, or return React nodes/HTML. The server `LessonBody` presentation component validates the restricted MDX syntax and renders the source it receives from the public content query; repository path containment and published-book checks remain in the content infrastructure, and user/DB-sourced MDX is not accepted.

`src/shared/health-service.ts` is the deliberate cross-cutting composition root for platform health probes: it joins the Postgres and Redis adapters with the shared health policy and logger. Routes call this operation through `src/shared/index.ts`; no route constructs platform clients.

## Route and use-case flow

```mermaid
sequenceDiagram
  participant R as App route
  participant F as Module facade
  participant U as Use case
  participant Repo as Module repository
  participant DB as PostgreSQL
  R->>R: Zod parse, session, can(), rate limit, CSRF
  R->>F: validated command
  F->>U: command + injected dependencies
  U->>DB: begin transaction
  U->>Repo: operation(tx, scoped IDs)
  Repo->>DB: query owned tables
  DB-->>U: result
  U->>DB: commit
  U-->>R: domain result / AppError
  R->>R: map stable code to HTTP status; serialize DTO
```

For multi-record writes, the use case begins and owns the transaction. Repositories accept an optional transaction for composition, but do not open, commit, or roll back transactions. A single-record repository operation may omit `tx`. Validate every body, query, route parameter, and form value on the server. Resource queries use the session's user ID, never an input user ID.

## Imports and ownership

- App-owned project imports may target module `index.ts` facades, `src/shared/index.ts`, `src/i18n/index.ts`, and presentation-only components under `src/components/`. Approved framework and third-party imports such as React, Next.js, MDX, and next-intl are allowed as well. Components may use browser-safe module APIs and approved framework/third-party UI imports, but never module internals, repositories, or schemas. The content module's `index.ts` is server-only; components must use its named `client.ts` contract. That contract may expose browser-safe values and DTO types, with one runtime dependency on the pure lesson-limit constant and type-only references to its domain definitions. It cannot reach schemas, application code, infrastructure, Node APIs, or server composition.
- Server-side modules may import another module's public `index.ts` or consume its documented events; content presentation code imports only the explicitly client-safe `content/client.ts` contract.
- Domain functions have no side effects and import no infrastructure, DB, framework, or platform code.
- Each table has one owner and one querying module. Foreign keys do not transfer query authority.
- A multi-module screen uses a dedicated read model. It composes public queries or consumes events and owns only its own projection tables.

CI architecture checks must reject a route importing a module's repository, a content component importing the server facade, the content client contract importing server/runtime modules, a module importing another module's domain implementation, and a domain importing Drizzle or Next.js. Keep negative fixtures and verify they fail the checker; include an allowed content client-contract positive fixture. A client dependency-graph regression must also reject transitive Node-only imports such as `node:fs/promises`. Do not treat a manually passing source scan as proof that rejection works.

## Content sync and version retention

Repository files are the authoring source. A sync operation validates and persists content into module-owned records as immutable versions. The sync must be repeatable; same content hash must not create a duplicate version. New content gets a new version and never rewrites records referenced by existing progress, attempts, or certificates. The content module owns the version records; learning, quiz, and certificates keep stable IDs and version references through their own tables.

## Read models

Use a dedicated query DTO when a page combines data owned by multiple modules. Initially compose public facade queries in-process. Introduce a projection only after measuring a query or consistency need. A projection has a named owner, documented source events/rebuild path, and is never used as the source of truth for commands.

## Transaction, error, and response conventions

- Use-case functions receive dependencies explicitly and start transactions around atomic writes.
- Repositories take the owning module's IDs and optional transaction; they do not become cross-module data accessors.
- Domain and use cases return or throw stable `AppError` codes. One transport mapper converts codes to HTTP statuses and safe client messages.
- Log unexpected failures with the shared logger and redaction policy; never expose internal errors or sensitive identity data.
- Response DTOs are explicit allowlists. Quiz correct answers are never sent before a submission has been graded server-side.

## Deliberately deferred

Do not introduce a DI container, decorators, deep inheritance, global base repositories, or internal interfaces with only one implementation. Do not implement CQRS, event sourcing, or microservices as default architecture. Events are integration notifications, not a requirement for every use case. Add a pattern only for a concrete problem, with its rationale recorded in an ADR or this project's design-pattern guide.

Dependency and framework APIs are not pinned here. G0.4 verifies official sources before any version or API commitment.
