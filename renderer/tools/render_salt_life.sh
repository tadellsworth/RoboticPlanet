#!/bin/bash
# The Salt Mirror's flamingo and shrimp in the game (js/salt-life-ui.js): tools/render_salt_life.sh [../art/salt]
# b/salt_bird.js look a: what it does standing in the water (58 pictures), running up and coming down (28), both again as the water
# shows them (-m), flying (eight pictures of a wing beat, nine ways) and its shadow; b/salt_shrimp.js look c, swimming (16).
# Then tools/install_salt_life.py puts them in the folder. About twenty minutes.
set -e
cd "$(dirname "$0")/.."
D="${LIFE_OUT:-out/salt-life}"; mkdir -p "$D"
each() { for k in $(seq "$2" "$3"); do n=$(printf %s%02d "$1" "$k"); echo "salt_bird:::$n:v=a&ss=1&px=$4&do=$1&f=$k"; echo "salt_bird:::$n-m:v=a&ss=1&mir=1&px=$(($4 / 2))&do=$1&f=$k"; done; }
{ each look 0 6 448; each down 1 8 448; each feed 0 7 448; each walk 0 11 448; each wade 0 11 448; each rest 1 7 448; each turn 0 3 448; each take 0 15 512; each land 0 11 512
  for d in -4 -3 -2 -1 0 1 2 3 4; do for k in 0 1 2 3 4 5 6 7; do echo "salt_bird:::fly$((d + 4))$k:v=a&ss=1&px=448&do=fly&f=$k&dir=$d"; done; done
  for k in 0 1 2 3 4 5 6 7; do echo "salt_bird:::shade$k:v=a&ss=1&px=192&do=shade&f=$k"; done
  for k in $(seq 0 15); do echo "salt_shrimp:::swim$(printf %02d "$k"):v=c&px=384&f=$k"; done; } | xargs -P 3 -n 8 node run.js "$D"
python3 -B tools/install_salt_life.py "$D" "${1:-../art/salt}"
