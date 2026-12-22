# Database Lesson 03 SQL lab evidence — PostgreSQL 18.7

## Run record

- Date: 2026-12-16, Asia/Ho_Chi_Minh.
- Purpose: verify the lesson fixture, scoped inner-join result, left-join result, predicate-placement diagnosis, and actual query plan.
- Runtime: PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5), aarch64; image postgres:18.7, digest sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328.
- Isolation: disposable container bluv-db03-lab with network mode none, no published TCP ports (PortBindings was an empty object), synthetic database bluv_db03_lab, and no external service. psql reported inet_server_addr() as NULL.
- Cleanup: docker stop bluv-db03-lab exited 0; docker ps -a no longer listed the auto-removed container. No database or listener was left behind.

## Commands and observations

The container used the lesson command:

```sh
docker run --detach --rm --network none --name bluv-db03-lab --env POSTGRES_PASSWORD=local_only --env POSTGRES_DB=bluv_db03_lab postgres:18.7
docker exec bluv-db03-lab pg_isready --timeout=1 --username=postgres --dbname=bluv_db03_lab
```

The final readiness check returned “/var/run/postgresql:5432 - accepting connections”. The target query returned:

```text
 database_name | server_version                                                                                                          | tcp_address
---------------+--------------------------------------------------------------------------------------------------------------------------+-------------
 bluv_db03_lab | PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on aarch64-unknown-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit | <null>
```

After creating lesson_catalog and lesson_progress and inserting the three lessons/four progress rows shown in the lesson, the completed-U1 query returned exactly:

```text
 lesson_id | title                  |  state
-----------+------------------------+----------
 L1        | Relational foundations | complete
(1 row)
```

The correctly scoped LEFT JOIN returned exactly:

```text
 lesson_id | title                  |    state
-----------+------------------------+-------------
 L1        | Relational foundations | complete
 L2        | Keys and constraints   | in_progress
 L3        | Filtering and joins    | <null>
(3 rows)
```

Moving the U1 predicate into WHERE returned L1 and L2 only (2 rows); L3 was removed. Removing user scope returned four rows: L1 for U1, L1 for U2, L2 for U1, and L3 for U2. This observed the lesson diagnosis for accidental cross-user rows and one-to-many match multiplication.

The actual EXPLAIN (COSTS OFF) output on this tiny fixture was:

```text
                              QUERY PLAN
----------------------------------------------------------------------
 Sort
   Sort Key: l.display_position, l.lesson_id
   ->  Nested Loop
         ->  Bitmap Heap Scan on lesson_progress p
               Recheck Cond: (user_id = 'U1'::text)
               Filter: (state = 'complete'::text)
               ->  Bitmap Index Scan on lesson_progress_pkey
                     Index Cond: (user_id = 'U1'::text)
         ->  Index Scan using lesson_catalog_pkey on lesson_catalog l
               Index Cond: (lesson_id = p.lesson_id)
(10 rows)
```

This plan records the observation only. It is not a performance claim and must not be presented as a production workload expectation.

## Evidence limits

Only the synthetic fixture and listed PostgreSQL 18.7 queries were run. No production data, external network, published port, or user account was involved. The lesson remains a draft and still requires independent Vietnamese editorial review before any publication gate.
