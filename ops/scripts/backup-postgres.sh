#!/bin/bash
set -Eeuo pipefail
umask 077

# Never trust caller PATH for PostgreSQL clients or filesystem helpers.
# PostgreSQL clients are selected separately from an explicit protected directory.
system_path='/usr/bin:/bin:/usr/sbin:/sbin'
PATH="$system_path"
export PATH
readonly system_path
readonly python3_command='/usr/bin/python3'

fail() {
  printf 'backup-postgres: %s\n' "$1" >&2
  exit 1
}

require_value() {
  local name="$1"
  [[ -n "${!name:-}" ]] || fail "required configuration is unset: ${name}"
}

# The script has no usable defaults. Keep it inert until an approved operator
# supplies every configuration value and explicitly enables a run.
[[ "${BLUV_BACKUP_ENABLED:-}" == "YES" ]] || fail 'disabled; set BLUV_BACKUP_ENABLED=YES only for an approved run'

require_value PGHOST
require_value PGPORT
require_value PGDATABASE
require_value PGUSER
require_value PGPASSFILE
require_value BLUV_BACKUP_PG_BIN_DIR
require_value BLUV_BACKUP_EXPECTED_SERVER_ADDRESS
require_value BLUV_BACKUP_SSL_ROOT_CERT
require_value BLUV_BACKUP_OUTPUT_DIR
require_value BLUV_BACKUP_ENCRYPTION_ADAPTER

