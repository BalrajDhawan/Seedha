#!/usr/bin/env bash
# Applies supabase/migrations to a throwaway Supabase Postgres container and runs
# the SQL tests in supabase/tests. Used in the cloud sandbox, where the full
# `supabase start` stack may not be downloadable. Needs Docker.
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE="${SUPABASE_PG_IMAGE:-supabase/postgres:17.12.0.006}"
NAME="phone-agent-test-db"
PORT="${TEST_DB_PORT:-54398}"
export PGPASSWORD=postgres
PSQL=(psql -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)

docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=postgres -p "$PORT:5432" "$IMAGE" >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT

for _ in $(seq 1 60); do
  if "${PSQL[@]}" -c 'select 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
sleep 3 # the image runs its own init scripts after first accepting connections

# auth.jwt() is created by the Auth server (GoTrue) on a real project; add the same
# definition here when it is missing so policies can be tested without the full stack.
# The auth schema belongs to supabase_admin (same password as postgres in this image).
psql -h 127.0.0.1 -p "$PORT" -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q <<'SQL'
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;
grant execute on function auth.jwt() to anon, authenticated, service_role;
SQL

for f in supabase/migrations/*.sql; do
  echo "migrate: $f"
  "${PSQL[@]}" -f "$f"
done
for f in supabase/tests/*.sql; do
  echo "test: $f"
  "${PSQL[@]}" -t -f "$f"
done
