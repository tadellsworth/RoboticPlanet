#!/bin/bash
# The Geode's pictures in the game (js/geode-ui.js): tools/render_geode.sh [../art/geode]
# Look a of b/crystal.js (the owner's pick, Amethyst) and terrain/terrain_geode.py, then tools/install_geode.py puts them in
# the folder. About twenty minutes. What is there already is not rendered again (delete it to do so).
set -e
cd "$(dirname "$0")/.."
D="${GEODE_OUT:-out/geode}"; mkdir -p "$D"
job() { [ -f "$D/$1.light.png" ] || echo "crystal:::$1:v=a&$2"; }
{
  for n in 1 2 3 4 5 6; do job ridge-$n "c=ridge&n=$n&ppt=128"; done
  for n in 1 2 3 4; do job bits-$n "c=bits&n=$n&ppt=128"; done
  for n in 0 1 2 3 4 5 6 7; do job facet-$n "c=facet&n=$n&ppt=128"; job turn-$n "c=turn&n=$n&ppt=128"; done
  for n in 1 2 3; do job burst-$n "c=burst&n=$n&ppt=128"; job left-$n "c=burst&n=$n&grow=0&ppt=128"; done
  for n in 0 1 2 3 4 5 6 7 8; do job heart-$n "c=heart&n=$n&ppt=112"; done
  for n in 1 2 3 4 5 6; do job shard-$n "c=shard&n=$n&ppt=128"; job shard-hot-$n "c=shard&n=$n&hot=1&ppt=128"; done
  # Turned, 5 degrees at a time (the Heart: 7.5; and rising to stand); and growing back.
  for k in $(seq 0 71); do job swing-$k "c=turn&n=$(python3 -c "print(round($k/9,4))")&ppt=64"; done
  for k in $(seq 0 47); do job hswing-$k "c=heart&n=$(python3 -c "print(round($k/6,4))")&ppt=48"; done
  for n in 0 1 2 3 4 5 6 7; do for u in 25 50 75; do job hrise-$n-$u "c=heart&n=$n&up=0.$u&ppt=48"; done; done
  job grow-0-0 "c=turn&n=0&grow=0&ppt=128"
  for n in 0 1 2 3 4 5 6 7; do for g in 25 50 75; do job grow-$n-$g "c=turn&n=$n&grow=0.$g&ppt=64"; done; done
} | xargs -r -P "${GEODE_JOBS:-2}" -n 8 node run.js "$D" | grep -v margins || true
[ -f "$D/floor.png" ] || GEODE_OUT="$D" python3 -B terrain/terrain_geode.py
python3 -B tools/install_geode.py "$D" "${1:-../art/geode}"
