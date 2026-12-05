#!/bin/bash
# Renders the Streamliner (b/streamliner.js, the owner's pick C "Needle") and the Freight Train's Troop Car and Tank Car
# (b/freight.js): for both teams at every time of day, the Streamliner's locomotive (one frame: its skirts hide the
# wheels), its goods car (empty: the game draws the load), its Troop Car (windows dark) and Tank Car, and the freight
# Troop Car and Tank Car; then the overlays: the lit troop windows (the game shows one per two riders) and the
# Streamliner's brake lights. Composed as the freight cars (compose_any.py --b1 3.5 --b2 10 --glow 1.4).
# Run from renderer/; then tools/install_streamliner.py. About ten minutes on four cores.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/streamliner}
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  J=(); N=""
  for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
    for p in loco wagon troop tank; do
      R=$([ $p = troop ] && echo '&riders=0' || true)
      J+=("streamliner::$T:stream-$([ $p = loco ] || [ $p = wagon ] && echo $p || echo car-$p)@$t:part=$p$R$X")
    done
    for p in troop tank; do J+=("freight::$T:freight-car-$p@$t:part=$p$X"); done
  done
  for j in "${J[@]}"; do N="$N $(echo "$j" | cut -d: -f4)"; done
  nice -n 12 node run.js $OUT/$tod "${J[@]}"
  nice -n 12 python3 compose_any.py $OUT/$tod $N --b1 3.5 --b2 10 --glow 1.4 > /dev/null
done
mkdir -p $OUT/over
nice -n 12 node run.js $OUT/over 'streamliner::#38d4ff:stream-loco-brake:part=brake' 'streamliner::#38d4ff:stream-car-troop-lights:part=troop-lit' 'freight::#38d4ff:freight-car-troop-lights:part=troop-lit'
python3 compose_any.py $OUT/over stream-loco-brake stream-car-troop-lights freight-car-troop-lights --b1 3.5 --b2 10 --glow 1.4 > /dev/null
python3 post/streamliner_overlays.py $OUT/over $OUT/over
python3 post/headlights.py $OUT/day $OUT/over > /dev/null
echo done
