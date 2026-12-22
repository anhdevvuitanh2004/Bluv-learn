# Historical PostgreSQL 17.4 evidence: Database relational foundations SQL

This is the original PostgreSQL 17.4 run record, retained as historical evidence. Its commands and transcript below describe only PostgreSQL 17.4; they are not evidence of PostgreSQL 17.12 behavior. The current-minor execution is recorded separately in `database-relational-foundations-sql-17.12.md`.

Execution date: 2026-12-12 (local workspace, Asia/Ho_Chi_Minh).

## Isolated runtime

The Docker daemon was available (Docker client/server 29.0.1). Before starting a container or running SQL, Docker Hub's official multi-platform index was inspected by digest:

```text
Name:      docker.io/library/postgres:17.4@sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad
MediaType: application/vnd.oci.image.index.v1+json
Digest:    sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad
```

The inspected OCI index included the `linux/arm64/v8` platform manifest `sha256:51a22dd7011534315b3c3f641e4a27204e90ce543674c945072176147824834e`. The image was pulled using the pinned index reference; Docker reported:

```text
docker.io/library/postgres@sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad: Pulling from library/postgres
Digest: sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad
Status: Image is up to date for postgres@sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad
docker.io/library/postgres:17.4@sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad
```

The uniquely named container was created with the pinned reference:

```sh
docker run --detach --rm --name bluv-s1-pg174-sql-20261212-5dbf34c8-8079-4740-8a9f-5f4e5abf13c6 --network none --tmpfs /var/lib/postgresql/data:rw,noexec,nosuid,size=536870912 --env POSTGRES_HOST_AUTH_METHOD=trust --env POSTGRES_DB=s1_relational_lab docker.io/library/postgres:17.4@sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad
```

It had no published ports, no network, no Docker mounts or persistent volumes, and used only a 512 MiB in-memory tmpfs for PostgreSQL data. Inspection reported:

```text
Image=docker.io/library/postgres:17.4@sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad ImageID=sha256:304ab813518754228f9f792f79d6da36359b82d8ecf418096c636725f8c930ad Network=none Ports={} Mounts=[] Tmpfs={"/var/lib/postgresql/data":"rw,noexec,nosuid,size=536870912"}
```

The server was ready on its internal Unix socket. Before any exercise SQL ran, `SELECT version();` returned:

```text
PostgreSQL 17.4 (Debian 17.4-1.pgdg120+2) on aarch64-unknown-linux-gnu, compiled by gcc (Debian 12.2.0-14) 12.2.0, 64-bit
```

This matched the required runtime. The selected local image platform was `linux/arm64`.

## SQL exercise and results

The lesson's synthetic library example and guided-practice statements were run in one `psql` session against that verified server. The data uses temporary tables and the lesson's synthetic member, book, and loan values; no external or persistent database was used. The `504` foreign-key violation was tested inside a transaction after a savepoint, then rolled back to the savepoint. The invalid return date for loan `505` was tested in a separate statement.

The invocation used `docker exec -i <container> psql --username postgres --dbname s1_relational_lab --no-psqlrc --echo-all --pset pager=off` with the same SQL statements shown in the English lesson's fenced examples. `psql` continued after the two intentional constraint errors and exited 0. Actual relevant output:

```text
 loan_id | borrower |         title          |  status
---------+----------+------------------------+----------
     501 | Mina     | Relational foundations | open
     502 | An       | Relational foundations | returned
(2 rows)

 loan_id | borrower |         title          |  status
---------+----------+------------------------+----------
     501 | Mina     | Relational foundations | open
     502 | An       | Relational foundations | returned
     503 | Sam      | Transactions           | open
(3 rows)

ERROR:  insert or update on table "loans" violates foreign key constraint "loans_member_id_fkey"
DETAIL:  Key (member_id)=(999) is not present in table "members".
ERROR:  23503: insert or update on table "loans" violates foreign key constraint "loans_member_id_fkey"
DETAIL:  Key (member_id)=(999) is not present in table "members".
SCHEMA NAME:  pg_temp_3
TABLE NAME:  loans
CONSTRAINT NAME:  loans_member_id_fkey
LOCATION:  ri_ReportViolation, ri_triggers.c:2599
 loan_id | borrower |         title
---------+----------+------------------------
     501 | Mina     | Relational foundations
     502 | An       | Relational foundations
     503 | Sam      | Transactions
(3 rows)

 loan_id
---------
(0 rows)

ERROR:  new row for relation "loans" violates check constraint "return_not_before_loan"
DETAIL:  Failing row contains (505, 103, 202, 2026-03-10, 2026-03-09).
 saved_loans_after_rejections
------------------------------
                            3
(1 row)

UPDATE 1
 loan_id | borrower
---------+----------
     503 | Sam Lee
(1 row)
```

Thus, PostgreSQL rejected the missing member reference with SQLSTATE `23503`; after rollback, valid loan IDs `501`, `502`, and `503` remained and loan `504` was absent. The earlier return date was rejected by `return_not_before_loan`, the saved count stayed at three, and changing Sam's display name left the ID-based relationship intact.

## Teardown

The container was stopped explicitly. Because it was created with `--rm`, Docker removed it; a subsequent `docker container inspect` check found no container with that name. The executed teardown reported:

```text
bluv-s1-pg174-sql-20261212-5dbf34c8-8079-4740-8a9f-5f4e5abf13c6
container_removed=bluv-s1-pg174-sql-20261212-5dbf34c8-8079-4740-8a9f-5f4e5abf13c6
image_architecture=linux/arm64
```

No staging, deployment, publication, secrets, real user data, host ports, or persistent volumes were involved.
