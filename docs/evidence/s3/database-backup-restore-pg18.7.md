# Database Lesson 10: backup and restore lab evidence

Run date: 2026-12-17 (Asia/Ho_Chi_Minh)

## Isolated target

- Docker client/server: 29.0.1.
- PostgreSQL image: `postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`.
- Container name: `bluv-db10-lab`; exact container ID: `098d73a3c7dcfca5e2491ffffbb1ddffd8763f1546f9041ed4a26a6b4efb72c4`.
- Docker inspect during the run returned `network=none port_bindings={}`. The container was started with `--network none` and no published port option.
- PostgreSQL server: `18.7 (Debian 18.7-1.pgdg13+5)`. The query `SELECT inet_server_addr() IS NULL AS using_private_socket;` returned `t`, so the client used the container's Unix socket.
- `pg_dump` and `pg_restore` both reported PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5).
- All rows were synthetic. No application service, production data, provider credentials, external network, or host TCP port was used.

The image was present by digest before the run. `docker image inspect` returned image ID `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` and repo digest `postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`.

## Observed run

The exact shell block in the English Lesson 10 file was extracted to `/tmp/bluv-db10-run.sh`; both `bash -n` and `zsh -n` exited 0. After two early diagnostic runs exposed missing stdin attachment for SQL heredocs and a missing explicit dump role, the lesson was corrected. The final exact block passed with exit code 0.

The final run printed:

```text
Run directory /tmp/bluv-db10.bRid3TMs
Started container 098d73a3c7dcfca5e2491ffffbb1ddffd8763f1546f9041ed4a26a6b4efb72c4
Container network=none port_bindings={}
server_version: 18.7 (Debian 18.7-1.pgdg13+5)
using_private_socket: t
CREATE DATABASE
CREATE TABLE
CREATE TABLE
CREATE TABLE
INSERT 0 2
INSERT 0 1
INSERT 0 1
```

`pg_restore --list` included all three expected public tables: `course`, `enrollment`, and `learner`. Both `pg_dump` and the copied archive had this SHA-256:

```text
dc31a2e20ec78c8f8396bc7f683c936ab5719985611842c71b585a1b29813da3
```

The source and restored manifests were identical:

```text
courses=C1:Intro to SQL|C2:Backup basics
learners=U1:Mina
enrollments=E1:U1:C1:Intro to SQL
source_restore_match=true
```

The final command used `pg_restore --exit-on-error --no-owner --no-acl` into a separate database created from `template0`. The manifest confirms E1 joins U1 to C1, whose title is `Intro to SQL`; this checks a relationship as well as row values.

## Teardown and evidence boundary

The runbook stopped only its captured container ID. Post-run checks returned no exact-name container, `docker inspect` found no container with the captured ID, and `/tmp/bluv-db10.bRid3TMs` was absent. Docker inspect during the run showed `network=none` and empty host port bindings `{}`.

This evidence supports only the tested logical dump/restore of the supplied tiny database on the pinned PostgreSQL 18.7 image. It does not establish whole-cluster recovery, roles or tablespaces, host configuration, extension availability, application secrets, external systems, off-host protection, retention, site-loss protection, PITR, production restore time, or a business-approved RPO/RTO.
