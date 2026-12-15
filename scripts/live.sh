#!/usr/bin/env bash
# The live copy's one command: start, stop, logs and update.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIVE_ROOT="${LIVE_ROOT:-$script_dir}"
LIVE_BACKUPS="${LIVE_BACKUPS:-${LIVE_ROOT}-backups}"
LIVE_SERVICE="${LIVE_SERVICE:-taskapp-live}"
LIVE_DB_CONTAINER="${LIVE_DB_CONTAINER:-taskapp-live-db}"
LIVE_HEALTH_URL="${LIVE_HEALTH_URL:-}"
LIVE_HEALTH_TRIES="${LIVE_HEALTH_TRIES:-60}"
export LIVE_ROOT LIVE_BACKUPS LIVE_SERVICE LIVE_DB_CONTAINER LIVE_HEALTH_URL LIVE_HEALTH_TRIES
TMP_RESTORE_DB=""
TMP_RESTORE_CONTAINER_FILE=""
die() { echo "live: $*" >&2; exit 1; }
usage() { die "usage: live.sh start|stop|logs|update|password-link|remove-account"; }

cleanup_temp() {
  if [ -n "$TMP_RESTORE_DB" ]; then
    docker exec -e PGPASSWORD="${DB_SUPERUSER_PASSWORD:-}" "$LIVE_DB_CONTAINER" \
      dropdb -U postgres --if-exists --force "$TMP_RESTORE_DB" >/dev/null 2>&1 || true
    TMP_RESTORE_DB=""
  fi
  if [ -n "$TMP_RESTORE_CONTAINER_FILE" ]; then
    docker exec "$LIVE_DB_CONTAINER" rm -f "$TMP_RESTORE_CONTAINER_FILE" >/dev/null 2>&1 || true
    TMP_RESTORE_CONTAINER_FILE=""
  fi
}
trap cleanup_temp EXIT

load_runtime() {
  [ -f "$LIVE_ROOT/runtime.env" ] || die "live settings are missing"
  set -a
  # shellcheck disable=SC1091
  . "$LIVE_ROOT/runtime.env"
  set +a
  : "${APP_PORT:?live settings are missing APP_PORT}"
  [ -n "$LIVE_HEALTH_URL" ] || LIVE_HEALTH_URL="http://127.0.0.1:$APP_PORT/api/health"
}

load_settings() {
  [ -f "$LIVE_ROOT/runtime.env" ] && [ -f "$LIVE_ROOT/admin.env" ] \
    || die "live settings are missing"
  set -a
  # shellcheck disable=SC1091
  . "$LIVE_ROOT/runtime.env"
  # shellcheck disable=SC1091
  . "$LIVE_ROOT/admin.env"
  set +a
}

backup_file() {
  local label="$1" stamp tmp file
  [[ "$label" =~ ^[A-Za-z0-9._-]+$ ]] || die "the backup label has characters that are not allowed"
  mkdir -p "$LIVE_BACKUPS"
  chmod 700 "$LIVE_BACKUPS"
  umask 077
  stamp="$(date -u +%Y%m%dT%H%M%S%NZ)"
  file="$LIVE_BACKUPS/$stamp-$label.dump"
  tmp="$file.tmp"
  docker exec -e PGPASSWORD="$DB_OWNER_PASSWORD" "$LIVE_DB_CONTAINER" \
    pg_dump -U taskapp_owner -d "$DB_NAME" --format=custom >"$tmp" 2>/dev/null \
    || { rm -f "$tmp"; die "could not copy the live database"; }
  mv "$tmp" "$file"
  chmod 600 "$file"
  echo "$file"
}

do_backup() {
  load_settings
  [ -n "${DB_OWNER_PASSWORD:-}" ] || die "the owner database password is missing"
  local file
  file="$(backup_file "${1:-manual}")" || exit 1
  echo "live: copied the database to $file"
}

counts_of() {
  local db="$1" tables table value out=""
  tables="$(docker exec -e PGPASSWORD="$DB_OWNER_PASSWORD" "$LIVE_DB_CONTAINER" \
    psql -qXAt -U taskapp_owner -d "$db" \
    -c "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name" 2>/dev/null)" \
    || return 1
  for table in $tables; do
    value="$(docker exec -e PGPASSWORD="$DB_OWNER_PASSWORD" "$LIVE_DB_CONTAINER" \
      psql -qXAt -U taskapp_owner -d "$db" -c "select count(*) from \"$table\"" 2>/dev/null)" \
      || return 1
    out="${out}${table}:${value};"
  done
  echo "$out"
}

