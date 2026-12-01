#!/bin/bash
# Renders the Troop Carrier (b/carrier.js, the owner's pick B "Drover"): four driving frames with the cover shut
# (riders aboard) and four with it rolled up (empty), for both teams, at every time of day; then the brake pass and the
# brake / boost overlays (post/robot_overlays.py). Composed as the robots (compose_any.py --b1 3.5 --b2 10 --glow 1.4).
# Run from renderer/; then tools/install_carrier.py. About fifteen minutes on four cores.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/carrier}
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  J=(); N=""
  for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
    for f in 0 1 2 3; do
      J+=("carrier::$T:carrier@$t-f$f:f=$f&load=1$X"); N="$N carrier@$t-f$f"
      J+=("carrier::$T:carrier-open@$t-f$f:f=$f&load=0$X"); N="$N carrier-open@$t-f$f"
    done
  done
  nice -n 12 node run.js $OUT/$tod "${J[@]}"
  nice -n 12 python3 compose_any.py $OUT/$tod $N --b1 3.5 --b2 10 --glow 1.4 > /dev/null
done
mkdir -p $OUT/brake
nice -n 12 node run.js $OUT/brake 'carrier::#38d4ff:carrier-brake:part=brake'
python3 compose_any.py $OUT/brake carrier-brake --b1 3.5 --b2 10 --glow 1.4 > /dev/null
python3 post/robot_overlays.py $OUT/brake $OUT/brake carrier
echo done
