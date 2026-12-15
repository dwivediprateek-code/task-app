#!/usr/bin/env bash
# The live app's fixed private link. It is registered once and never touched by start, stop or update.
#   live-link.sh show         prints the existing live link, or exits 1
#   live-link.sh on           creates it, refusing any other mapping on its port
#   live-link.sh off          removes only the live mapping
set -euo pipefail
die() { echo "live-link: $*" >&2; exit 1; }
command -v tailscale >/dev/null || die "tailscale is not installed on this machine"

cmd="${1:-}"
port=10444
target="http://127.0.0.1:4320"
links() { # prints "https-port target" for every shared root path
  tailscale serve status --json | python3 -c '
import json, sys
for host, web in ((json.load(sys.stdin) or {}).get("Web") or {}).items():
    for path, handler in (web.get("Handlers") or {}).items():
        print(host.rsplit(":", 1)[1], handler.get("Proxy", "other") if path == "/" else "other")'
}
host() { tailscale status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))'; }

case "$cmd" in
  on)
    existing="$(links | awk -v p="$port" '$1 == p {print $2; exit}')"
    if [ -n "$existing" ]; then
      [ "$existing" = "$target" ] || die "port $port is already used by another app"
      echo "https://$(host):$port"
      exit 0
    fi
    tailscale serve --bg --https="$port" "$target" >/dev/null
    echo "https://$(host):$port" ;;
  show)
    existing="$(links | awk -v p="$port" '$1 == p {print $2; exit}')"
    [ "$existing" = "$target" ] || exit 1
    echo "https://$(host):$port" ;;
  off)
    existing="$(links | awk -v p="$port" '$1 == p {print $2; exit}')"
    [ "$existing" = "$target" ] || die "no live link points at port $port"
    tailscale serve --https="$port" off >/dev/null
    echo "live-link: removed the link on port $port" ;;
  *) die "usage: live-link.sh on|off|show" ;;
esac
