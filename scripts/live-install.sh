#!/usr/bin/env bash
# Installs the live copy for the first time: database, settings, livectl, user service,
# fixed Tailscale link, and the first clean release. Safe to run only by the owner on this computer.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIVE_ROOT="${LIVE_ROOT:-/home/prateekdwivedi/taskapp-live}"
LIVE_BACKUPS="${LIVE_BACKUPS:-/home/prateekdwivedi/taskapp-live-backups}"
LIVE_SERVICE="${LIVE_SERVICE:-taskapp-live}"
LIVE_DB_CONTAINER="${LIVE_DB_CONTAINER:-taskapp-live-db}"
LIVE_DB_VOLUME="${LIVE_DB_VOLUME:-taskapp-live-db}"
LIVE_DB_PORT="${LIVE_DB_PORT:-5545}"
LIVE_DB_NAME="${LIVE_DB_NAME:-taskapp_live}"
LIVE_APP_PORT="${LIVE_APP_PORT:-4320}"
LIVE_ORIGIN="${LIVE_ORIGIN:-https://prateek-ubuntu.tailbfa444.ts.net:10444}"
LIVE_SOURCE="${LIVE_SOURCE:-/home/prateekdwivedi/Code/task-app}"
LIVE_UNIT_PATH="${LIVE_UNIT_PATH:-${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/$LIVE_SERVICE.service}"
export LIVE_ROOT LIVE_BACKUPS LIVE_SERVICE LIVE_DB_CONTAINER LIVE_DB_VOLUME LIVE_DB_PORT
export LIVE_DB_NAME LIVE_APP_PORT LIVE_ORIGIN LIVE_SOURCE

die() { echo "live-install: $*" >&2; exit 1; }

umask 077
user_name="${USER:-$(id -un)}"
if command -v loginctl >/dev/null 2>&1; then
  linger="$(loginctl show-user "$user_name" -p Linger --value 2>/dev/null || true)"
  [ "$linger" = yes ] || die "lingering is not enabled for $user_name; enable it before installing the service"
fi

bash "$script_dir/live-db.sh" up || die "could not set up the live database"

install -m 700 "$script_dir/live.sh" "$LIVE_ROOT/livectl"

mkdir -p "$(dirname "$LIVE_UNIT_PATH")"
tmp_unit="$LIVE_UNIT_PATH.new"
sed "s|@LIVE_ROOT@|$LIVE_ROOT|g" "$script_dir/taskapp-live.service.in" >"$tmp_unit"
chmod 644 "$tmp_unit"
if [ -f "$LIVE_UNIT_PATH" ] && ! cmp -s "$tmp_unit" "$LIVE_UNIT_PATH"; then
  rm -f "$tmp_unit"
  die "a different live service unit is already installed"
fi
mv "$tmp_unit" "$LIVE_UNIT_PATH"

systemctl --user daemon-reload || die "could not reload the user service manager"
systemctl --user enable "$LIVE_SERVICE" >/dev/null || die "could not enable the live service"

if ! link="$(bash "$script_dir/live-link.sh" on)"; then
  die "could not register the live link"
fi

if ! bash "$script_dir/live-update.sh"; then
  systemctl --user stop "$LIVE_SERVICE" >/dev/null 2>&1 || true
  systemctl --user disable "$LIVE_SERVICE" >/dev/null 2>&1 || true
  die "the first live version did not start"
fi

echo "live: installed at $link"
