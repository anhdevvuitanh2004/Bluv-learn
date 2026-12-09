# Design patterns in this project

Use the smallest pattern that addresses an observed problem. Examples below are illustrative TypeScript shapes; exact framework and library APIs must be checked against official documentation during G0.4/S0.

## Explicit dependency passing (manual DI)

**Problem solved here:** use cases need a transaction boundary, clock, and repositories while remaining testable and framework-independent.

```ts
// src/modules/learning/application/complete-lesson.ts
export async function completeLesson(input: Input, deps: Deps) {
  return deps.db.transaction((tx) =>
    deps.progress.complete({ ...input, userId: deps.actor.userId }, tx),
  );
}
```

`deps.actor` comes from the authenticated server session; never accept the actor/user ID from client input.

**Do not use when:** a pure domain rule needs no dependency, or when the only purpose is to create a service locator. Do not add a DI container.

## Port and adapter at external boundaries

**Problem solved here:** email, storage, cache, and job delivery are external systems whose implementations may change or fail independently.

```ts
// src/modules/identity/application/ports/email-sender.ts
export type EmailSender = { send(message: LocalizedEmail): Promise<void> };
// src/platform/email/adapter.ts implements EmailSender.
```

**Do not use when:** there is one stable internal implementation and no meaningful substitution boundary; avoid interfaces for their own sake.

## Repository with optional transaction

**Problem solved here:** one module owns each table, while a use case can make multi-row state changes atomically.

```ts
// src/modules/quiz/infrastructure/attempt-repository.ts
export function createAttempt(input: NewAttempt, tx?: Transaction) {
  return (tx ?? database).insert(quizAttempts).values(input);
}
```

**Do not use when:** implementing a generic repository spanning modules or hiding a simple domain calculation. Only the quiz module queries its tables.

## Stable application error

**Problem solved here:** routes need consistent safe status mapping without coupling business rules to HTTP.

```ts
// src/shared/app-error.ts
throw new AppError("LESSON_NOT_AVAILABLE", { lessonId });
// src/app/api/error-mapper.ts maps that stable code to a safe response.
```

**Do not use when:** a value is an ordinary domain outcome that callers should handle normally. Do not put secrets or user content in error details.

## Central authorization policy (`can`)

**Problem solved here:** write and private-read decisions need consistent rules, including user-scoped progress and admin-only revocation.

```ts
// src/modules/identity/domain/can.ts (re-exported by src/modules/identity/index.ts)
export function can(user: User, action: Action, resource: Resource): boolean {
  return policy[user.kind][action](resource);
}
```

**Do not use when:** checking a non-security invariant such as whether a lesson meets a mastery threshold. Never replace resource ownership filters with a role check.

## Idempotent job for side effects

**Problem solved here:** retries must not issue duplicate certificates or send the same completion email more than once.

```ts
// src/modules/certificates/application/issue-job.ts
export async function issueJob(event: CompletionEvent, deps: Deps) {
  return deps.certificates.issueOnce(event, `certificate:${event.userId}:${event.bookId}:${event.contentVersionId}`);
}
```

**Do not use when:** a pure local calculation has no retryable side effect. Idempotency keys need a stable business identity and a database uniqueness constraint, not just an in-memory check.

## Explicit allowed transitions

**Problem solved here:** quiz attempts and certificates have constrained lifecycle changes; invalid transitions must be rejected consistently.

```ts
// src/modules/quiz/domain/attempt-transitions.ts
const allowed: Record<AttemptState, readonly AttemptState[]> = {
  started: ["submitted", "expired"], submitted: [], expired: [],
};
export function canTransition(from: AttemptState, to: AttemptState) {
  return allowed[from].includes(to);
}
```

**Do not use when:** the record has no meaningful lifecycle or a normal field update is sufficient. Keep transition validation pure and persist the change transactionally.

## Injected clock and randomness

**Problem solved here:** attempt expiry, cooldowns, timestamps, and question/option shuffling need deterministic behavior in tests and consistent time sources.

```ts
// src/shared/clock.ts
export type Clock = { now(): Date };
// src/modules/quiz/application/start-attempt.ts receives Clock and Random.
```

**Do not use when:** passing ambient time/randomness through every pure function that has no time-dependent behavior. Security-sensitive randomness must use a verified platform cryptographic API; never implement cryptography.

## Pure scoring and certificate rules

**Problem solved here:** mastery and eligibility boundaries must be deterministic and thoroughly checked before writes or issuance.

```ts
// src/modules/quiz/domain/score.ts
export function mastered(correct: number, total: number): boolean {
  return total > 0 && correct * 100 >= total * 70;
}
```

**Do not use when:** a rule depends on database state, authorization, delivery, or current time. Load required facts in the use case, then pass values into the pure rule. Cover zero, boundary, and invalid-input cases.

## Cache-aside

**Problem solved here:** repeated public content reads may benefit from caching while PostgreSQL remains authoritative.

```ts
// src/platform/cache/content-cache.ts
export async function getContent(key: string) {
  const cached = await cache.get(key);
  if (cached !== null) return cached;
  const value = await contentRepository.readCurrent(key);
  await cache.set(key, value);
  return value;
}
```

**Do not use when:** data is user-private, rapidly changing, or correctness requires immediate read-after-write without an explicit invalidation/version strategy. Redis is disposable; never write authoritative progress or quiz state only to cache.

## Rejected patterns

- **DI container:** rejected; explicit function dependencies are sufficient and make module ownership visible.
- **CQRS:** rejected as a system-wide architecture; dedicated read models solve current multi-module screen needs without separate command/query infrastructure.
- **Event sourcing:** rejected; immutable content versions and an audit log cover the concrete history requirements without replaying all state from events.
- **Microservices:** rejected until measured extraction thresholds in [Architecture](architecture.md) are met.
