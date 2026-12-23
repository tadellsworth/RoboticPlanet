#!/bin/bash
# The ocean floor map's concept pictures (IDEAS.md, War on the ocean floor; nothing here is installed in the game).
#   tools/render_ocean.sh dome [a|b|c]    out/pdome/pdome-<v>-whole|cracked|flooded|hero.png   (the owner's pick: a)
#   tools/render_ocean.sh robots [a|b|c]  out/deep/deep-<v>-map|hero.png                       (b)
#   tools/render_ocean.sh sub [a|b|c]     out/sub/sub-<v>-map|hero.png, sub-<v>-0|1|drift.png  (b)
#   tools/render_ocean.sh kelp [a|b|c]    out/kelp/kelp-<v>-hero|map|stages.png                (c)
#   tools/render_ocean.sh fish|shark|squid [a|b|c]  out/sea_<k>/sea_<k>-<v>-hero|map|0.png, the big fish -big.png  (fish: mostly a, some b; shark: b; squid: a)
# The scenes are b/pdome.js, rob_deep.js, attacksub.js, kelp.js, sea_fish.js, sea_shark.js and sea_squid.js; post/ocean/ lays the sea
# over them. The animals' map pictures show robots b and sub b, which are rendered first when missing. OCEAN_OUT moves out/.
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
kelp) v=${2:-c}; mkdir -p "$O/kelp/w"; for p in hero map stages; do python3 $P/kelp_$p.py $v render comp; done ;;
fish) v=${2:-a}; w="$O/sea_fish/w"; mkdir -p "$w"; [ -f "$O/deep/w/warbot-b-0.png" ] || tools/render_ocean.sh robots b; A=(); cx=0; [ $v = a ] && b='' || b='&w=13'; [ $v = c ] && cx=-.5
  for f in 0 1 2 3 4 5 6 7; do A+=("sea_fish:::m$v$f:tod=day&v=$v&f=$f&px=512"); done
  node run.js "$w" "${A[@]}" "sea_fish:::S$v:tod=day&v=$v" "sea_fish:::B$v:tod=day&v=$v&who=big&f=1&cx=$cx$b"
  case $v in a) e0=1; e1=.85 ;; b) e0=.8; e1=.8 ;; c) e0=.7; e1=.7 ;; esac
  python3 -B $P/fish_top.py S$v "$O/sea_fish/sea_fish-$v-0.png" $e0 .8; python3 -B $P/fish_top.py B$v "$O/sea_fish/sea_fish-$v-big.png" $e1 .8; python3 -B $P/fish_map.py $v
  node run.js "$w" "sea_fish:::h-$v:tod=day&view=hero&v=$v"; python3 -B $P/fish_hero.py h-$v "$O/sea_fish/sea_fish-$v-hero.png" ;;
shark) v=${2:-b}; w="$O/sea_shark/w"; mkdir -p "$w"; [ -f "$O/deep/w/warbot-b-0.png" ] || tools/render_ocean.sh robots b; [ -f "$O/sub/sub-b-0.png" ] || tools/render_ocean.sh sub b
  node run.js "$w" "sea_shark:::s${v}0:v=$v&f=0" "sea_shark:::s${v}3:v=$v&f=3" "sea_shark:::s${v}5:v=$v&f=5"
  python3 -B $P/shark_top.py s${v}0; cp "$w/s${v}0.png" "$O/sea_shark/sea_shark-$v-0.png"; python3 -B $P/shark_map.py $v
  node run.js "$w" "sea_shark:::h$v:v=$v&view=hero&n=12"; [ $v = b ] && l=live=1.7 || l=live=1.1; python3 -B $P/shark_hero.py h$v "$O/sea_shark/sea_shark-$v-hero.png" $l ;;
squid) v=${2:-a}; w="$O/sea_squid/w"; mkdir -p "$w"; [ -f "$O/deep/w/warbot-b-0.png" ] || tools/render_ocean.sh robots b; [ -f "$O/sub/sub-b-0.png" ] || tools/render_ocean.sh sub b
  strips() { for ((i=0;i<$2;i++)); do node run.js "$w" "sea_squid:::${1}_$i:v=$v&view=$3&tile=$i/$2"; done; python3 -B $P/squid_join.py $1 $2; }   # a large picture, one strip after another
  node run.js "$w" "sea_squid:::T$v:v=$v&view=top"; python3 -B $P/squid_top.py T$v "$O/sea_squid/sea_squid-$v-0.png"
  strips M$v 3 map; python3 -B $P/squid_map.py M$v $v "$O/sea_squid/sea_squid-$v-map.png"
  strips H$v 5 hero; python3 -B $P/squid_hero.py H$v "$O/sea_squid/sea_squid-$v-hero.png" v=$v ;;
*) sed -n 2,7p tools/render_ocean.sh ;;
esac
