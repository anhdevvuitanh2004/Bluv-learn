# Database Lesson 02 PostgreSQL 18.7 lab evidence

- Date: 2026-12-15 (Asia/Ho_Chi_Minh)
- Lesson: `02-modeling-keys-and-constraints`, using the SQL statements in its guided-practice section.
- Image: `postgres:18.7`, pulled from Docker Hub with digest `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`.
- Isolation: `docker run --detach --rm --network none ...`; no host port was published. The container used only the synthetic database `bluv_db02_lab` and synthetic course/learner rows.

## Version and readiness

`docker exec bluv-db02-lab pg_isready --timeout=1 --username=postgres --dbname=bluv_db02_lab` returned:

```text
/var/run/postgresql:5432 - accepting connections
```

The lesson's target query returned:

```text
 database_name |        server_version
---------------+-------------------------------
 bluv_db02_lab | PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5)
```

## Schema and observed rows

The `\d` inspections showed `courses_pkey` on `course_id`, `learners_pkey` on `learner_id`, and `enrollments_pkey` on `(learner_id, course_id)`. `enrollments` also had `enrollments_status_check` and foreign keys to `courses(course_id)` and `learners(learner_id)`. All three enrollment fields were `NOT NULL`.

The valid enrollment query returned exactly:

```text
 learner_id | course_id |  status
------------+-----------+-----------
 u01        | c01       | active
 u02        | c02       | completed
(2 rows)
```

With `psql` verbosity set to `verbose`, the deliberate errors reported:

| Attempt                           | Observed SQLSTATE | Constraint                   |
| --------------------------------- | ----------------- | ---------------------------- |
| Duplicate `(u01, c01)` enrollment | `23505`           | `enrollments_pkey`           |
| Missing course `c09`              | `23503`           | `enrollments_course_id_fkey` |
| Unsupported status `paused`       | `23514`           | `enrollments_status_check`   |
| Null status                       | `23502`           | `status` not-null constraint |

Each expected error was followed by `ROLLBACK TO SAVEPOINT`. The transaction committed and the final count query returned:

```text
 valid_enrollments
-------------------
                 2
(1 row)
```

## Teardown

`docker stop bluv-db02-lab` returned `bluv-db02-lab`. Because the container used `--rm`, `docker ps -a --filter name=bluv-db02-lab` returned no rows afterward. `lsof -nP -iTCP:5432 -sTCP:LISTEN` returned no output (exit 1); no host port was published by this run.
