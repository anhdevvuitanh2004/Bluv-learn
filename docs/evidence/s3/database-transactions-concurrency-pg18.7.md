# Database Lesson 06: transactions and concurrency lab evidence

Run date: 2026-12-16 (Asia/Ho_Chi_Minh)

## Isolated target

- Runtime: PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5), 64-bit aarch64; Docker Server 29.0.1.
- Image: `postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`.
- Container: `bluv-db06-lab`; network mode `none`; port bindings `{}`; synthetic database `bluv_db06_lab`.
- The server query returned `inet_server_addr() = NULL`, confirming the psql connection used the container's local socket. No production data or external service was used.

The initial target query returned:

```text
database_name: bluv_db06_lab
server_version: PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on aarch64-unknown-linux-gnu
inet_server_addr(): NULL
```

The test table used a primary key on `attempt_id`, non-null `learner_id` and `quiz_id`, and a check allowing only `active` or `submitted` state.

## First schedule: no uniqueness rule

Two independent Read Committed psql sessions both queried the active U1/Q7 count before either inserted. Session A returned 0; session B returned 0. A inserted A1 and committed. B then inserted B1 and committed. The final active count returned:

```text
2
```

This is the expected counterexample for a read-then-insert rule that exists only in application logic.

## Second schedule: unique partial index

The disposable table was truncated and reset. PostgreSQL created:

```text
CREATE UNIQUE INDEX one_active_attempt_per_learner_quiz
    ON public.quiz_attempt_demo USING btree (learner_id, quiz_id)
    WHERE (state = 'active'::text)
```

The empty-state check returned `active_rows = 0`. With A's A2 insert left uncommitted, B's separate Read Committed SELECT also returned `active_before_b = 0`. B's insert remained pending until A committed, then returned:

```text
ERROR:  23505: duplicate key value violates unique constraint "one_active_attempt_per_learner_quiz"
DETAIL:  Key (learner_id, quiz_id)=(U1, Q7) already exists.
```

B rolled back the aborted transaction. The final active-row query returned exactly:

```text
A2|U1|Q7|active
```

The evidence demonstrates this precise PostgreSQL 18.7 schedule and synthetic invariant; it does not establish a general guarantee for every database or application workload.

## Teardown

`docker stop bluv-db06-lab` returned the container name. Because the container was started with `--rm`, it was removed at stop. `docker ps -a --filter name=bluv-db06-lab --format '{{.Names}}'` returned no names, and `docker inspect bluv-db06-lab` reported `no such object`. No TCP port was published.
