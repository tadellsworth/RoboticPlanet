#!/bin/bash
# Under the Ice's seal and jellyfish in the game (js/ocean-ice-life-ui.js): tools/render_ice_life.sh [../art/sea]
# Sixteen pictures of a stroke each: seal00..15 (b/sea_seal.js look A) and jelly00..15 (b/sea_jelly.js look A). Then
# tools/install_ice_life.py puts them in the folder. About ten minutes, nearly all of it the jellyfish.
set -e
cd "$(dirname "$0")/.."
D="${LIFE_OUT:-out/ice-life}"; mkdir -p "$D"
for k in $(seq 0 15); do n=$(printf %02d "$k"); echo "sea_seal:::seal$n:v=a&px=1536&f=$k"; echo "sea_jelly:::jelly$n:v=a&px=864&f=$k"; done | xargs -P 2 -n 8 node run.js "$D"
python3 -B tools/install_ice_life.py "$D" "${1:-../art/sea}"
