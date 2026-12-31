#!/bin/bash
# The drill carts (b/drillcart.js v=a; ART_GUIDE Batch 82) in their layers, at one time of day: the body with its tracks' four frames for both
# teams, the four tools' four frames, the six loads. Run from renderer/ for each of day morning evening night, then tools/install_drillcart.py.
#   bash tools/render_drillcart.sh <out> <time>
set -e
cd "$(dirname "$0")/.."
OUT=$1/$2; tod=$2; J=(); N=""
for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e'); for f in 0 1 2 3; do J+=("drillcart::$T:body@$t-f$f:v=a&part=body&f=$f&tod=$tod"); N="$N body@$t-f$f"; done; done
for k in drill drum reaper laser; do for f in 0 1 2 3; do J+=("drillcart:::$k-f$f:v=a&part=tool&tool=$k&f=$f&tod=$tod"); N="$N $k-f$f"; done; done
for l in ore stone uranium titanium fiber crystal; do J+=("drillcart:::load-$l:v=a&part=load&load=$l&tod=$tod"); N="$N load-$l"; done
nice -n 12 node run.js $OUT "${J[@]}" | grep -i err || true
nice -n 12 python3 compose_any.py $OUT $N --b1 3.5 --b2 10 --glow 0.7 > /dev/null
