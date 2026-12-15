#!/usr/bin/env bash
# The live database, in its own container, and the live runtime/admin settings.
#   live-db.sh up   creates what is missing, starts the container, and ensures the roles and database
# Test and alternative roots use LIVE_ROOT, LIVE_BACKUPS, LIVE_DB_* and LIVE_ORIGIN.
set -euo pipefail

LIVE_ROOT="${LIVE_ROOT:-/home/prateekdwivedi/taskapp-live}"
LIVE_BACKUPS="${LIVE_BACKUPS:-/home/prateekdwivedi/taskapp-live-backups}"
LIVE_DB_CONTAINER="${LIVE_DB_CONTAINER:-taskapp-live-db}"
LIVE_DB_VOLUME="${LIVE_DB_VOLUME:-taskapp-live-db}"
LIVE_DB_IMAGE="${LIVE_DB_IMAGE:-postgres:18.7-alpine}"
LIVE_DB_PORT="${LIVE_DB_PORT:-5545}"
LIVE_DB_NAME="${LIVE_DB_NAME:-taskapp_live}"
LIVE_APP_PORT="${LIVE_APP_PORT:-4320}"
LIVE_ORIGIN="${LIVE_ORIGIN:-https://prateek-ubuntu.tailbfa444.ts.net:10444}"
LIVE_SOURCE="${LIVE_SOURCE:-/home/prateekdwivedi/Code/task-app}"

die() { echo "live-db: $*" >&2; exit 1; }
umask 077
mkdir -p "$LIVE_ROOT" "$LIVE_BACKUPS"
chmod 700 "$LIVE_ROOT" "$LIVE_BACKUPS"

secret() { head -c 24 /dev/urandom | base64 | tr -d '/+='; }

if [ ! -f "$LIVE_ROOT/runtime.env" ] && [ ! -f "$LIVE_ROOT/admin.env" ]; then
  owner="$(secret)"
  accounts="$(secret)"
  product="$(secret)"
  superuser="$(secret)"
  cat >"$LIVE_ROOT/runtime.env" <<EOF
APP_COPY=live
APP_PORT=$LIVE_APP_PORT
APP_ORIGINS=$LIVE_ORIGIN
DB_HOST=127.0.0.1
DB_PORT=$LIVE_DB_PORT
DB_NAME=$LIVE_DB_NAME
DB_ACCOUNTS_PASSWORD=$accounts
DB_PRODUCT_PASSWORD=$product
EOF
  cat >"$LIVE_ROOT/admin.env" <<EOF
DB_OWNER_PASSWORD=$owner
DB_SUPERUSER_PASSWORD=$superuser
LIVE_SOURCE=$LIVE_SOURCE
EOF
elif [ ! -f "$LIVE_ROOT/runtime.env" ] || [ ! -f "$LIVE_ROOT/admin.env" ]; then
  die "one settings file is missing; restore both before starting"
fi
chmod 600 "$LIVE_ROOT/runtime.env" "$LIVE_ROOT/admin.env"
set -a
. "$LIVE_ROOT/runtime.env"
. "$LIVE_ROOT/admin.env"
set +a

command -v docker >/dev/null || die "docker is not installed"

if docker container inspect "$LIVE_DB_CONTAINER" >/dev/null 2>&1; then
  if [ "$(docker container inspect -f '{{.State.Running}}' "$LIVE_DB_CONTAINER")" != true ]; then
    docker start "$LIVE_DB_CONTAINER" >/dev/null || die "could not start $LIVE_DB_CONTAINER"
  fi
else
  docker run -d --name "$LIVE_DB_CONTAINER" --restart unless-stopped \
    -p "127.0.0.1:$LIVE_DB_PORT:5432" -v "$LIVE_DB_VOLUME:/var/lib/postgresql" \
    -e POSTGRES_PASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_IMAGE" >/dev/null \
    || die "could not create the live database container"
fi

for _ in $(seq 60); do
  if docker exec "$LIVE_DB_CONTAINER" pg_isready -q -h 127.0.0.1 -U postgres; then
    ready=1
    break
  fi
  sleep 0.5
done
[ "${ready:-}" = 1 ] || die "$LIVE_DB_CONTAINER did not answer"

docker exec -i "$LIVE_DB_CONTAINER" psql -qX -v ON_ERROR_STOP=1 -U postgres \
  -v owner="$DB_OWNER_PASSWORD" -v accounts="$DB_ACCOUNTS_PASSWORD" \
  -v product="$DB_PRODUCT_PASSWORD" -v db="$DB_NAME" >/dev/null <<'SQL'
select pg_advisory_lock(4310);
select format('create role %I login', r) from unnest(array['taskapp_owner','taskapp_accounts','taskapp_product']) r
  where not exists (select from pg_roles where rolname = r) \gexec
alter role taskapp_owner createdb password :'owner';
alter role taskapp_accounts password :'accounts';
alter role taskapp_product password :'product';
select format('create database %I owner taskapp_owner', :'db')
  where not exists (select from pg_database where datname = :'db') \gexec
SQL

echo "live-db: ready on 127.0.0.1:$LIVE_DB_PORT"