cleanup_stale_restore_dbs() {
  local stale
  while IFS= read -r stale; do
    case "$stale" in
      test_live_restore_*)
        docker exec -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_CONTAINER" \
          dropdb -U postgres --if-exists --force "$stale" >/dev/null 2>&1 || true ;;
    esac
  done < <(docker exec -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_CONTAINER" \
    psql -qXAt -U postgres -d postgres \
    -c "select datname from pg_database where datname like 'test_live_restore_%'" 2>/dev/null || true)
}

do_check_backup() {
  load_settings
  local file="${1:-}"
  [ -f "$file" ] || die "the backup file is missing"
  cleanup_stale_restore_dbs
  local name="test_live_restore_$$_$RANDOM"
  TMP_RESTORE_DB="$name"
  TMP_RESTORE_CONTAINER_FILE="/tmp/$name.dump"
  docker cp "$file" "$LIVE_DB_CONTAINER:$TMP_RESTORE_CONTAINER_FILE" >/dev/null 2>&1 \
    || die "could not read the backup file"
  docker exec -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_CONTAINER" \
    createdb -U postgres -O taskapp_owner "$name" >/dev/null 2>&1 \
    || die "could not make a throwaway database for the backup check"
  docker exec -e PGPASSWORD="$DB_OWNER_PASSWORD" "$LIVE_DB_CONTAINER" \
    pg_restore -U taskapp_owner -d "$name" --exit-on-error --no-owner \
    "$TMP_RESTORE_CONTAINER_FILE" >/dev/null 2>&1 \
    || die "the backup could not be restored"
  local live_counts restored_counts
  live_counts="$(counts_of "$DB_NAME")" || die "could not read the live database"
  restored_counts="$(counts_of "$name")" || die "could not read the restored backup"
  [ "$live_counts" = "$restored_counts" ] || die "the restored backup does not match the live data"
  cleanup_temp
  echo "live: backup is readable"
}

do_restore() {
  load_settings
  local file="${1:-}"
  [ -f "$file" ] || die "the backup file is missing"
  cleanup_stale_restore_dbs
  local name="test_live_restore_$$_$RANDOM"
  local previous="${DB_NAME}_old_$$"
  TMP_RESTORE_DB="$name"
  TMP_RESTORE_CONTAINER_FILE="/tmp/$name.dump"
  docker cp "$file" "$LIVE_DB_CONTAINER:$TMP_RESTORE_CONTAINER_FILE" >/dev/null 2>&1 \
    || die "could not read the backup file"
  docker exec -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_CONTAINER" \
    createdb -U postgres -O taskapp_owner "$name" >/dev/null 2>&1 \
    || die "could not make a throwaway database for the backup check"
  docker exec -e PGPASSWORD="$DB_OWNER_PASSWORD" "$LIVE_DB_CONTAINER" \
    pg_restore -U taskapp_owner -d "$name" --exit-on-error --no-owner \
    "$TMP_RESTORE_CONTAINER_FILE" >/dev/null 2>&1 \
    || die "the backup could not be restored"
  # Keep the live database under its old name until the checked copy is in place.
  if ! docker exec -i -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_CONTAINER" \
    psql -qX -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -v db="$DB_NAME" -v old="$previous" >/dev/null 2>&1 <<'SQL'
select pg_terminate_backend(pid) from pg_stat_activity
  where datname = :'db' and pid <> pg_backend_pid();
select format('alter database %I rename to %I', :'db', :'old') \gexec
SQL
  then
    die "could not move the live database aside; the live data is unchanged"
  fi
  if ! docker exec -i -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_CONTAINER" \
    psql -qX -v ON_ERROR_STOP=1 -U postgres -d postgres \
    -v db="$DB_NAME" -v restored="$name" >/dev/null 2>&1 <<'SQL'
select format('alter database %I rename to %I', :'restored', :'db') \gexec
SQL
  then
    docker exec -i -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_CONTAINER" \
      psql -qX -v ON_ERROR_STOP=1 -U postgres -d postgres \
      -v db="$DB_NAME" -v old="$previous" >/dev/null 2>&1 <<'SQL' || true
select pg_terminate_backend(pid) from pg_stat_activity
  where datname = :'old' and pid <> pg_backend_pid();
select format('alter database %I rename to %I', :'old', :'db') \gexec
SQL
    die "could not put the restored database in place; the live data is unchanged"
  fi
  docker exec -e PGPASSWORD="$DB_SUPERUSER_PASSWORD" "$LIVE_DB_CONTAINER" \
    dropdb -U postgres --if-exists --force "$previous" >/dev/null 2>&1 || true
  TMP_RESTORE_DB=""
  cleanup_temp
  echo "live: restored the database from $(basename "$file")"
}

