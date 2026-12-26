#!/bin/sh
# Runs the grid benchmark and reports peak memory (PSS) of the app and its WebKit processes.
# Build first: (cd ui && npm run build) && dotnet build -c Release
# Set VISIBLE=1 to watch it on the real display instead of a headless one.
set -eu
cd "$(dirname "$0")/.."
[ -d .bench/thumbs ] || sh tools/make-sample-thumbs.sh

app_bin=src/PhotoImport.Host/bin/Release/net11.0/rapid-photo-downloader-revamped
# A headless compositor keeps the window from being hidden, which stops frames and ruins timings.
if command -v mutter >/dev/null && [ -z "${VISIBLE:-}" ]; then
    socket=photo-bench-$$
    mutter --headless --no-x11 --wayland-display "$socket" --virtual-monitor 1600x1000 \
        >.bench/mutter.log 2>&1 &
    compositor=$!
    trap 'kill "$compositor" 2>/dev/null || true' EXIT
    sleep 2
    export WAYLAND_DISPLAY="$socket" GDK_BACKEND=wayland
fi

"$app_bin" --thumbs .bench/thumbs --benchmark >.bench/benchmark.log 2>&1 &
app=$!

peak=0
settled=0
breakdown=
seconds=0
while kill -0 "$app" 2>/dev/null; do
    total=0
    current=
    for pid in $app $(ps -o pid= --ppid "$app"); do
        pss=$(awk '/^Pss:/ {print $2}' "/proc/$pid/smaps_rollup" 2>/dev/null || true)
        total=$((total + ${pss:-0}))
        current="$current $(ps -o comm= -p "$pid" || true)=$((${pss:-0} / 1024))MB"
    done
    # The last sample before exit shows what is still held after idling.
    [ "$total" -gt 0 ] && settled=$total
    if [ "$total" -gt "$peak" ]; then
        peak=$total
        breakdown=$current
    fi
    seconds=$((seconds + 1))
    if [ "$seconds" -gt 240 ]; then
        kill "$app"
        echo "Timed out" >&2
    fi
    sleep 1
done

grep -E 'PHASE|BENCHMARK|Failed|rror' .bench/benchmark.log || true
echo "Peak memory: $((peak / 1024)) MB ($breakdown )"
echo "Settled memory: $((settled / 1024)) MB"
