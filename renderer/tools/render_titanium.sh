#!/bin/bash
# Renders every biome's Titanium deposit (b/deposits.js, ART_GUIDE Batch 76) at 512 px with four, three, two and one quarter
# left and finishes them with post/titanium_post.py: <out>/titanium-<4..1>-<biome>.png (256 px, one tile) and its -glow.png.
# Then: python3 tools/install_deposits.py <out>. (lunar: the silver-veined chunk of Argos and the space maps.) What is
# already in <out> isn't rendered again, so a run that was cut short goes on where it stopped.
#   tools/render_titanium.sh [<out>] [biome ...]
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/titanium}; shift || true
BIOMES=${@:-desert jungle polar autumn savanna swamp volcanic alien springs tropical hollow lunar}
J=(); N=()
for b in $BIOMES; do for n in 4 3 2 1; do k=titanium-$n-$b; N+=("$k"); [ -f "$OUT/$k.geom.json" ] || J+=("deposits:::$k:c=titanium&n=$n&bio=$b"); done; done
[ ${#J[@]} = 0 ] || nice -n 12 node run.js "$OUT" "${J[@]}" | { grep -v margins || true; }
python3 post/titanium_post.py "$OUT" "${N[@]}"
