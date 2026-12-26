#!/bin/sh
# Generates abstract JPEGs that stand in for photo thumbnails.
set -eu
out=${1:-.bench/thumbs}
mkdir -p "$out"
i=0
while [ "$i" -lt 200 ]; do
    hue=$((i * 37 % 200))
    magick -size 320x213 -seed "$i" plasma:fractal -blur 0x2 \
        -modulate "100,70,$hue" -quality 82 "$out/$(printf '%03d' "$i").jpg"
    i=$((i + 1))
done
echo "$out"
