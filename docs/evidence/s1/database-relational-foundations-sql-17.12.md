# PostgreSQL 17.12 evidence: Database relational foundations SQL

Execution date: 2026-12-12 (local workspace, Asia/Ho_Chi_Minh).

This is the current-minor run of the EN/VI lesson's SQL examples. The separate [PostgreSQL 17.4 transcript](database-relational-foundations-sql.md) is preserved as historical evidence and was not changed to represent this run.

## Isolated runtime and cleanup

Docker client and server were both 29.0.1. The official `postgres:17.12` image was pulled and reported:

```text
Digest: sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
Status: Downloaded newer image for postgres:17.12
```

The container used the unique name `bluv-s1-pg1712-sql-20261212-ec63dae0-9a6a-4e5f-8308-48e62b7bcfd9` and was started with `--detach --rm --network none`, no published port, `PGDATA=/tmp/s1-pgdata`, and a 512 MiB tmpfs at that path. Docker reported:

```text
Name=/bluv-s1-pg1712-sql-20261212-ec63dae0-9a6a-4e5f-8308-48e62b7bcfd9 Image=postgres:17.12 ImageID=sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9 NetworkMode=none Ports={} Mounts=[{"Type":"volume","Name":"7dd4b3403154005318b9f5c3612ecca449445361a3c16cbfb372d682b3a90638","Source":"/var/lib/docker/volumes/7dd4b3403154005318b9f5c3612ecca449445361a3c16cbfb372d682b3a90638/_data","Destination":"/var/lib/postgresql/data","Driver":"local","Mode":"","RW":true,"Propagation":""}] Tmpfs={"/tmp/s1-pgdata":"rw,noexec,nosuid,size=536870912"}
```

The image declares `/var/lib/postgresql/data` as a volume, so Docker created an anonymous volume there. The server used `/tmp/s1-pgdata` on tmpfs instead; no named or persistent volume was used for database data. `docker stop` returned the container name, and `--rm` removed the container and its anonymous volume. Post-run inspection found the container absent, `docker volume inspect` found no such anonymous volume, and the `/tmp` search found no matching scratch directory. There were no published ports and the container had no network.

Readiness and client version output:

```text
/var/run/postgresql:5432 - accepting connections
psql (PostgreSQL) 17.12 (Debian 17.12-1.pgdg13+1)
```

The complete SQL fences from the English lesson were sent in order with `docker exec -i bluv-s1-pg1712-sql-20261212-ec63dae0-9a6a-4e5f-8308-48e62b7bcfd9 psql --username=postgres --dbname=s1_relational_lab --no-psqlrc --echo-all --pset pager=off`. The `\d` inspections and `\errverbose` described by the lesson were also run in the same session. `psql` continued after the two intentional constraint errors.

## Actual server and SQL output

The lesson's preflight query returned the actual server version:

```text
   database_name   |                                                       server_version
-------------------+----------------------------------------------------------------------------------------------------------------------------
 s1_relational_lab | PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on aarch64-unknown-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit
(1 row)
```

All three temporary tables were created. `\d loans` reported the expected primary key, check constraint, and foreign keys:

```text
                Table "pg_temp_1.loans"
   Column    |  Type   | Collation | Nullable | Default
-------------+---------+-----------+----------+---------
 loan_id     | integer |           | not null |
 member_id   | integer |           | not null |
 book_id     | integer |           | not null |
 loaned_on   | date    |           | not null |
 returned_on | date    |          |
Indexes:
    "loans_pkey" PRIMARY KEY, btree (loan_id)
Check constraints:
    "return_not_before_loan" CHECK (returned_on IS NULL OR returned_on >= loaned_on)
Foreign-key constraints:
    "loans_book_id_fkey" FOREIGN KEY (book_id) REFERENCES books(book_id)
    "loans_member_id_fkey" FOREIGN KEY (member_id) REFERENCES members(member_id)
```

The schema query returned nine rows, with only `returned_on` nullable:

```text
 table_name | column_name  | data_type | is_nullable
------------+--------------+-----------+-------------
 books      | book_id      | integer   | NO
 books      | title        | text      | NO
 loans      | loan_id      | integer   | NO
 loans      | member_id    | integer   | NO
 loans      | book_id      | integer   | NO
 loans      | loaned_on    | date      | NO
 loans      | returned_on  | date      | YES
 members    | member_id    | integer   | NO
 members    | display_name | text      | NO
(9 rows)
```

The first join returned two rows:

```text
 loan_id | borrower |         title          |  status
---------+----------+------------------------+----------
     501 | Mina     | Relational foundations | open
     502 | An       | Relational foundations | returned
(2 rows)
```

After adding Sam's loan, the join returned three rows:

```text
 loan_id | borrower |         title          |  status
---------+----------+------------------------+----------
     501 | Mina     | Relational foundations | open
     502 | An       | Relational foundations | returned
     503 | Sam      | Transactions           | open
(3 rows)
```

The intentionally invalid member reference was rejected. `\errverbose` returned SQLSTATE `23503`, and the savepoint rollback preserved the three valid rows and left loan `504` absent:

```text
ERROR:  insert or update on table "loans" violates foreign key constraint "loans_member_id_fkey"
DETAIL:  Key (member_id)=(999) is not present in table "members".
ERROR:  23503: insert or update on table "loans" violates foreign key constraint "loans_member_id_fkey"
DETAIL:  Key (member_id)=(999) is not present in table "members".
SCHEMA NAME:  pg_temp_1
TABLE NAME:  loans
CONSTRAINT NAME:  loans_member_id_fkey
LOCATION:  ri_ReportViolation, ri_triggers.c:2654
 loan_id | borrower |         title
---------+----------+------------------------
     501 | Mina     | Relational foundations
     502 | An       | Relational foundations
     503 | Sam      | Transactions
(3 rows)

 loan_id
---------
(0 rows)
```

The separate invalid return date was rejected by the check constraint. The count stayed at three, and the ID-based lookup still found Sam after his display name changed:

```text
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

The actual table output matches the lesson's PostgreSQL 17.12 expected output. The prior PostgreSQL 17.4 transcript remains a separate historical execution, not a substitute for this run.
