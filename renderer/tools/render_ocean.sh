#!/bin/bash
# The ocean floor map's concept pictures (IDEAS.md, War on the ocean floor; nothing here is installed in the game).
#   tools/render_ocean.sh dome [a|b|c]    out/pdome/pdome-<v>-whole|cracked|flooded|hero.png   (the owner's pick: a)
#   tools/render_ocean.sh robots [a|b|c]  out/deep/deep-<v>-map|hero.png                       (b)
#   tools/render_ocean.sh sub [a|b|c]     out/sub/sub-<v>-map|hero.png, sub-<v>-0|1|drift.png  (b)
#   tools/render_ocean.sh kelp [a|b|c]    out/kelp/kelp-<v>-hero|map|stages.png                (to be picked)
# The scenes are b/pdome.js, b/rob_deep.js, b/attacksub.js and b/kelp.js; post/ocean/ lays the sea over them. OCEAN_OUT moves out/.
set -e
cd "$(dirname "$0")/.."
B='#38d4ff'; R='#ff5a6e'; O="${OCEAN_OUT:-out}"; P=post/ocean
case "$1" in
dome) v=${2:-a}; mkdir -p "$O/pdome/w"
  for s in whole cracked flooded; do node run.js "$O/pdome/w" "pdome:$B:$B:$v-$s:v=$v&state=$s&ss=2"; python3 $P/dome_map.py $v $s; done
  node run.js "$O/pdome/w" "pdome:#ff8a1e:$B:$v-hero:v=$v&view=hero&ss=2"; python3 $P/dome_hero.py $v ;;
robots) v=${2:-b}; mkdir -p "$O/deep/w"
  node run.js "$O/deep/w" "rob_deep::$B:warbot-$v-0:v=$v&r=warbot&tod=night" "rob_deep::$R:warbot-$v-1:v=$v&r=warbot&tod=night" "rob_deep::$B:hauler-$v-0:v=$v&r=hauler&tod=night"
  python3 compose_any.py "$O/deep/w" warbot-$v-0 warbot-$v-1 hauler-$v-0 --b1 3.5 --b2 10 --glow 1.4; python3 $P/deep_map.py $v
  node run.js "$O/deep/w" "rob_deep::$B:hero-$v:v=$v&view=hero&tod=night&hs=1"
  python3 compose_any.py "$O/deep/w" hero-$v --b1 7 --b2 26 --glow 1.1; python3 $P/deep_finish.py $v ;;
sub) v=${2:-b}; mkdir -p "$O/sub/w"
  node run.js "$O/sub/w" "attacksub:$B::${v}0:v=$v" "attacksub:$R::${v}1:v=$v" "attacksub:$B::${v}d:v=$v&drift=1" "attacksub:$B::tp0:part=torpedo" "attacksub:$R::tp1:part=torpedo"
  python3 $P/sub_top.py "$O/sub/w/${v}0" "$O/sub/sub-$v-0.png"; python3 $P/sub_top.py "$O/sub/w/${v}1" "$O/sub/sub-$v-1.png"; python3 $P/sub_top.py "$O/sub/w/${v}d" "$O/sub/sub-$v-drift.png"
  python3 $P/sub_map.py $v
  node run.js "$O/sub/w" "attacksub:$B::h$v:v=$v&view=hero&n=16"; python3 $P/sub_post.py "$O/sub/w/h$v" "$O/sub/sub-$v-hero.png" ;;
kelp) v=${2:-a}; mkdir -p "$O/kelp/w"; for p in hero map stages; do python3 $P/kelp_$p.py $v render comp; done ;;
*) sed -n 2,7p tools/render_ocean.sh ;;
esac
