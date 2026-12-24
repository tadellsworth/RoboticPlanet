#!/bin/bash
# The Grey Sound's Lantern Kelp in the game (js/ocean-kelp-ui.js, js/ocean-hide-ui.js; b/kelp.js look c, the owner's pick):
# tools/render_kelp.sh [../art/sea]    Three clumps at every stage and as they are cut, and three of the hiding kelp.
# About five minutes. Then tools/install_kelp.py puts them in the folder.
set -e
cd "$(dirname "$0")/.."
D="${KELP_OUT:-out/kelp/game}"; mkdir -p "$D"
B=(0 .85 .8 .95); H=(0 .7 .7 .75); G="v=c&view=game&ss=1.5"
for s in 1 2 3; do
  node run.js "$D" "kelp:::k$s-0:$G&s=$s&g=0" "kelp:::k$s-1:$G&s=$s&g=1&bd=${B[$s]}" "kelp:::k$s-2:$G&s=$s&g=2&bd=${B[$s]}" "kelp:::k$s-3:$G&s=$s&bd=${B[$s]}" "kelp:::k$s-3a:$G&s=$s&bd=${B[$s]}&cut=1" "kelp:::k$s-3b:$G&s=$s&bd=${B[$s]}&cut=2"
  node run.js "$D" "kelp:::h$s:$G&s=$s&bd=${H[$s]}&hide=1"
done
[ -z "$1" ] || python3 -B tools/install_kelp.py "$D" "$1"
