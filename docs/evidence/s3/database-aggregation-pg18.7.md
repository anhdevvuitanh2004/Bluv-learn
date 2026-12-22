# Database Lesson 04 SQL lab evidence — PostgreSQL 18.7

## Run record

- Date: 2026-12-16, Asia/Ho_Chi_Minh.
- Purpose: verify grouped completion counts, empty-child behavior, COUNT(*) versus nullable child-key counts, WHERE/HAVING result differences, and container teardown.
- Runtime: PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5), aarch64; image postgres:18.7, digest sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328.
- Isolation: disposable container bluv-db04-lab, network mode none, no published TCP ports (PortBindings was an empty object), synthetic database bluv_db04_lab, and no external service. psql reported inet_server_addr() as NULL.
- Cleanup: docker stop bluv-db04-lab exited 0; docker ps -a no longer listed the auto-removed container.

## Observed results

The catalog fixture had B1 with lessons L1/L2 and U1 completions for both; B2 had lesson L3 and no completion. The all-books aggregate returned:

```text
 book_id | completed_lessons
---------+-------------------
 B1      |                 2
 B2      |                 0
(2 rows)
```

The diagnostic count returned:

```text
 book_id | joined_rows | lessons_in_book | completed_lessons
---------+-------------+-----------------+-------------------
 B1      |           2 |               2 |                 2
 B2      |           1 |               1 |                 0
(2 rows)
```

Moving the U1 predicate to WHERE returned only B1=2. Keeping the predicate in ON and adding HAVING COUNT(c.lesson_id) > 0 also returned only B1=2. The results show that WHERE changes input rows before grouping while HAVING removes an already-formed zero group.

## Isolation and cleanup

Container inspect reported network=none, portBindings={}, and image sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328. The named disposable container was stopped and auto-removed. No TCP port was published, and no production data or user account was used.

Only the synthetic PostgreSQL 18.7 queries above were executed. The lesson remains a draft and still requires independent Vietnamese editorial review before any publication gate.
