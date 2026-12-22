#!/bin/bash
# Renders every biome's Uranium deposit (b/deposits.js, ART_GUIDE Batch 70) at 512 px with 4, 3, 2 and 1 Uranium left and
# finishes them with post/uranium_post.py: <out>/uranium-<left>-<biome>.png (256 px, one tile) and its -glow.png.
# Then: python3 tools/install_deposits.py <out>. (Argos has no set of its own: it draws the Desert's.)
#   tools/render_uranium.sh [<out>] [biome ...]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/uranium}; shift || true
BIOMES=${@:-desert jungle polar autumn savanna swamp volcanic alien springs tropical hollow}
J=(); N=()
for b in $BIOMES; do for n in 4 3 2 1; do J+=("deposits:::uranium-${n}-${b}:c=uranium&n=${n}&bio=${b}"); N+=("uranium-${n}-${b}"); done; done
nice -n 12 node run.js "$OUT" "${J[@]}" | { grep -v margins || true; }
python3 post/uranium_post.py "$OUT" "${N[@]}"
