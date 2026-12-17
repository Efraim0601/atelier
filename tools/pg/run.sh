#!/usr/bin/env bash
# Applique les migrations sur un Postgres 16 jetable et exécute tools/pg/test.sql.
set -euo pipefail
cd "$(dirname "$0")/../.."
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
DIR=$(mktemp -d)
PORT=${PGTEST_PORT:-55432}
chown -R postgres "$DIR" 2>/dev/null || true
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
run "$BIN/initdb -D $DIR -U postgres -A trust >/dev/null"
run "$BIN/pg_ctl -D $DIR -o '-p $PORT -k /tmp' -l $DIR/log start -w >/dev/null"
trap 'run "$BIN/pg_ctl -D $DIR stop -m fast >/dev/null"; rm -rf "$DIR"' EXIT
P="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create database t" >/dev/null
$P -d t -f tools/pg/stub.sql >/dev/null
for f in supabase/migrations/*.sql; do $P -d t -f "$f" >/dev/null; done
$P -d t -f tools/pg/test.sql
