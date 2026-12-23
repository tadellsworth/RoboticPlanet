#!/bin/bash
# Renders the four callsigns' special units (b/rob_quartermaster.js, rob_crucible.js, rob_rainmaker.js, rob_beacon.js):
# four driving frames for both teams at every time of day, and the brake pass, then composes them as the other robots
# (compose_any.py --b1 3.5 --b2 10 --glow 1.4) and makes their brake / boost overlays (post/robot_overlays.py).
# Each scene holds three looks (v=a, b, c); the ones in the game (the owner's picks, Dec 23 2026) are named here. Run from renderer/; then
# tools/install_special.py. One unit alone: tools/render_special.sh <out dir> "crucible:rob_crucible:b". About five minutes a unit.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/special}
UNITS=${2:-"quartermaster:rob_quartermaster:a crucible:rob_crucible:b rainmaker:rob_rainmaker:a landbeacon:rob_beacon:a"}
for u in $UNITS; do
  IFS=: read -r r scene v <<< "$u"
  for tod in day morning evening night; do
    X=""; [ $tod != day ] && X="&tod=$tod"
    J=(); N=""
    for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
      for f in 0 1 2 3; do J+=("$scene::$T:$r@$t-f$f:v=$v&f=$f$X"); N="$N $r@$t-f$f"; done
    done
    nice -n 12 node run.js $OUT/$tod "${J[@]}"
    nice -n 12 python3 compose_any.py $OUT/$tod $N --b1 3.5 --b2 10 --glow 1.4 > /dev/null
  done
  nice -n 12 node run.js $OUT/brake "$scene::#38d4ff:$r-brake:v=$v&part=brake"
  python3 compose_any.py $OUT/brake $r-brake --b1 3.5 --b2 10 --glow 1.4 > /dev/null
  python3 post/robot_overlays.py $OUT/brake $OUT/brake $r
done
echo done