[[ "$PGPORT" =~ ^[0-9]{1,5}$ ]] || fail 'PGPORT must be a decimal port number'
port_number=$((10#$PGPORT))
(( port_number >= 1 && port_number <= 65535 )) || fail 'PGPORT is outside the valid range'
[[ "$PGDATABASE" =~ ^[A-Za-z0-9_.-]+$ ]] || fail 'PGDATABASE contains characters not allowed in the artifact name or identity query'
[[ "$PGUSER" =~ ^[A-Za-z0-9_.-]+$ ]] || fail 'PGUSER contains characters not allowed in the identity query'
[[ "$BLUV_BACKUP_PG_BIN_DIR" == /* && "$BLUV_BACKUP_PG_BIN_DIR" != "/" && "$BLUV_BACKUP_PG_BIN_DIR" != */ && "$BLUV_BACKUP_PG_BIN_DIR" != *$'\n'* && "$BLUV_BACKUP_PG_BIN_DIR" != *$'\r'* && ! -L "$BLUV_BACKUP_PG_BIN_DIR" && -d "$BLUV_BACKUP_PG_BIN_DIR" ]] || fail 'PG tool directory must be a canonical absolute non-root directory, not a symlink'
psql_path="${BLUV_BACKUP_PG_BIN_DIR}/psql"
pg_dump_path="${BLUV_BACKUP_PG_BIN_DIR}/pg_dump"
[[ ! -L "$psql_path" && -f "$psql_path" && -x "$psql_path" ]] || fail 'PG tool directory must contain a regular executable psql file, not a symlink'
[[ ! -L "$pg_dump_path" && -f "$pg_dump_path" && -x "$pg_dump_path" ]] || fail 'PG tool directory must contain a regular executable pg_dump file, not a symlink'
[[ ! -L "$PGPASSFILE" && -f "$PGPASSFILE" && -r "$PGPASSFILE" ]] || fail 'PGPASSFILE must name a readable, non-symlink secret file'
[[ ! -L "$BLUV_BACKUP_SSL_ROOT_CERT" && -f "$BLUV_BACKUP_SSL_ROOT_CERT" && -r "$BLUV_BACKUP_SSL_ROOT_CERT" ]] || fail 'BLUV_BACKUP_SSL_ROOT_CERT must name a readable, non-symlink certificate file'
[[ "$BLUV_BACKUP_OUTPUT_DIR" == /* && "$BLUV_BACKUP_OUTPUT_DIR" != "/" && "$BLUV_BACKUP_OUTPUT_DIR" != *$'\n'* && "$BLUV_BACKUP_OUTPUT_DIR" != *$'\r'* && ! -L "$BLUV_BACKUP_OUTPUT_DIR" && -d "$BLUV_BACKUP_OUTPUT_DIR" && -w "$BLUV_BACKUP_OUTPUT_DIR" ]] || fail 'BLUV_BACKUP_OUTPUT_DIR must be an existing writable absolute non-root directory, not a symlink'
[[ "$BLUV_BACKUP_ENCRYPTION_ADAPTER" == /* && "$BLUV_BACKUP_ENCRYPTION_ADAPTER" != *$'\n'* && "$BLUV_BACKUP_ENCRYPTION_ADAPTER" != *$'\r'* && ! -L "$BLUV_BACKUP_ENCRYPTION_ADAPTER" && -f "$BLUV_BACKUP_ENCRYPTION_ADAPTER" && -x "$BLUV_BACKUP_ENCRYPTION_ADAPTER" ]] || fail 'BLUV_BACKUP_ENCRYPTION_ADAPTER must be an approved absolute executable path, not a symlink'

[[ -x /usr/bin/env && -f /usr/bin/env ]] || fail 'required command is unavailable: /usr/bin/env'
[[ -x "$python3_command" && -f "$python3_command" ]] || fail 'required command is unavailable: /usr/bin/python3'
for required_command in mktemp ln rm date; do
  command -v "$required_command" >/dev/null 2>&1 || fail "required command is unavailable: ${required_command}"
done

resource_error="$(/usr/bin/env -i PATH="$system_path" HOME=/nonexistent LANG=C LC_ALL=C TZ=UTC "$python3_command" -I -c '
import os
import stat
import sys

trusted_owners = {0, os.geteuid()}
unsafe_write_or_setid = stat.S_IWGRP | stat.S_IWOTH | stat.S_ISUID | stat.S_ISGID

def secure_directory(path):
    if not os.path.isabs(path) or os.path.realpath(path) != path:
        return False
    current = "/"
    for component in path.split("/")[1:]:
        if not component:
            continue
        current = os.path.join(current, component)
        try:
            item = os.stat(current, follow_symlinks=False)
        except OSError:
            return False
        if not stat.S_ISDIR(item.st_mode) or item.st_uid not in trusted_owners:
            return False
        if item.st_mode & unsafe_write_or_setid:
            sticky_owner_protection = bool(item.st_mode & stat.S_ISVTX) and item.st_uid in trusted_owners
            if item.st_mode & (stat.S_ISUID | stat.S_ISGID) or not sticky_owner_protection:
                return False
    return True

def secure_file(path, private=False, executable=False):
    if not os.path.isabs(path) or os.path.realpath(path) != path or not secure_directory(os.path.dirname(path)):
        return False
    try:
        item = os.stat(path, follow_symlinks=False)
    except OSError:
        return False
    if not stat.S_ISREG(item.st_mode) or item.st_uid not in trusted_owners or item.st_mode & unsafe_write_or_setid:
        return False
    if not os.access(path, os.R_OK):
        return False
    if private and item.st_mode & (stat.S_IRWXG | stat.S_IRWXO):
        return False
    if executable and not os.access(path, os.X_OK):
        return False
    return True

if not secure_directory(sys.argv[1]):
    print("PG tool directory")
    sys.exit(1)
if not secure_file(sys.argv[2], executable=True):
    print("psql")
    sys.exit(1)
if not secure_file(sys.argv[3], executable=True):
    print("pg_dump")
    sys.exit(1)
if not secure_directory(sys.argv[4]):
    print("output directory")
    sys.exit(1)
if not secure_file(sys.argv[5], executable=True):
    print("encryption adapter")
    sys.exit(1)
if not secure_file(sys.argv[6], private=True):
    print("PGPASSFILE")
    sys.exit(1)
if not secure_file(sys.argv[7]):
    print("TLS root certificate")
    sys.exit(1)
' "$BLUV_BACKUP_PG_BIN_DIR" "$psql_path" "$pg_dump_path" "$BLUV_BACKUP_OUTPUT_DIR" "$BLUV_BACKUP_ENCRYPTION_ADAPTER" "$PGPASSFILE" "$BLUV_BACKUP_SSL_ROOT_CERT")" || fail "$resource_error and its path ancestors must be canonical, trusted-owned, and protected"

expected_server_address="$(/usr/bin/env -i PATH="$system_path" HOME=/nonexistent LANG=C LC_ALL=C TZ=UTC "$python3_command" -I -c '
import ipaddress
import sys

try:
    address = ipaddress.ip_address(sys.argv[1])
    if isinstance(address, ipaddress.IPv6Address) and address.scope_id is not None:
        raise ValueError
    print(address)
except ValueError:
    sys.exit(1)
' "$BLUV_BACKUP_EXPECTED_SERVER_ADDRESS" 2>/dev/null)" || fail 'expected server address must be one numeric IPv4 or IPv6 address'

# Rebuild a minimal libpq environment on every client invocation. Inherited
# PGPASSWORD, PGHOSTADDR, service files, options, and TLS overrides are ignored.
run_libpq() {
  /usr/bin/env -i \
    PATH="$system_path" \
    HOME=/nonexistent \
    LANG=C \
    LC_ALL=C \
    TZ=UTC \
    PGHOST="$PGHOST" \
    PGHOSTADDR="$expected_server_address" \
    PGPORT="$PGPORT" \
    PGDATABASE="$PGDATABASE" \
    PGUSER="$PGUSER" \
    PGPASSFILE="$PGPASSFILE" \
    PGCONNECT_TIMEOUT=5 \
    PGSSLMODE=verify-full \
    PGSSLROOTCERT="$BLUV_BACKUP_SSL_ROOT_CERT" \
    "$@"
}

identity="$(run_libpq "$psql_path" \
  --no-psqlrc \
  --no-password \
  --set=ON_ERROR_STOP=1 \
  --tuples-only \
  --no-align \
  --field-separator='|' \
  --command='SELECT current_database(), current_user, inet_server_addr()::text, inet_server_port();' 2>/dev/null)" || fail 'could not verify the connected source identity'
[[ "$identity" != *$'\n'* ]] || fail 'source identity query returned an unexpected number of rows'
IFS='|' read -r actual_database actual_user actual_address actual_port <<< "$identity"
[[ "$actual_database" == "$PGDATABASE" && "$actual_user" == "$PGUSER" && "$actual_address" == "$expected_server_address" && "$actual_port" == "$port_number" ]] || fail 'connected source identity did not match configured database, user, address, and port'

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_name="${PGDATABASE}-${timestamp}.dump.enc"
backup_path="${BLUV_BACKUP_OUTPUT_DIR%/}/${backup_name}"
checksum_path="${backup_path}.sha256"
[[ ! -e "$backup_path" && ! -e "$checksum_path" ]] || fail 'an artifact for this timestamp already exists'

work_dir=''
encrypted_archive=''
checksum_temp=''
publication_complete=0
cleanup() {
  local cleanup_failed=0
  trap - EXIT
  if (( publication_complete == 0 )); then
    if [[ -n "$backup_path" && -n "${encrypted_archive:-}" && -e "$backup_path" && -e "$encrypted_archive" && "$backup_path" -ef "$encrypted_archive" ]]; then
      rm -f -- "$backup_path" 2>/dev/null || cleanup_failed=1
    fi
    if [[ -n "$checksum_path" && -n "${checksum_temp:-}" && -e "$checksum_path" && -e "$checksum_temp" && "$checksum_path" -ef "$checksum_temp" ]]; then
      rm -f -- "$checksum_path" 2>/dev/null || cleanup_failed=1
    fi
  fi
  if [[ -n "${work_dir:-}" && -d "$work_dir" ]]; then
    rm -rf -- "$work_dir" 2>/dev/null || cleanup_failed=1
  fi
  if (( cleanup_failed != 0 )); then
    printf 'backup-postgres: cleanup could not remove all private or incomplete artifacts\n' >&2
    exit 1
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

work_dir="$(mktemp -d "${BLUV_BACKUP_OUTPUT_DIR%/}/.bluv-pg-backup.XXXXXXXX" 2>/dev/null)" || fail 'could not create private backup work directory'
encrypted_archive="${work_dir}/${backup_name}"
checksum_temp="${work_dir}/${backup_name}.sha256"

if ! run_libpq "$pg_dump_path" \
    --host "$PGHOST" \
    --port "$PGPORT" \
    --username "$PGUSER" \
    --dbname "$PGDATABASE" \
    --no-password \
    --format=custom \
    --no-owner \
    --no-acl \
    --file=- 2>/dev/null | /usr/bin/env -i \
    PATH="$system_path" \
    HOME=/nonexistent \
    TMPDIR="$work_dir" \
    LANG=C \
    LC_ALL=C \
    TZ=UTC \
    "$BLUV_BACKUP_ENCRYPTION_ADAPTER" 2>/dev/null > "$encrypted_archive"; then
  fail 'PostgreSQL dump or encryption adapter failed'
fi
[[ -s "$encrypted_archive" ]] || fail 'encryption produced an empty artifact'

digest="$(/usr/bin/env -i PATH="$system_path" HOME=/nonexistent LANG=C LC_ALL=C TZ=UTC "$python3_command" -I -c '
import hashlib
import sys

digest = hashlib.sha256()
with open(sys.argv[1], "rb") as archive:
    for chunk in iter(lambda: archive.read(1024 * 1024), b""):
        digest.update(chunk)
print(digest.hexdigest())
' "$encrypted_archive" 2>/dev/null)" || fail 'could not compute a SHA-256 digest'
[[ "$digest" =~ ^[[:xdigit:]]{64}$ ]] || fail 'could not compute a SHA-256 digest'
printf '%s  %s\n' "$digest" "$backup_name" > "$checksum_temp" 2>/dev/null || fail 'could not write temporary checksum'

ln "$encrypted_archive" "$backup_path" 2>/dev/null || fail 'could not publish encrypted artifact without overwriting'
if ! ln "$checksum_temp" "$checksum_path" 2>/dev/null; then
  fail 'could not publish checksum without overwriting'
fi
publication_complete=1

printf 'Encrypted PostgreSQL archive and SHA-256 sidecar created.\n'
