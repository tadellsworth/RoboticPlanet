#!/bin/bash
# The sea floor of the Grey Sound (ART_GUIDE.md, The Grey Sound): everything in art/biomes/seafloor.
#   tools/render_seabed.sh [<out>] [ground|plants|deposits|bits ...]   then: python3 tools/install_seabed.py <out>
# ground: the five textures, in Python alone (terrain/terrain_seafloor.py); plants, bits: b/seabed.js; deposits: three of
# each, b/sea_deposits.js, once in plain light and once in the deep's.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/seabed}; shift || true
mkdir -p "$OUT"
for w in ${@:-ground plants deposits bits}; do case $w in
  ground) SEAFLOOR_OUT="$OUT" PYTHONPATH="terrain:$PYTHONPATH" python3 -B terrain/terrain_seafloor.py ;;
  plants) J=(); N=(); for v in 1 2 3 4 5 6; do N+=("plant-$v"); for l in day deep; do J+=("seabed:::plant-$v.$l:c=plant&v=$v&light=$l"); done; done
    nice -n 5 node run.js "$OUT" "${J[@]}" | grep -v margins || true; python3 -B post/ocean/sea_deposits.py "$OUT" "${N[@]}" ;;
  deposits) J=(); N=(); for c in boulder ore crystal; do for v in 1 2 3; do N+=("$c-$v"); for l in day deep; do J+=("sea_deposits:::$c-$v.$l:c=$c&v=$v&light=$l"); done; done; done
    nice -n 5 node run.js "$OUT" "${J[@]}" | grep -v margins || true; python3 -B post/ocean/sea_deposits.py "$OUT" "${N[@]}" ;;
  bits) nice -n 5 node run.js "$OUT" "seabed:::bits:c=bits" | grep -v margins || true; python3 -B post/ocean/seabed_bits.py "$OUT" ;;
esac; done
