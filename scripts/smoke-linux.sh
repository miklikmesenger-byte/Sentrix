#!/usr/bin/env bash
# Launch each packaged app in a temporary display as an ordinary user.
set -euo pipefail
test "$(id -u)" != 0
runtime=$(mktemp -d)
trap 'rm -rf -- "$runtime"' EXIT
export HOME="$runtime" XDG_CONFIG_HOME="$runtime/config" XDG_CACHE_HOME="$runtime/cache"
for exe in "$@"; do
  "$exe" --disable-gpu >"$runtime/app.log" 2>&1 &
  pid=$!
  ok=0
  for i in {1..100}; do
    kill -0 "$pid" 2>/dev/null || break
    if xdotool search --onlyvisible --name "Sentrix.*Eclipse" >/dev/null 2>&1; then
      sleep 2
      if kill -0 "$pid" 2>/dev/null; then ok=1; fi
      break
    fi
    sleep 0.25
  done
  kill "$pid" 2>/dev/null || true
  wait "$pid" || true
  if [[ "$ok" != 1 ]]; then cat "$runtime/app.log"; exit 1; fi
  echo "Packaged desktop window opened successfully with $exe"
  sleep 1
done
