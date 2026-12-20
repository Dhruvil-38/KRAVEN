#!/usr/bin/env bash
# Rebuild a throwaway LOCAL PostgreSQL database from the KRAVEN migrations and
# run the pgTAP security tests against it.
#
# Safety: it only ever talks to the local Unix socket (no host, no password),
# and the database name must end in "_test". It cannot reach a Supabase project.
set -euo pipefail
unset PGHOST PGHOSTADDR PGPORT PGPASSWORD PGSERVICE DATABASE_URL

DB="${KRAVEN_TEST_DB:-kraven_test}"
if [[ "$DB" != *_test ]]; then
  echo "Refusing to run: database name must end in _test" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> recreating local database $DB"
dropdb --if-exists "$DB"
createdb "$DB"
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/local-shim/supabase_shim.sql

echo "==> applying migrations (as role postgres, like Supabase)"
for f in supabase/migrations/*.sql; do
  echo "    $(basename "$f")"
  PGOPTIONS="-c role=postgres" psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done

echo "==> running pgTAP tests"
cd supabase/tests/database
pg_prove -d "$DB" --ext .sql "$@" .
