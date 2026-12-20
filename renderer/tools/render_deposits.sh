#!/bin/bash
# Renders every biome's Boulder, Ore vein and Crystal cluster (b/deposits.js, ART_GUIDE Batch 64) at 512 px and finishes
# them with post/resource_post.py: <out>/<key>-<biome>.png (256 px, one tile) and, where it glows, <key>-<biome>-glow.png
# (the glow map at 0.4, as the game adds it at night). Then: python3 tools/install_deposits.py <out>.
#   tools/render_deposits.sh [<out>] [biome ...]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/deposits}; shift || true
BIOMES=${@:-desert jungle polar autumn savanna swamp volcanic lunar alien springs tropical hollow}
J=(); N=()
for b in $BIOMES; do for c in boulder ore crystal; do J+=("deposits:::${c}-${b}:c=${c}&bio=${b}"); N+=("${c}-${b}"); done; done
nice -n 12 node run.js "$OUT" "${J[@]}" | grep -v margins
python3 post/resource_post.py "$OUT" "${N[@]}" --glowk 0.4
