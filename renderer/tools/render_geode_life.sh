#!/bin/bash
# The Geode's moth and crab in the game (js/geode-life-ui.js): tools/render_geode_life.sh [../art/geode]
# Sixteen pictures each: moth00..15 (b/geode_moth.js look A, a wing beat), and of b/geode_crab.js look A walk00..15 (a step
# to the side) and eat00..15. Then tools/install_geode_life.py puts them in the folder. About five minutes.
set -e
cd "$(dirname "$0")/.."
D="${LIFE_OUT:-out/geode-life}"; mkdir -p "$D"
for k in $(seq 0 15); do n=$(printf %02d "$k"); echo "geode_moth:::moth$n:v=a&px=512&f=$k"; echo "geode_crab:::walk$n:v=a&px=512&f=$k"; echo "geode_crab:::eat$n:v=a&do=eat&px=512&f=$k"; done | xargs -P 3 -n 8 node run.js "$D"
python3 -B tools/install_geode_life.py "$D" "${1:-../art/geode}"
