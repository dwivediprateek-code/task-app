#!/usr/bin/env bash
# The preview and test database: its own container, reachable only from this computer.
#   db.sh up      start it, creating it the first time, and set up the three roles
#   db.sh status  say whether it runs
# It never touches a container that isn't taskapp-dev-db, and never deletes data.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
name=taskapp-dev-db
image=postgres:18.7-alpine

[ -f .env ] || bash scripts/setup-worktree.sh env-only
set -a; . ./.env; set +a

case "${1:-up}" in
  status) docker ps --filter "name=^$name$" --format '{{.Names}} {{.Status}}'; exit 0 ;;
  up) ;;
  *) echo "usage: db.sh up|status" >&2; exit 1 ;;
esac

if ! docker container inspect "$name" >/dev/null 2>&1; then
  docker run -d --name "$name" --restart unless-stopped \
    -p "127.0.0.1:$DB_PORT:5432" -v "$name:/var/lib/postgresql" \
    -e POSTGRES_PASSWORD="$(head -c 24 /dev/urandom | base64 | tr -d '/+=')" "$image" >/dev/null
elif [ "$(docker container inspect -f '{{.State.Running}}' "$name")" != true ]; then
  docker start "$name" >/dev/null
fi

# The first start runs a temporary server, so wait for the real one, which listens on the network.
for _ in $(seq 60); do
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres; then ready=1; break; fi
  sleep 0.5
done
[ "${ready:-}" = 1 ] || { echo "db: $name did not start. See: docker logs $name" >&2; exit 1; }

# Parallel runs, such as two worktrees, must not trip over each other: hence the lock.
docker exec -i "$name" psql -qX -v ON_ERROR_STOP=1 -U postgres \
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
echo "db: $name is ready on 127.0.0.1:$DB_PORT"
