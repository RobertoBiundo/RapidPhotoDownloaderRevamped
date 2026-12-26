#!/usr/bin/env bash
# Starts a packaged app on a folder holding one photo and waits for its preview, which needs the
# window, the UI, ExifTool and FFmpeg to all work. Usage: packaging/smoke.sh <app command...>
set -euo pipefail

work=$(mktemp -d)
mkdir "$work/card" "$work/data"
cp "$(dirname "$0")/smoke.jpg" "$work/card/"

# Git Bash on Windows needs native paths.
card=$work/card
data=$work/data
if command -v cygpath >/dev/null; then
    card=$(cygpath -w "$card")
    data=$(cygpath -w "$data")
fi

"$@" --source "$card" --data "$data" > "$work/app.log" 2>&1 &
app=$!

for _ in $(seq 90); do
    if [ -n "$(find "$work/data/previews" -type f -name '*.jpg' 2>/dev/null)" ]; then
        echo "Smoke test passed"
        kill "$app" 2>/dev/null || true
        exit 0
    fi
    if ! kill -0 "$app" 2>/dev/null; then
        break
    fi
    sleep 1
done

kill "$app" 2>/dev/null || true
echo "Smoke test failed: no preview was made" >&2
cat "$work/app.log" >&2
exit 1
