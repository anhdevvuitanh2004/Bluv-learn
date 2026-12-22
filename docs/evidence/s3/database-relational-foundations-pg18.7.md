# Database Lesson 01 SQL lab evidence — PostgreSQL 18.7

Execution date: 2026-12-17 (Asia/Ho_Chi_Minh).

## Runtime and isolation

- Docker client/server: 29.0.1.
- Image: `postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`; local image ID `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`, architecture `arm64`.
- Container ID: `9ad82f2385e82bea42e9cdb287a3de977355ec4e250082176d168b96233b56e0`.
- The disposable container used `--network none`, no port publishing, `PGDATA=/tmp/s1-pgdata`, and tmpfs `rw,noexec,nosuid,size=536870912`. Docker inspection reported `network=none`, `port_bindings={}`, and the configured tmpfs. The image's anonymous volume `7eab76cd29db9f2400e9a3e6a055814b65c668d1489832614cbfd8f9a915dadb` was not used for PGDATA.
- `pg_isready --timeout=1 --username=postgres --dbname=s1_relational_lab` returned `/var/run/postgresql:5432 - accepting connections`.
- `psql --version` returned `psql (PostgreSQL) 18.7 (Debian 18.7-1.pgdg13+5)`.
- `SELECT inet_server_addr() IS NULL;` returned `t`, confirming the client used the container's Unix socket.

## Executed lesson SQL and observed results

The complete 11 English `sql` code fences were sent in lesson order to one `psql` session using `--no-psqlrc --echo-all --pset pager=off`. The `\d members`, `\d books`, and `\d loans` inspections ran after table creation. `\errverbose` ran after the intentional missing-member insert.

The server preflight returned:

```text
   database_name   | server_version
-------------------+--------------------------------------------------------------------------------------------------------------------------------
 s1_relational_lab | PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on aarch64-unknown-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit
(1 row)
```

`\d loans` showed the primary key, check, and required foreign keys; `\d members` and `\d books` showed their primary keys and the incoming foreign-key reference from `loans`. The catalog query returned nine columns, with only `loans.returned_on` nullable.

The first join returned two rows: 501 / Mina / Relational foundations / open, and 502 / An / Relational foundations / returned. After the practice inserts, it returned the same rows plus 503 / Sam / Transactions / open.

The intentionally invalid loan was rejected with SQLSTATE `23503`:

```text
ERROR:  23503: insert or update on table "loans" violates foreign key constraint "loans_member_id_fkey"
DETAIL:  Key (member_id)=(999) is not present in table "members".
```

After `ROLLBACK TO SAVEPOINT`, the join still returned loans 501, 502, and 503; the lookup for loan 504 returned zero rows. The separate date-check insert for loan 505 was rejected by `return_not_before_loan`. The final count was 3, and changing Sam's display name preserved the ID-based relationship:

```text
 saved_loans_after_rejections
------------------------------
                            3
(1 row)

 loan_id | borrower
---------+----------
     503 | Sam Lee
(1 row)
```

The full SQL input exited 0 after all expected checks and intentional constraint errors.

## Teardown

The runner stopped only the container ID above. Its exit cleanup verified that the exact container was absent. Follow-up `docker ps -a` checks found no container with that ID or the test name; `docker volume ls` found no entry for the exact anonymous volume ID. No port was published and the container had no network.

This is a synthetic single-session lab run, not evidence about production data or behavior on other PostgreSQL versions. The earlier PostgreSQL 17.12 and 17.4 records remain historical.
