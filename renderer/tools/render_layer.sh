#!/bin/bash
# Renders the Track Layer car (ART_GUIDE Batch 51; b/layerkit.js, used by b/freight.js and b/streamliner.js part=layer*):
# for the Freight Train and the Streamliner, both teams, every time of day: the car at its three fill levels (fill=2|1|0:
# its sleepers full, half, gone), its slewing gantry alone (the game swings it while it lays) and its two lengths of rail
# alone (no team colour: the game shows them while it has Alloy). Composed as the other cars (compose_any.py --b1 3.5
# --b2 10 --glow 1.4). Run from renderer/; then tools/install_layer.py. About two minutes on four cores.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/layer}
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  J=(); N=""
  for set in freight stream; do S=$([ $set = freight ] && echo freight || echo streamliner)
    for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
      J+=("$S::$T:$set-car-layer@$t:part=layer&fill=2$X" "$S::$T:$set-car-layer-half@$t:part=layer&fill=1$X" "$S::$T:$set-car-layer-empty@$t:part=layer&fill=0$X" "$S::$T:$set-car-layer-arm@$t:part=layer-arm$X")
    done
    J+=("$S::#38d4ff:$set-car-layer-rails:part=layer-rails$X")
  done
  for j in "${J[@]}"; do N="$N $(echo "$j" | cut -d: -f4)"; done
  nice -n 12 node run.js $OUT/$tod "${J[@]}"
  nice -n 12 python3 compose_any.py $OUT/$tod $N --b1 3.5 --b2 10 --glow 1.4 > /dev/null
done
echo done
