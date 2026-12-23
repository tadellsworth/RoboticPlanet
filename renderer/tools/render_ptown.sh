#!/bin/bash
# Renders Passenger Town, the atlas's landmark (b/ptown.js, the owner's look B, "the district"): its six standing pieces and
# the shadows they throw on the ground at every time of day, its ground and the compact one's by day only (the game grades
# them with the ground). Run from renderer/; then tools/install_ptown.py. About ten minutes. Pass piece names to render only
# those (e.g. `welcome tram`). (An old save's little houses: tools/render_landmarks.sh.)
set -e
cd "$(dirname "$0")/.."
OUT=out/ptown
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  J=()
  for n in ${@:-welcome home flats school stele tram shade-n shade-s ground ground-s}; do
    case $n in ground*) [ $tod = day ] || continue;; esac
    J+=("ptown:::$n:c=$n$X")
  done
  [ ${#J[@]} -gt 0 ] && nice -n 12 node run.js $OUT/$tod "${J[@]}"
done
echo done
