# Database Lesson 05: normalization lab evidence

Run date: 2026-12-16 (Asia/Ho_Chi_Minh)

## Isolated target

The lab used synthetic rows only in a disposable PostgreSQL 18.7 container. The actual image identifier was sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328. The container was started with network mode none and no published ports:

    docker run --detach --rm --network none --name bluv-db05-lab-20261216-02 --env POSTGRES_PASSWORD=local_only --env POSTGRES_DB=bluv_db05_lab postgres:18.7

The connection check returned:

    database_name: bluv_db05_lab
    server_version: PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5), aarch64-unknown-linux-gnu
    inet_server_addr(): NULL

A transient initialization socket was observed to shut down during the first readiness probe. The lab began only after repeated psql queries returned the same database and postmaster start time, so all recorded SQL below ran against the stable server.

## Flat relation results

The one-row title update produced the two conflicting values for the same course:

    course_id | titles
    C1        | {Databases,"Database Systems"}

The deliberate C2 insert with a null learner failed as expected:

    ERROR:  23502: null value in column "learner_id" of relation "enrollment_course_flat" violates not-null constraint

Deleting both C1 enrollment rows returned DELETE 2. The subsequent title query returned 0 rows, demonstrating that the last stored course-title copies were removed with the relationship rows.

## Decomposed relation results

After inserting U1 and U2, courses C1 and C2, and only the two real C1 enrollments, the title update and key-based reconstruction returned:

    learner_id | course_id | course_title
    U1         | C1        | Database Systems
    U2         | C1        | Database Systems

The left-join count returned:

    course_id | course_title       | enrollments
    C1        | Database Systems   | 2
    C2        | Distributed Systems| 0

After DELETE 2 from Enrollment for C1, Course still contained C1 and C2, Learner still contained U1 and U2, and Enrollment returned 0 rows. These outputs verify the specific supplied rules and sample; they do not prove a dependency from arbitrary production data.

## Teardown

The runner used a shell EXIT trap to stop only bluv-db05-lab-20261216-02. Because the container was launched with --rm, it was removed at stop. A post-run docker ps -a query filtered by the exact container name returned no rows. No host port was published, inet_server_addr() was NULL, and the system PostgreSQL service was not targeted.
