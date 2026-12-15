#!/usr/bin/env bash
# The live copy's one command: start, stop, logs and update.
set -euo pipefail

LIVE_ROOT="${LIVE_ROOT:-/home/prateekdwivedi/taskapp-live}"
LIVE_SERVICE="${LIVE_SERVICE:-taskapp-live}"
LIVE_DB_CONTAINER="${LIVE_DB_CONTAINER:-taskapp-live-db}"
LIVE_HEALTH_URL="${LIVE_HEALTH_URL:-}"
LIVE_HEALTH_TRIES="${LIVE_HEALTH_TRIES:-60}"
die() { echo "live: $*" >&2; exit 1; }
usage() { die "usage: live.sh start|stop|logs|update"; }

load_runtime() {
  [ -f "$LIVE_ROOT/runtime.env" ] || die "live settings are missing"
  set -a
  # shellcheck disable=SC1091
  . "$LIVE_ROOT/runtime.env"
  set +a
  : "${APP_PORT:?live settings are missing APP_PORT}"
  [ -n "$LIVE_HEALTH_URL" ] || LIVE_HEALTH_URL="http://127.0.0.1:$APP_PORT/api/health"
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
  update)
    exec "$LIVE_ROOT/current/scripts/live-update.sh" ;;
  *) usage ;;
esac
