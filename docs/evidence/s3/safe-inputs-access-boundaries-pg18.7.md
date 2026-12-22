# Lesson 08 safe-inputs lab evidence

- Date: 2026-12-16
- Fixture: synthetic lesson and progress rows only
- Image: postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328
- Isolation: Docker --network none, no published port, local disposable database
- Scope: verifies prepared-value behavior and a two-user owner predicate in PostgreSQL; does not establish HTTP authentication, session validation, application authorization, or production access policy.

## Commands and results

The exact shell block in the English Lesson 08 draft was extracted to /tmp/bluv-db08-run.sh. Both shell syntax checks passed:

```text
bash -n /tmp/bluv-db08-run.sh
exit 0

zsh -n /tmp/bluv-db08-run.sh
exit 0
```

Docker image inspection reported the pinned image digest above, and the pre-run exact-name container query returned no rows. Running bash /tmp/bluv-db08-run.sh exited 0. The revised runner printed run directory /tmp/bluv-db08.yMFf5Eva before Docker startup, then reported container ID 62da7e9d761547a016c4af50d8c98decb30eed985991af4347dd1a4d162043a3. PostgreSQL accepted connections after the readiness probe. PostgreSQL reported:

```text
server_version
18.7 (Debian 18.7-1.pgdg13+5)

using_private_socket
t
```

The script created both tables and inserted three lesson rows and two progress rows. Its prepared-statement cases returned:

```text
Normal search: L2 | SQL lesson
Quote-like search: 0 rows
U1 reading P1: P1 | L1
U1 reading U2-owned P2: 0 rows
```

The quote-containing value was passed to EXECUTE as one value for the fixed slug predicate. The U1/P2 case used user U1 as parameter 1 and record P2 as parameter 2; because P2 belongs to U2, the query returned no row. These observations concern the SQL predicate only. A route-level test is still required to prove that an HTTP request obtains U1 from a validated server session rather than from the browser.

## Drizzle compilation observation

The locked local dependency is drizzle-orm 0.45.4 under Node.js v24.24.0. The executable example in the lesson called toSQL() and made no database request. It emitted:

```text
select "id", "title" from "lesson_demo" where "lesson_demo"."title" = $1
params: ["' OR '1'='1"]

select "id", "lesson_id" from "progress_demo"
where ("progress_demo"."user_id" = $1 and "progress_demo"."id" = $2)
params: ["U1", "P2"]
```

## Teardown

The lesson script exited 0 after stopping the captured container ID. The post-run exact-name docker ps query returned no rows. docker inspect for the captured ID returned “no such object”, and find /tmp -maxdepth 1 -type d -name 'bluv-db08.*' returned no paths. The database reported using_private_socket=true, and the container was run without a network or published port.
