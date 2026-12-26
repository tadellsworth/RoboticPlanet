#!/bin/bash
# Renders the realistic Stone, Ore and Crystal of the land (b/land_deposits.js), three of each a biome, at 1024 px and finishes
# them with post/land_deposits.py: <out>/<key>-<biome>-<v>.webp (256 px, one tile) and, for Ore and Crystal, its light at night,
# <key>-<biome>-<v>-glow.webp. About 25 s each. Then: python3 tools/install_land_deposits.py <out>.
#   tools/render_land_deposits.sh [<out>] [biome ...]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/land_deposits}; shift || true
J=(); N=()
for b in ${@:-desert jungle polar}; do for c in boulder ore crystal; do for v in 1 2 3; do J+=("land_deposits:::$c-$b-$v:c=$c&bio=$b&v=$v"); N+=("$c-$b-$v"); done; done; done
nice -n 12 node run.js "$OUT" "${J[@]}" | grep -v margins
python3 post/land_deposits.py "$OUT" "${N[@]}"
