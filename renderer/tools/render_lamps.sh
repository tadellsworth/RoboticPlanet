#!/bin/bash
# Renders the grow lamps' art (ART_GUIDE Batch 81): the Grove Lamp and the Farm Lamp (b/growlight.js, look A of each), for
# both teams at every time of day, composed as the other buildings (compose.py). Run from renderer/; then
# tools/install_lamps.py.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/lamps}
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"; J=()
  for t in 0:#38d4ff 1:#ff5a6e; do for k in grove:#c65bff farm:#ffd27a; do J+=("growlight:${k#*:}:${t#*:}:${k%%:*}lamp@${t%%:*}:k=${k%%:*}&v=a$X"); done; done
  nice -n 12 node run.js $OUT/$tod "${J[@]}"
  for n in grovelamp@0 grovelamp@1 farmlamp@0 farmlamp@1; do nice -n 12 python3 compose.py $OUT/$tod $n > /dev/null; done
done
