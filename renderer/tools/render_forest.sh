#!/bin/bash
# The Giant Forest's trees and mushrooms in the game (js/forest-ui.js): tools/render_forest.sh [../art/forest]
# Look b of b/bigtree.js and b/bigtrunk.js (the owner's pick, the Great Redwood) and b/glowcap.js, then
# tools/install_forest.py puts them in the folder. About four minutes.
set -e
cd "$(dirname "$0")/.."
D="${FOREST_OUT:-out/forest}"; mkdir -p "$D"
{
  for n in 1 2 3 4 5; do echo "bigtree:::crown-b$n:v=b&c=crown&n=$n&ppt=192"; done
  for k in 0 1 2 3 4 5 6 7; do echo "bigtree:::lay$k:v=b&c=crown&n=1&layer=$k&of=8&ppt=128"; done
  for n in 1 2; do echo "bigtree:::bare-b$n:v=b&c=bare&n=$n&ppt=192"; done
  echo "bigtree:::leaves-b:v=b&c=leaves&ppt=176"
  for c in base stump log; do echo "bigtrunk:::$c-b:v=b&c=$c&ppt=176"; done
  for n in 1 2 3; do echo "glowcap:::cap$n:n=$n&li=0.06&ppt=240"; done
  for n in 1 2; do echo "glowcap:::fern$n:g=1&n=$n&ppt=240"; done
} | xargs -P 2 -n 6 node run.js "$D"
python3 -B tools/install_forest.py "$D" "${1:-../art/forest}"
