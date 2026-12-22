# Database Lesson 07: index and query plan lab evidence

Run date: 2026-12-16 (Asia/Ho_Chi_Minh)

## Isolated target

- Docker client/server: 29.0.1.
- PostgreSQL image: `postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`.
- Container: `bluv-db07-lab`; network mode `none`; port bindings `{}`; synthetic database `bluv_db07_lab`.
- Server: PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5), aarch64-unknown-linux-gnu. `inet_server_addr()` returned SQL NULL, so psql used the container-local socket.
- No production data, application service, provider credentials, network, or host TCP port was used.

The disposable container was started with:

```sh
docker run --detach --rm --network none --name bluv-db07-lab --env POSTGRES_PASSWORD=local_only --env POSTGRES_DB=bluv_db07_lab postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328
```

`pg_isready` returned `/var/run/postgresql:5432 - accepting connections`. `docker inspect` returned `network=none`, `ports={}`, and the expected image digest.

## Fixed fixture and query

The lab created a primary-keyed progress table with non-null user/lesson identifiers and a checked state. `generate_series(1, 1000)` produced 1,000 progress records across 20 user IDs and 10 lesson IDs. Each user/lesson pair occurs five times; the deterministic state assigns the same state to each of those repeated records. `ANALYZE progress_demo` ran before the first plan and after index creation.

The unchanged query was:

```sql
SELECT id, lesson_id
FROM progress_demo
WHERE user_id = 7 AND state = 'completed'
ORDER BY id;
```

The `SELECT id` result query returned the same 25 unique progress-record IDs before and after the candidate B-tree index on `(user_id, state)`. They span five completed lesson IDs, with five records per lesson; this is not a count of distinct lessons:

```text
7, 47, 87, 127, 167, 207, 247, 287, 327, 367, 407,
447, 487, 527, 567, 607, 647, 687, 727, 767, 807,
847, 887, 927, 967
```

The count query returned `total_rows = 1000` and `target_rows = 25` progress records for user 7, spread across five lesson IDs.

## Observed plans

Before the index, `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)` returned:

```text
Sort  (cost=22.58..22.64 rows=25 width=8) (actual rows=25.00 loops=1)
  Sort Key: id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=7
  ->  Seq Scan on progress_demo
        (cost=0.00..22.00 rows=25 width=8) (actual rows=25.00 loops=1)
        Filter: ((user_id = 7) AND (state = 'completed'::text))
        Rows Removed by Filter: 975
        Buffers: shared hit=7
Planning Time: 0.029 ms
Execution Time: 0.050 ms
```

The candidate was created and statistics recollected:

```sql
CREATE INDEX progress_demo_user_state_idx
    ON progress_demo (user_id, state);
ANALYZE progress_demo;
```

The second plan was:

```text
Sort  (cost=12.36..12.42 rows=25 width=8) (actual rows=25.00 loops=1)
  Sort Key: id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=7 read=1
  ->  Bitmap Heap Scan on progress_demo
        (cost=4.41..11.78 rows=25 width=8) (actual rows=25.00 loops=1)
        Recheck Cond: ((user_id = 7) AND (state = 'completed'::text))
        Heap Blocks: exact=7
        Buffers: shared hit=7 read=1
        ->  Bitmap Index Scan on progress_demo_user_state_idx
              (cost=0.00..4.40 rows=25 width=0) (actual rows=25.00 loops=1)
              Index Cond: ((user_id = 7) AND (state = 'completed'::text))
              Index Searches: 1
              Buffers: shared read=1
Planning Time: 0.051 ms
Execution Time: 0.047 ms
```

The plan changed from sequential scan plus sort to bitmap index scan, bitmap heap scan, and sort. Both plans estimated and emitted 25 rows in this run; the first filter removed 975 rows. The candidate did not provide `ORDER BY id`, so Sort remained. Estimated costs are planner units, not elapsed time.

The raw execution times are recorded as output, not as a performance claim. The fixture is small, the plan is version/data/settings-specific, buffer state differed, and `EXPLAIN ANALYZE` has measurement limitations. This run supports no production extrapolation.

## Lesson runbook correction recheck (2026-12-16)

