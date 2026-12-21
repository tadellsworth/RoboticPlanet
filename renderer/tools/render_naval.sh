#!/bin/bash
# Render every piece of both items for option $1 (a|b|c) into _work/r/dd (destroyer) and _work/r/bb (battery).
# (written for a staging copy: N is its folder, holding _work/renderer = this renderer and _work/r for the renders)
N=${NAVAL_STAGE:-.}; v=$1; cd $N/_work/renderer
T0='#38d4ff'; T1='#ff5a6e'; D=(); B=()
for tod in day night; do sx=$([ $tod = day ] || echo -$tod); q=$([ $tod = day ] || echo "&tod=$tod")
  D+=("destroyer::$T0:$v-hull@0$sx:v=$v$q" "destroyer::$T1:$v-hull@1$sx:v=$v$q")
  B+=("coastal::$T0:$v-base@0$sx:part=base&v=$v$q" "coastal::$T1:$v-base@1$sx:part=base&v=$v$q")
  for k in $(seq 0 15); do
    D+=("destroyer:::$v-gun-$k$sx:part=gun&v=$v&rot=$k&n=16$q" "destroyer:::$v-aa-$k$sx:part=aa&v=$v&rot=$k&n=16$q")
    B+=("coastal:::$v-head-$k$sx:part=head&v=$v&rot=$k&n=16$q")
  done
done
D+=("destroyer:::$v-flash:part=flash&v=$v")
B+=("coastal::$T0:$v-base-dmg@0:part=base&v=$v&dmg=1" "coastal::$T1:$v-base-dmg@1:part=base&v=$v&dmg=1" "coastal::$T0:$v-base-dmg@0-night:part=base&v=$v&dmg=1&tod=night")
for k in $(seq 0 15); do B+=("coastal:::$v-flash-$k:part=flash&v=$v&rot=$k&n=16"); done
node run.js $N/_work/r/dd "${D[@]}" > $N/_work/render-d-$v.log 2>&1
node run.js $N/_work/r/bb "${B[@]}" > $N/_work/render-b-$v.log 2>&1
echo done $v
