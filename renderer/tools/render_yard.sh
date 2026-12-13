#!/bin/bash
# Renders the container yard's parts (b/yard.js: the slab with the crane's shadow, the gantry crane, its trolley, its
# spreader, a box on the stack and a box from above for the vehicles), team-neutral, at every time of day, then
# composes them. Run from renderer/; then tools/install_yard.py. About a minute.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/yard-game}
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  J=(); N=""
  for p in pad crane trolley spreader box; do J+=("yard:::yard-$p:part=$p$X"); N="$N yard-$p"; done
  nice -n 12 node run.js $OUT/$tod "${J[@]}" "yard:::yard-box-top:part=boxtop$X"
  nice -n 12 python3 compose.py $OUT/$tod $N > /dev/null
  nice -n 12 python3 compose_any.py $OUT/$tod yard-box-top --b1 3.5 --b2 10 --glow 1.4 > /dev/null
done
echo done