After the clean-context review, the EN/VI setup was changed to capture the successful Docker container ID, target readiness/logs/psql/stop by that ID, and use an exit trap. The exact-name collision path now fails at `docker run` before a container ID exists, so cleanup does not stop an already named container. The readiness loop makes up to fifteen one-second probes with pauses, then logs and exits; the exit trap stops only the ID it captured. The psql command disables the pager so multi-line input is not intercepted by a terminal pager.

The first `~~~sh` block was extracted from the English lesson to `/tmp/bluv-db07-lesson-runbook.sh`; `bash -n` and `zsh -n` both exited 0. `bash /tmp/bluv-db07-lesson-runbook.sh` then exercised the actual block with image `postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`, `--network none`, and no port mapping. It printed container ID `3c21cdf6c705749ce870f581c66b01e302150c2686c34947b1253b18d763c581`; readiness returned `/var/run/postgresql:5432 - accepting connections`; psql reported PostgreSQL 18.7 and `inet_server_addr() = NULL`.

The SQL sample returned `CREATE TABLE`, `INSERT 0 1000`, and `ANALYZE`; the aggregate was `1000 | 25 | 5` for total progress records, user 7's completed records, and distinct lesson IDs. The ordered progress-record IDs were `{7,47,87,127,167,207,247,287,327,367,407,447,487,527,567,607,647,687,727,767,807,847,887,927,967}`. After `\q`, the block exited 0; `docker ps -a --filter name=bluv-db07-lab` returned no rows and `docker inspect 3c21cdf6c705749ce870f581c66b01e302150c2686c34947b1253b18d763c581` returned `no such object`, confirming the exit-trap cleanup.

## Final clean-context rereview corrections (2026-12-16)

The fourth independent review found that the Lesson 07 frontmatter omitted the curriculum's Lesson 03 filtering/sorting prerequisite and that a signal between Docker creating the container and the shell receiving command output could leave the shell without its ID. EN/VI now list Lessons 03 and 04. The runbook creates a unique temporary directory and passes its absent container-id path to Docker with --cidfile. The EXIT trap reads that recorded ID even when the command substitution has not returned, stops only the captured ID, verifies no matching ID remains, and removes its private temporary directory only after that check.

After these edits, the extracted English shell block passed bash -n and zsh -n. The exact block then ran with image postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328, --network none, and no port mapping. Docker returned container ID e457d81241373ed77de7f275de9f23d487eff00fc91a558b8ab2b87b8d865f5d. psql reported PostgreSQL 18.7 and inet_server_addr() NULL; SQL returned CREATE TABLE, INSERT 0 1000, ANALYZE, and counts of 1000 total rows and 25 matching records. The before/after plans retained the sequential scan then bitmap index/heap scan with sort, and both ordered ID lists matched the recorded 25 values. The shell exited 0. Post-run docker ps -a returned no named container, docker inspect for the exact ID returned no such object, and no /tmp/bluv-db07.* directory remained.

## Recovery-path recheck after the fifth review

The fifth clean-context review requested that the runbook print its temporary directory before Docker starts, so the recorded ID remains locatable if command output is interrupted. The English and Vietnamese blocks now print that directory and direct manual recovery to the container-id file and exact name check.

After that edit, the extracted English block again passed bash -n and zsh -n. Running the block in a terminal printed run directory /var/folders/6z/ts97c36951755ttyv7y67rdc0000gn/T//bluv-db07.OEKutkZw and container ID c2cecb579326ba543efdaa5f984b136abcfc6af897c7ee768111ac6527391c69. It connected to PostgreSQL 18.7; inet_server_addr() was NULL. The fixture returned 1,000 rows and 25 target rows. The before/after plans remained sequential scan plus sort and bitmap index/heap scan plus sort, and both ordered ID lists contained the same 25 values shown above. After psql quit, the exact script exited 0.

Post-run docker ps -a returned no row for bluv-db07-lab; docker inspect for the exact captured ID reported no such object; and the printed temporary run directory no longer existed. No port was published and S1 listeners were not touched.

## Teardown

`docker stop bluv-db07-lab` returned `bluv-db07-lab`. Since the container used `--rm`, it was removed. Exact-name `docker ps -a --format '{{.Names}}'` returned no line; `docker inspect bluv-db07-lab` reported `no such object`. A TCP listener scan for `bluv-db07`/`5432` returned no matches.
