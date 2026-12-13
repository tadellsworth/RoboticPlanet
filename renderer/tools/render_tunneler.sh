#!/bin/bash
# Renders the Tunneler set (the owner's pick A, "Auger", Dec 12 2026; ART_GUIDE, the Tunneler): the Tunneler
# (b/tunneler.js v=a) with its cutter head's four frames for both teams; the tunnel portal (b/portal.js v=a) facing
# each way (s, n, e, w: the way its mouth looks) open in both team colours and sealed (caved in); the spoil heap
# (b/spoil.js v=a) fresh and grown. Day art; then all of it again re-lit for morning, evening and night (into
# <out>/<time>/, as the other robots and buildings: the Tunneler's lamps and beacon and the open portals' sodium lamps
# light up at evening and night, the team strips glow; a sealed portal stays dark). Composed as the robots
# (compose_any.py --b1 3.5 --b2 10 --glow 1.4). Run from renderer/; then tools/install_tunneler.py. About five minutes.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/tunneler}
J=(); N=""
for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
  for f in 0 1 2 3; do J+=("tunneler::$T:tunneler@$t-f$f:v=a&f=$f"); N="$N tunneler@$t-f$f"; done
  for d in s n e w; do J+=("portal::$T:portal-$d@$t:v=a&dir=$d"); N="$N portal-$d@$t"; done
done
for d in s n e w; do J+=("portal:::portal-$d-sealed:v=a&dir=$d&state=sealed"); N="$N portal-$d-sealed"; done
for g in 1 2; do J+=("spoil:::spoil-$g:v=a&g=$g"); N="$N spoil-$g"; done
nice -n 12 node run.js $OUT "${J[@]}"
nice -n 12 python3 compose_any.py $OUT $N --b1 3.5 --b2 10 --glow 1.4 > /dev/null
for tod in morning evening night; do
  J=(); N=""
  for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
    for f in 0 1 2 3; do J+=("tunneler::$T:tunneler@$t-f$f:v=a&f=$f&tod=$tod"); N="$N tunneler@$t-f$f"; done
    for d in s n e w; do J+=("portal::$T:portal-$d@$t:v=a&dir=$d&tod=$tod"); N="$N portal-$d@$t"; done
  done
  for d in s n e w; do J+=("portal:::portal-$d-sealed:v=a&dir=$d&state=sealed&tod=$tod"); N="$N portal-$d-sealed"; done
  for g in 1 2; do J+=("spoil:::spoil-$g:v=a&g=$g&tod=$tod"); N="$N spoil-$g"; done
  nice -n 12 node run.js $OUT/$tod "${J[@]}"
  nice -n 12 python3 compose_any.py $OUT/$tod $N --b1 3.5 --b2 10 --glow 1.4 > /dev/null
done
echo done
