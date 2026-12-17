#!/bin/bash
# Renders the building ruins (b/ruin.js): what a building destroyed by force leaves where it stood (js/ruins.js), one
# per family and one each for the Command Base, the Keep and the Bot Foundry, team-neutral, at every time of day, then
# composes them. Run from renderer/; then tools/install_ruins.py. About five minutes. (The soot under a ruin, its smoke
# and its embers are drawn in code.)
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/ruins-game}
G='#7a7f86' # (a grey team colour: the team strips are burned out)
JOBS=(
  "ruin:#ff8a1e:$G:ruin-industry:s=smelter&seed=11"
  "ruin:#b4ff3c:$G:ruin-plant:s=fab&seed=17"
  "ruin::$G:ruin-fort:s=bunker&seed=5"
  "ruin::$G:ruin-tower:s=disruptor&seed=3"
  "ruin:#ffd36b:$G:ruin-depot:s=depot&seed=23"
  "ruin::$G:ruin-mega:s=mega&seed=13&keep=0.42&topple=3"
  "ruin::$G:ruin-lander:s=hq&seed=4&keep=0.55&topple=3"
  "ruin::$G:ruin-keep:s=keep&seed=9&keep=0.6"
  "ruin:#8fdcff:$G:ruin-foundry:s=foundry&seed=21&keep=0.5"
)
NAMES="ruin-industry ruin-plant ruin-fort ruin-tower ruin-depot ruin-mega ruin-lander ruin-keep ruin-foundry"
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  J=(); for j in "${JOBS[@]}"; do J+=("$j$X"); done
  nice -n 12 node run.js $OUT/$tod "${J[@]}"
  nice -n 12 python3 compose_any.py $OUT/$tod $NAMES --b1 3.5 --b2 10 --glow 1.4 > /dev/null
done
echo done
