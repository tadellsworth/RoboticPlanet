#!/bin/bash
# Renders the realistic Uranium and Titanium of the land (b/land_metals.js) at 1024 px and finishes them with post/land_metals.py:
# <out>/<uranium|titanium>-<biome>-<which>-<quarters left>[-glow].webp (256 px, one tile): three shapes, each whole and with three, two and one
# quarter left. Its raw pictures are thrown away three by three once finished (3 MB lie about at most). About 10 s a picture, five
# minutes a biome (Q=1 for the fine models, 30 s each: at 256 px nobody sees the difference). Then: python3 tools/install_land_metals.py <out>.
#   [ONLY=titanium] tools/render_land_metals.sh [<out>] [biome ...]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/land_metals}; shift || true
for b in ${@:-desert jungle polar autumn savanna tropical springs swamp volcanic lunar alien hollow}; do
  for c in ${ONLY:-uranium titanium}; do for left in 4 3 2 1; do
    J=(); N=(); q=${Q:-0.5}; [ $left = 4 ] || q=${Q:-0.4}
    for v in 1 2 3; do n=$c-$b-$v-$left; J+=("land_metals:::$n:c=$c&bio=$b&v=$v&n=$left&q=$q"); N+=("$n"); done
    nice -n 15 node run.js "$OUT" "${J[@]}" < /dev/null | grep -v margins || true
    nice -n 15 python3 post/land_metals.py "$OUT" --glow "${N[@]}"
    for n in "${N[@]}"; do rm -f "$OUT/$n".beauty.png "$OUT/$n".glow.png "$OUT/$n".light.png "$OUT/$n".geom.json; done
  done; done
done
