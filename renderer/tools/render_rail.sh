#!/bin/bash
# ART_GUIDE Batch 66: renders the owner's pick for the rail track (renderer/b/railset.js, v=c "Colony guideway") and
# finishes it into a stage folder for tools/install_rail.py (run from renderer/):
#   tools/render_rail.sh <work folder> [a|b|c]   ->  <work>/stage/rail-<piece>-<q>.png, -strip.png, -glow.png
#   python3 tools/install_rail.py <work>/stage ../art
# 21 pieces, each turn its own render so the light stays top-left: straight 0-1, curve 0-3, tee 0-3, cross 0, end 0-3,
# level(-crossing) 0-1, diag 0-3 (a curve in a staircase: railStair). The other looks are still in the scene (?v=a|b).
set -e
OUT=${1:?work folder}; V=${2:-c}; mkdir -p $OUT/r $OUT/stage
J=()
for pq in straight:0 straight:1 curve:0 curve:1 curve:2 curve:3 tee:0 tee:1 tee:2 tee:3 cross:0 end:0 end:1 end:2 end:3 level:0 level:1 diag:0 diag:1 diag:2 diag:3; do
  p=${pq%:*}; q=${pq#*:}; [ $p = level ] && n=level-crossing || n=$p
  J+=("railset:::rail-$n-$q:v=$V&piece=$p&q=$q")
done
node run.js $OUT/r "${J[@]}"
python3 post/rail_fin.py $OUT/r $OUT/stage
