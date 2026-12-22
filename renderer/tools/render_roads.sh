#!/bin/bash
# ART_GUIDE Batch 67: renders the owner's pick for the roads (renderer/b/roadset.js, v=a "Kerb & blacktop") and finishes
# it into a stage folder for tools/install_roads.py (run from renderer/):
#   tools/render_roads.sh <work folder> [a|b|c] [name filter regex]  ->  <work>/stage/<name>.png, -strip, -verge, -glow
#   python3 tools/install_roads.py <work>/stage ../art
# Each turn its own render so the light stays top-left. Road and Asphalt: straight 0-1, curve, tee, end, diag 0-3
# (diag-a, diag-b: a diagonal's first and last tile, narrowed where it meets the straight),
# cross 0, dot 0 (Asphalt also -1w one-way versions with no centre line). Express (xl-): pair 0-3 (q = the median's
# side), lone 0-1, pair-ramp / lone-ramp 0-3, lone-cross 0-1, lone-end / pair-end / pair-endm 0-3, bend / bend-out /
# bend-in 0-3, lone-stop / pair-stop / pair-stopm 0-3 (a lane that stops with nothing beyond it), lone-tee / pair-tee
# 0-3 (a lane joining from the side) and junction 0 (four lanes). The gantry: gantry-<ew|ns>-<a|b>.
# The other looks are still in the scene (?v=b|c). About 5 s a piece.
set -e
OUT=${1:?work folder}; V=${2:-a}; F=${3:-.}; mkdir -p $OUT/r $OUT/stage
J=()
R="straight:0 straight:1 curve:0 curve:1 curve:2 curve:3 tee:0 tee:1 tee:2 tee:3 cross:0 end:0 end:1 end:2 end:3 dot:0 diag:0 diag:1 diag:2 diag:3 diag-a:0 diag-a:1 diag-a:2 diag-a:3 diag-b:0 diag-b:1 diag-b:2 diag-b:3"
for tier in road asphalt; do
  L="$R"; [ $tier = asphalt ] && L="$R straight-1w:0 straight-1w:1 end-1w:0 end-1w:1 end-1w:2 end-1w:3 curve-1w:0 curve-1w:1 curve-1w:2 curve-1w:3 tee-1w:0 tee-1w:1 tee-1w:2 tee-1w:3 diag-1w:0 diag-1w:1 diag-1w:2 diag-1w:3 diag-a-1w:0 diag-a-1w:1 diag-a-1w:2 diag-a-1w:3 diag-b-1w:0 diag-b-1w:1 diag-b-1w:2 diag-b-1w:3"
  for pq in $L; do p=${pq%:*}; q=${pq#*:}; J+=("roadset:::$tier-$p-$q:v=$V&tier=$tier&piece=$p&q=$q"); done
done
X="pair:0 pair:1 pair:2 pair:3 lone:0 lone:1 lone-cross:0 lone-cross:1 junction:0"
for p in pair-ramp lone-ramp lone-end pair-end pair-endm bend bend-out bend-in lone-stop pair-stop pair-stopm lone-tee pair-tee; do
  for q in 0 1 2 3; do X="$X $p:$q"; done
done
for pq in $X; do p=${pq%:*}; q=${pq#*:}; J+=("roadset:::xl-$p-$q:v=$V&tier=xl&piece=$p&q=$q"); done
for d in ew ns; do for s in a b; do J+=("roadset:::gantry-$d-$s:v=$V&piece=gantry&dir=$d&s=$s"); done; done
K=()
for j in "${J[@]}"; do n=$(echo "$j" | cut -d: -f4); [[ $n =~ $F ]] && K+=("$j"); done
node run.js $OUT/r "${K[@]}"
python3 post/road_fin.py $OUT/r $OUT/stage $(for j in "${K[@]}"; do echo "$j" | cut -d: -f4; done)
