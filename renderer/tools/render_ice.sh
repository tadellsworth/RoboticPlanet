#!/bin/bash
# Under the Ice's ice in the game (js/ocean-ice-ui.js; b/seaice.js look a, Blue Glacier, the owner's pick):
# tools/render_ice.sh [../art/sea]    Six heaps for the walls, three broken plates, four lots of small pieces.
# About fifteen minutes. Then tools/install_ice.py puts them in the folder.
set -e
cd "$(dirname "$0")/.."
D="${ICE_OUT:-out/ice/game}"; mkdir -p "$D"; J=()
for n in 1 2 3 4 5 6; do J+=("seaice:::heap-$n:v=a&c=heap&n=$n&ppt=160"); done
for n in 1 2 3; do J+=("seaice:::slab-$n:v=a&c=slab&n=$n&ppt=160"); done
for n in 1 2 3 4; do J+=("seaice:::bits-$n:v=a&c=bits&n=$n&ppt=160"); done
node run.js "$D" "${J[@]}"
[ -z "$1" ] || python3 -B tools/install_ice.py "$D" "$1"
