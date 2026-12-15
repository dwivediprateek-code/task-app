#!/usr/bin/env bash
# Builds a clean main release, stops the app, copies and checks the database, migrates,
# switches the current release and starts it. Any failure puts the old release and data back.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIVE_ROOT="${LIVE_ROOT:-/home/prateekdwivedi/taskapp-live}"
LIVE_BACKUPS="${LIVE_BACKUPS:-${LIVE_ROOT}-backups}"
LIVE_SERVICE="${LIVE_SERVICE:-taskapp-live}"
LIVE_DB_CONTAINER="${LIVE_DB_CONTAINER:-taskapp-live-db}"
LIVE_HEALTH_URL="${LIVE_HEALTH_URL:-}"
LIVE_HEALTH_TRIES="${LIVE_HEALTH_TRIES:-60}"
export LIVE_ROOT LIVE_BACKUPS LIVE_SERVICE LIVE_DB_CONTAINER LIVE_HEALTH_URL LIVE_HEALTH_TRIES

die() { echo "live-update: $*" >&2; exit 1; }

[ -f "$LIVE_ROOT/runtime.env" ] && [ -f "$LIVE_ROOT/admin.env" ] \
  || die "the live settings are missing"
set -a
# shellcheck disable=SC1091
. "$LIVE_ROOT/runtime.env"
# shellcheck disable=SC1091
. "$LIVE_ROOT/admin.env"
set +a
: "${LIVE_SOURCE:?the live source path is missing}"

umask 077
mkdir -p "$LIVE_ROOT/releases" "$LIVE_BACKUPS"
exec 9>"$LIVE_ROOT/update.lock"
flock -n 9 || die "an update is already running"
find "$LIVE_ROOT/releases" -maxdepth 1 -type d -name '.stage-*' -exec rm -rf {} + 2>/dev/null || true

command -v git >/dev/null || die "git is not installed"
sha="$(git -C "$LIVE_SOURCE" rev-parse --verify "main^{commit}" 2>/dev/null)" \
  || die "the live source has no main branch"

stage="$LIVE_ROOT/releases/.stage-$$"
release_rel="releases/$sha"
release="$LIVE_ROOT/$release_rel"
previous="$(readlink "$LIVE_ROOT/current" 2>/dev/null || true)"
backup=""
new_release=0

cleanup_stage() { rm -rf "$stage" 2>/dev/null || true; }

if [ -d "$release" ] && [ -f "$release/dist/web/index.html" ] && [ -d "$release/node_modules" ]; then
  : # already built
else
  mkdir -p "$stage"
  git -C "$LIVE_SOURCE" archive --format=tar "$sha" | tar -x -C "$stage" \
    || { cleanup_stage; die "could not copy the new version"; }
  mapfile -d '' tracked_files < <(git -C "$LIVE_SOURCE" ls-tree -r -z --name-only "$sha")
  check_files=()
  for file in "${tracked_files[@]}"; do
    [ "$file" = "package-lock.json" ] || check_files+=("$file")
  done
  # Releases have no .git, so npm must not try the repo's prepare hook. Run the project
  # checks that need no browser before stopping or changing the running live copy.
  build_log="$LIVE_ROOT/last-update.log"
  : >"$build_log"
  chmod 600 "$build_log"
  if ! (
    cd "$stage" &&
      npm ci --ignore-scripts &&
      npm run -s lint &&
      npm run -s typecheck &&
      npm run -s boundaries &&
      npm run -s secrets &&
      ./node_modules/.bin/tsx scripts/check-words.ts "${check_files[@]}" &&
      npm run build
  ) >"$build_log" 2>&1; then
    cleanup_stage
    if [ -n "$previous" ]; then
      die "the new version did not build or pass its checks; live is still $(basename "$previous"); output is in $build_log"
    fi
    die "the new version did not build or pass its checks; live is stopped and has no previous version; output is in $build_log"
  fi
  [ -f "$stage/dist/web/index.html" ] || { cleanup_stage; die "the new version built no screens"; }
  if [ -d "$release" ]; then
    cleanup_stage
  else
    mv "$stage" "$release"
    new_release=1
  fi
fi

start_service() {
  bash "$script_dir/live.sh" start >/dev/null 2>&1
}

stop_service() {
  bash "$script_dir/live.sh" stop >/dev/null 2>&1
}

rollback() {
  local reason="$1" restore_data="$2"
  cleanup_stage
  if ! stop_service; then
    die "the update failed ($reason), and the live app could not be stopped; the copy is ${backup:-none}"
  fi
  if [ "$restore_data" = yes ] && [ -n "$backup" ] && [ -f "$backup" ]; then
    if ! bash "$script_dir/live.sh" restore "$backup" >/dev/null 2>&1; then
      die "the update failed ($reason), and restoring the backup failed; the copy is $backup"
    fi
  fi
  if [ -n "$previous" ]; then
    ln -sfn "$previous" "$LIVE_ROOT/current.next"
    mv -Tf "$LIVE_ROOT/current.next" "$LIVE_ROOT/current"
    if ! start_service; then
      die "the update failed ($reason), and the previous version did not start; the copy is ${backup:-none}"
    fi
    if [ "$new_release" = 1 ]; then rm -rf "$release"; fi
    echo "live: update failed ($reason); kept $(basename "$previous") and its data" >&2
  else
    rm -f "$LIVE_ROOT/current"
    if [ "$new_release" = 1 ]; then rm -rf "$release"; fi
    echo "live: update failed ($reason); live is stopped and has no previous version; the copy is ${backup:-none}" >&2
  fi
  exit 1
}

if ! stop_service; then
  cleanup_stage
  if [ "$new_release" = 1 ]; then rm -rf "$release"; fi
  if [ -n "$previous" ]; then
    die "could not stop the live app; live is still $(basename "$previous")"
  fi
  die "could not stop the live app; live has no previous version"
fi

if ! backup_out="$(bash "$script_dir/live.sh" backup "$sha" 2>&1)"; then
  rollback "could not copy the database" no
fi
backup="$(printf '%s\n' "$backup_out" | sed -n 's/^live: copied the database to //p' | head -n 1)"
[ -n "$backup" ] && [ -f "$backup" ] || rollback "could not copy the database" no

if ! bash "$script_dir/live.sh" check-backup "$backup" >/dev/null 2>&1; then
  rm -f "$backup"
  backup=""
  rollback "the database copy could not be checked" no
fi

if ! "$release/node_modules/.bin/tsx" "$release/src/server/commands/migrate.ts" >/dev/null 2>&1; then
  rollback "the database change failed" yes
fi

ln -sfn "$release_rel" "$LIVE_ROOT/current.next" \
  && mv -Tf "$LIVE_ROOT/current.next" "$LIVE_ROOT/current" \
  || rollback "the switch failed" yes

if ! start_service; then
  rollback "the new version did not answer" yes
fi

# Keep only the current and previous releases.
for dir in "$LIVE_ROOT/releases"/*; do
  [ -d "$dir" ] || continue
  base="$(basename "$dir")"
  if [ "releases/$base" = "$release_rel" ]; then continue; fi
  if [ -n "$previous" ] && [ "releases/$base" = "$previous" ]; then continue; fi
  rm -rf "$dir"
done
LIVE_KEEP_BACKUP="$backup" bash "$script_dir/live.sh" prune-backups >/dev/null 2>&1 || true

echo "$backup_out"
echo "live: updated to $sha"