do_prune_backups() {
  mkdir -p "$LIVE_BACKUPS"
  local file base index=0
  while IFS= read -r file; do
    [ -n "$file" ] || continue
    base="$(basename "$file")"
    if [ "$index" -lt 10 ] || { [ -n "${LIVE_KEEP_BACKUP:-}" ] && [ "$file" = "$LIVE_KEEP_BACKUP" ]; }; then
      index=$((index + 1))
      continue
    fi
    rm -f "$file"
    index=$((index + 1))
  done < <(find "$LIVE_BACKUPS" -maxdepth 1 -type f -name '*.dump' | LC_ALL=C sort -r)
}

healthy() {
  curl -fsS --max-time 2 "$LIVE_HEALTH_URL" 2>/dev/null | grep -q '"database":"connected"'
}

wait_health() {
  for _ in $(seq "$LIVE_HEALTH_TRIES"); do
    if healthy; then return 0; fi
    sleep 0.5
  done
  return 1
}

case "${1:-}" in
  start)
    load_runtime
    command -v docker >/dev/null || die "docker is not installed"
    command -v curl >/dev/null || die "curl is not installed"
    if ! docker container inspect "$LIVE_DB_CONTAINER" >/dev/null 2>&1; then
      die "the live database is missing; run the setup first"
    fi
    if [ "$(docker container inspect -f '{{.State.Running}}' "$LIVE_DB_CONTAINER")" != true ]; then
      docker start "$LIVE_DB_CONTAINER" >/dev/null || die "could not start the live database"
    fi
    for _ in $(seq 60); do
      if docker exec "$LIVE_DB_CONTAINER" pg_isready -q -h 127.0.0.1 -U postgres; then
        ready=1
        break
      fi
      sleep 0.5
    done
    [ "${ready:-}" = 1 ] || die "the live database did not answer"
    systemctl --user start "$LIVE_SERVICE" || die "could not start the live app"
    wait_health || die "the live app did not answer"
    echo "live: answering at ${APP_ORIGINS}" ;;
  stop)
    systemctl --user stop "$LIVE_SERVICE" || die "could not stop the live app"
    echo "live: stopped; data kept" ;;
  logs)
    journalctl --user -u "$LIVE_SERVICE" -n "${LINES:-100}" --no-pager \
      || die "could not read the live log" ;;
  backup)
    do_backup "${2:-manual}" ;;
  check-backup)
    do_check_backup "${2:-}" ;;
  restore)
    do_restore "${2:-}" ;;
  prune-backups)
    do_prune_backups ;;
  password-link | remove-account)
    load_settings
    command_name="$1"
    shift
    [ "${1:-}" = "--" ] && shift
    tsx_bin="$LIVE_ROOT/current/node_modules/.bin/tsx"
    [ -x "$tsx_bin" ] || die "the live app is not installed"
    if [ "$command_name" = "password-link" ]; then
      exec "$tsx_bin" "$LIVE_ROOT/current/src/server/commands/password-link.ts" "$@"
    else
      exec "$tsx_bin" "$LIVE_ROOT/current/src/server/commands/remove-account.ts" "$@"
    fi
    ;;
  update)
    [ -f "$LIVE_ROOT/current/scripts/live-update.sh" ] \
      || die "the live app is not installed"
    exec "$LIVE_ROOT/current/scripts/live-update.sh" ;;
  *) usage ;;
esac
