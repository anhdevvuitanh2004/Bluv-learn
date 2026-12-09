# ADR 0002: Modular monolith with pragmatic Ports & Adapters

- Status: Accepted for G0 and S0–S4
- Date: 2026-12-09

## Context

The product needs accounts, localized repository content, learning progress, server-graded quizzes, and completion certificates. Correctness, clear table ownership, and a maintainable early deployment matter more than independent scaling at launch. Cross-module screens still need focused read queries.

## Decision

Ship one deployable modular monolith. Business modules live under `src/modules/<name>/` and expose only `index.ts`. Routes import only module facades, `src/shared/index.ts`, and `src/i18n/index.ts`; modules communicate through another module's facade or documented events. Domain code is pure. Each table belongs to one module and only its owner queries it. A use case opens transactions; repositories accept an optional transaction. Multi-module screens use dedicated read models that compose public queries or maintain explicitly owned projections.

The initial ownership map and enforcement requirements are in [Architecture](../architecture.md). CI must prove boundary rejection with negative fixtures for app-to-internal, cross-module-internal, and domain-to-infrastructure imports, plus a positive facade fixture.

## Rejected alternatives

- Global layered architecture was rejected because global layers obscure business ownership and ease cross-feature coupling.
- Full Clean Architecture was rejected because mapping and interface ceremony around internal calls has no demonstrated value here; keep ports at external boundaries.
- Microservices were rejected because independent deploys and network/data consistency costs are not justified before measured scaling or operational needs.
- DI containers, system-wide CQRS, and event sourcing were rejected; explicit dependencies, dedicated screen read models, immutable content versions, and a focused audit log address current requirements.

## Extraction criteria

Revisit service extraction only after an ADR records evidence sustained for four weeks: module-specific SLO misses affecting at least 20% of requests while others meet SLO, with a forecast to halve misses; or over 50% of app CPU/memory for at least 30% of peak hours with a forecast to cut total compute cost at least 25%; or a concrete independent runtime/compliance requirement with tested ownership, retry, and rollback. These thresholds are triggers to evaluate, not an automatic mandate. A separate worker process can be considered without changing module or data ownership.

## Consequences

The initial runtime and deployment remain simple. Module APIs, owner-scoped repositories, stable errors, idempotent side effects, and boundary tests limit coupling. A module cannot be extracted by copying it unchanged: before extraction, document its data boundary, API/event contract, observability, failure modes, and operational owner.

## Verification

No dependency version or checker implementation is selected by this ADR. G0.4 must verify official sources before versions or APIs are recorded. S0 must implement and exercise the checker fixtures; this ADR alone is not evidence that boundaries are enforced.
