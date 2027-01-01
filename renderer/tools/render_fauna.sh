#!/bin/bash
# Renders the wildlife sprites (b/fauna.js, ART_GUIDE Batch 60, style A "Rendered 3D"): every frame of every kind and pose
# at 512 px, straight down (fliers, the hinge-back, the ash beetle) or side on from a little above (perched songbirds and
# snowbirds), facing right, transparent. Beauty and glow passes land in <out>/A-<kind>-<pose>-<f>.{beauty,glow}.png.
# Then: python3 tools/install_fauna.py <out> (strips, shadows, glow, the whale's blow, webp into art/fauna). About a minute.
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/fauna}
J=()
add() { local c=$1 pose=$2 n=$3; for ((f = 0; f < n; f++)); do J+=("fauna:::A-$c-$pose-$f:c=$c&pose=$pose&f=$f"); done; }
add songbird fly 6; add songbird perch 3
add snowbird fly 6; add snowbird perch 3
add junglebird fly 6; add junglebird perch 3
add hawk fly 8; add vulture fly 8
add owl fly 6; add snowyowl fly 6
add goose fly 6
add hinge walk 8; add beetle walk 8
nice -n 12 node run.js "$OUT" "${J[@]}"
