# AI-Agent Era Dev Handbook

A multilingual learning platform for full-stack developers working with AI agents. It organizes practical lessons into books with roadmaps, quizzes, learner progress, and completion certificates.

## Quick Start

Requirements: Node.js 24.24.0 and pnpm 12.28.0.

Before running the app, provision an isolated local PostgreSQL database and Redis service with synthetic credentials. The repository does not provide a host-service bootstrap command; `.env.example` documents the required variables but intentionally leaves their values blank. Configure `DATABASE_URL` for the empty local database and `REDIS_URL` for the local Redis service in your shell environment. Do not reuse a project or production database.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

`pnpm db:migrate` applies the committed Drizzle migrations to the database in `DATABASE_URL`. Keep both service URLs available to `pnpm dev`, then open the local URL printed by Next.js with `/en` to view the English bookshelf. For the repository's digest-pinned Compose stack, follow the [container configuration runbook](docs/deployment.md#s0-container-configuration); it requires all five service image references and keeps PostgreSQL and Redis on a private Compose network without host-published ports.

Run the basic checks with:

```sh
pnpm test
pnpm lint
pnpm typecheck
pnpm validate:content
pnpm validate:i18n
```

The S0 production bookshelf is intentionally empty. The sample lesson is available only through the isolated E2E fixture harness; it is not published catalog content.

## Launch scope

The initial learning path covers three books:

1. Database
2. Testing
3. Working with AI Agents

Other planned topics are tracked in the product plan and remain out of the initial release.

## Product principles

Correctness, security, and maintainability take priority over speed. Lessons are authored in the repository, validated before publication, and localized with English as the source language and Vietnamese as the second launch locale.

## Architecture

The application is a modular monolith built with Next.js App Router and TypeScript. Business modules own their data and expose functionality through `src/modules/<name>/index.ts`; domain rules stay separate from database and framework code. See [the architecture](docs/architecture.md), [architecture style](docs/architecture-style.md), and [design patterns](docs/design-patterns.md).

## Project guidance

Read [AGENTS.md](AGENTS.md) before making changes. Work is organized as one approved vertical slice at a time, with the current state recorded in [docs/status.md](docs/status.md) and slice requirements in [docs/slices/](docs/slices/).

Useful references:

- [Product scope](docs/product.md)
- [Internationalization](docs/i18n.md)
- [Data model](docs/data-model.md)
- [Threat model](docs/threat-model.md)

## License

Application code is licensed under MIT. Learning content is licensed under CC BY-SA.
