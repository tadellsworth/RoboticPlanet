#!/bin/bash
# Renders the Mandate Array (b/mandate.js; look V, default a: the owner's pick) for both teams at every time of day, then
# composes them: the tower without its head (part=base) and its head (the turned mount and the dish) alone, turned each
# of 16 ways (part=head&rot=K&n=16: 0 east, then clockwise seen from above), so the game turns the dish to the colony
# it locks onto as a turret's head. SITES=1 renders its two build stages too (unchanged by the head: the cut is below it).
# Run from renderer/; then tools/install_mandate.py. About fifteen minutes. (The lock's beam and the held colony's rings
# are drawn in code.)
set -e
cd "$(dirname "$0")/.."
V=${1:-a}
OUT=${2:-out/mandate-game}
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
    J=("mandate::$T:mandate@$t:v=$V&part=base$X"); N="mandate@$t"
    if [ "${SITES:-0}" = 1 ]; then J+=("mandate::$T:mandate-site1@$t:v=$V&site=1$X" "mandate::$T:mandate-site2@$t:v=$V&site=2$X"); N="$N mandate-site1@$t mandate-site2@$t"; fi
    for k in $(seq 0 15); do J+=("mandate::$T:mandate-head-$k@$t:v=$V&part=head&rot=$k&n=16$X"); N="$N mandate-head-$k@$t"; done
    nice -n 12 node run.js $OUT/$tod "${J[@]}" &
    NS[$t]="$N"
  done
  wait
  for t in 0 1; do nice -n 12 python3 compose.py $OUT/$tod ${NS[$t]} > /dev/null; done
done
echo done
