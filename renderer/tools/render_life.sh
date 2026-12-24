#!/bin/bash
# The Grey Sound's animals in the game (js/ocean-life-ui.js): tools/render_life.sh [../art/sea]
# Sixteen pictures of a stroke each, straight down, head to the right: silver00..15 the silver shoals' fish and big00..15 their
# big slow one (b/sea_fish.js, look A), lantern00..15 the lantern fish (look B), shark00..15 the lantern shark (b/sea_shark.js,
# look B). Then tools/install_life.py puts them in the folder. About forty minutes, one at a time (the shark over a minute a picture).
set -e
cd "$(dirname "$0")/.."
D="${LIFE_OUT:-out/life}"; mkdir -p "$D"
python3 - <<'P' | xargs -P 1 -n 4 node run.js "$D"
for k in range(16): print(f'sea_shark:::shark{k:02d}:v=b&f={k / 2}')
for n, q in (('silver', 'v=a&px=512'), ('lantern', 'v=b&px=512'), ('big', 'v=a&who=big')):
    for k in range(16): print(f'sea_fish:::{n}{k:02d}:tod=day&{q}&f={k / 2}')
P
python3 -B tools/install_life.py "$D" "${1:-../art/sea}"
