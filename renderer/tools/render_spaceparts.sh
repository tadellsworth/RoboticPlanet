#!/bin/bash
# ART_GUIDE Batch 68: renders the owner's picks for the space maps' last code-drawn parts (renderer/b/spaceparts.js) and
# finishes them into a stage folder for tools/install_spaceparts.py (run from renderer/):
#   tools/render_spaceparts.sh <work folder>  ->  <work>/stage/<key>.png
#   python3 tools/install_spaceparts.py <work>/stage ../art
# The picks (Dec 21 2026): A "Station panels" (c=deck), A "Twin barbette" (c=gun, each team), A "Ribbed hull" (c=hull,
# k=orb and k=grave), C "Armoured ramp" (c=seg, hinge, post), A "Lever console" (c=obox, unheld and each team, up=0|1),
# A "Plate heap" (c=wreck, s=1..3). The other looks are still in the scene (?v=a|b|c). Since Dec 26 2026 only the gun is
# installed from here: the rest is painted by terrain/space_*.py (ART_GUIDE, "Space: the shared look").
set -e
OUT=${1:?work folder}; mkdir -p $OUT/r $OUT/stage
T0='#38d4ff'; T1='#ff5a6e'; NEU='#d8e2f0'
J=("spaceparts::$NEU:orb-deck:c=deck&v=a")
for t in 0 1; do T=$([ $t = 0 ] && echo $T0 || echo $T1); J+=("spaceparts::$T:flagship-gun@$t:c=gun&v=a"); done
for k in orb grave; do J+=("spaceparts::$NEU:hull-$k:c=hull&v=a&k=$k"); done
for p in seg hinge post; do J+=("spaceparts::$NEU:orb-$p:c=$p&v=c"); done
for up in 0 1; do u=$([ $up = 1 ] && echo -up || true)
  J+=("spaceparts::$NEU:obox$u:c=obox&v=a&up=$up")
  for t in 0 1; do T=$([ $t = 0 ] && echo $T0 || echo $T1); J+=("spaceparts::$T:obox$u@$t:c=obox&v=a&up=$up"); done
done
for s in 1 2 3; do J+=("spaceparts::$NEU:grave-wreck-$s:c=wreck&v=a&s=$s"); done
node run.js $OUT/r "${J[@]}"
python3 post/spaceparts_fin.py $OUT/r $OUT/stage $(for j in "${J[@]}"; do echo "$j" | cut -d: -f4; done)
