#!/bin/bash
# Renders the realistic Uranium and Titanium of the land (b/land_metals.js) at 1024 px and finishes them with post/land_metals.py:
# <out>/<uranium|titanium>-<biome>-<which>-<quarters left>[-glow].webp (256 px, one tile): three of the whole deposit, one each with three,
# two and one quarter left. One biome at a time, its raw pictures thrown away once finished (6 MB a biome at most lies about). About 10 s a picture,
# two minutes a biome (Q=1 for the fine models, 30 s each: at 256 px nobody sees the difference). Then: python3 tools/install_land_metals.py <out>.
#   tools/render_land_metals.sh [<out>] [biome ...]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/land_metals}; shift || true
for b in ${@:-desert jungle polar autumn savanna tropical springs swamp volcanic lunar alien hollow}; do
  J=(); N=()
  for c in uranium titanium; do for k in 1-4 2-4 3-4 1-3 1-2 1-1; do n=$c-$b-$k; J+=("land_metals:::$n:c=$c&bio=$b&v=${k%-*}&n=${k#*-}&q=${Q:-0.6}"); N+=("$n"); done; done
  nice -n 15 node run.js "$OUT" "${J[@]}" < /dev/null | grep -v margins || true
  nice -n 15 python3 post/land_metals.py "$OUT" --glow "${N[@]}"
  for n in "${N[@]}"; do rm -f "$OUT/$n".*.png "$OUT/$n".geom.json; done
done
