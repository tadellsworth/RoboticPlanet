#!/bin/bash
# Renders the realistic Stone, Ore and Crystal of the land (b/land_deposits.js), three of each a biome, at 1024 px and finishes
# them with post/land_deposits.py: <out>/<key>-<biome>-<v>.webp (256 px, one tile) and, for Ore and Crystal, its light at night,
# <key>-<biome>-<v>-glow.webp, and the glints of a rich one, <key>-<biome>-<v>-rich.webp. About 25 s each; the raw pictures (2 MB
# each) are deleted once a kind is finished. Then: python3 tools/install_land_deposits.py <out>.
#   tools/render_land_deposits.sh [<out>] [biome ...]          (KINDS="ore crystal": only those)
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/land_deposits}; shift || true
for b in ${@:-desert jungle polar autumn savanna tropical springs swamp volcanic lunar alien hollow}; do for c in ${KINDS:-boulder ore crystal}; do
  J=(); N=()
  for v in 1 2 3; do J+=("land_deposits:::$c-$b-$v:c=$c&bio=$b&v=$v"); N+=("$c-$b-$v"); done
  nice -n 15 node run.js "$OUT" "${J[@]}" | grep -v margins || true
  python3 post/land_deposits.py "$OUT" "${N[@]}"
  for n in "${N[@]}"; do rm -f "$OUT/$n".*.png "$OUT/$n.geom.json"; done
done; done
