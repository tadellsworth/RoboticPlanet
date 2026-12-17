#!/bin/bash
# Renders the Mandate Array (b/mandate.js; look V, default a) for both teams at every time of day, then composes them.
# Run from renderer/; then tools/install_mandate.py. (The lock's beam and the held colony's rings are drawn in code.)
set -e
cd "$(dirname "$0")/.."
V=${1:-a}
OUT=${2:-out/mandate-game}
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  J=(); N=""
  for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
    J+=("mandate::$T:mandate@$t:v=$V$X"); N="$N mandate@$t"
  done
  nice -n 12 node run.js $OUT/$tod "${J[@]}"
  nice -n 12 python3 compose.py $OUT/$tod $N > /dev/null
done
echo done
