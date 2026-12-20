#!/bin/bash
# ART_GUIDE Batch 65: renders the owner's picks for the last crude code drawings and finishes them into a stage folder
# for tools/install_crude.py (run from renderer/):
#   tools/render_crude.sh <work folder>      ->  <work>/stage/<key>.png, <work>/stage/tod/<time>/<key>.png
#   python3 tools/install_crude.py <work>/stage ../art
# Scenes: b/maw.js (the Horde's Maw, v=b "Geode cage", on the level-3 Burrow: c=burrow&s=3), b/crude.js (tunnels,
# runway, missiles, crates, cargo, feeds, armour: v=a), b/bridgej.js (bridge bends and junctions, v=c "Curved deck"),
# b/dead.js (the Murmur dead, d=a "Fallen"). The other options are still in the scenes (?v=a|b|c).
set -e
OUT=${1:?work folder}; ST=$OUT/stage; mkdir -p $OUT/r $ST/tod/morning $ST/tod/evening $ST/tod/night
T0='#38d4ff'; T1='#ff5a6e'
J=()
for tod in day morning evening night; do J+=("maw:::maw-$tod:c=burrow&s=3&v=b&tod=$tod"); done
for c in swarmer brute; do for tod in day morning evening night; do J+=("dead:::dead-$c-$tod:c=$c&d=a&charge=0&tod=$tod"); done; done
for p in ew es esw x e; do J+=("crude:::tunnel-road-$p:item=tun&kind=road&p=strip-$p&v=a"); done
for d in n e s w; do J+=("crude:::tunnel-road-portal-$d:item=tun&kind=road&p=portal-$d&v=a" "crude:::tunnel-rail-portal-$d:item=tun&kind=rail&p=portal-$d&v=a"); done
J+=("crude:::tunnel-rail-vent:item=tun&kind=rail&p=vent&v=a&W=4")
for p in end aim mid; do J+=("crude:::runway-$p:item=rwy&p=$p&v=a"); done
for t in 0 1; do C=$([ $t = 0 ] && echo $T0 || echo $T1)
  J+=("crude::$C:missile@$t:item=missile&v=a" "crude::$C:bomb@$t:item=bomb&p=bomb&v=a" "crude::$C:shell@$t:item=bomb&p=shell&v=a")
  for p in loco wagon gun-pulse gun-base; do J+=("crude::$C:armor-$p@$t:item=armor&p=$p&v=a"); done
done
J+=("crude:::missile-flame:item=missile&p=flame&v=a" "crude:::bomb-napalm:item=bomb&p=napalm&v=a" "crude:::armor-gun-flak:item=armor&p=gun-flak&v=a" "crude:::loot-crate:item=crate&v=a")
for g in fiber stone ore crystal alloy chip crude fuel cement asphalt ammo warhead uranium fissile; do J+=("crude:::load-$g:item=cargo&g=$g&v=a"); done
for f in 0 1 2 3; do J+=("crude:::feed-belt-f$f:item=feed&p=belt&v=a&f=$f"); done
J+=("crude:::feed-pipe:item=feed&p=pipe&v=a")
for s in water:bridge sky:skybridge rail:railbridge; do for a in ne es sw nw nes esw nsw new nesw; do J+=("bridgej:::${s#*:}-j-$a:style=${s%%:*}&piece=j-$a&v=c"); done; done
for ((i=0; i<${#J[@]}; i+=30)); do node run.js $OUT/r "${J[@]:i:30}"; done
F="python3 post/crude_fin.py $OUT/r"
$F $ST maw-day=maw-mound --glowlayer
for tod in morning evening night; do $F $ST/tod/$tod maw-$tod=maw-mound --glowlayer; rm -f $ST/tod/$tod/maw-mound-glow.png; done
for c in swarmer brute; do $F $ST dead-$c-day=murmur-dead-$c; for tod in morning evening night; do $F $ST/tod/$tod dead-$c-$tod=murmur-dead-$c; done; done
$F $ST $(cd $OUT/r && ls tunnel-*.beauty.png | sed 's/.beauty.png//') --glowlayer --glow 3 --b1 40 --b2 110
$F $ST runway-end runway-aim runway-mid loot-crate $(cd $OUT/r && ls load-*.beauty.png | sed 's/.beauty.png//')
$F $ST loot-crate --teammask
$F $ST $(cd $OUT/r && ls missile*.beauty.png armor-*.beauty.png feed-*.beauty.png *bridge-j-*.beauty.png | sed 's/.beauty.png//') --glowlayer
$F $ST bomb@0 bomb@1 shell@0 shell@1 bomb-napalm
