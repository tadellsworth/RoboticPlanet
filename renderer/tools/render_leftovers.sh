#!/bin/bash
# Renders the battle leftovers (ART_GUIDE Batch 62, b/leftovers.js: the owner's picks, scrap v=c, bones v=a, stumps v=c)
# at 512 px into <out>/<name>.{beauty,glow}.png, finishes them at half size with the scrap's -team masks
# (post/leftovers_post.py) into <out>/fin, then python3 tools/install_leftovers.py <out>/fin.
# The healing ground's carpet is not rendered: python3 terrain/heal_carpet.py ../art
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/leftovers}
BIOS="jungle swamp autumn savanna tropical springs desert volcanic polar alien hollow"
S=(); B=(); T=()
for n in 1 2 3; do S+=("leftovers::#ff00ff:scrap-bits-$n:item=scrap&v=c&p=bits&n=$n&size=512" "leftovers::#ff00ff:scrap-hull-$n:item=scrap&v=c&p=hull&n=$n&size=512"); done
for n in 1 2; do S+=("leftovers::#ff00ff:scrap-wreck-$n:item=scrap&v=c&p=wreck&n=$n&size=512" "leftovers::#ff00ff:scrap-rubble-$n:item=scrap&v=c&p=rubble&n=$((n + 2))&size=512" "leftovers::#ff00ff:scrap-cut-$n:item=scrap&v=c&p=cut&n=$n&size=512"); done
for k in 0 1 2; do for n in 1 2; do B+=("leftovers::#ff00ff:bones-$k-$n:item=bones&v=a&k=$k&n=$n&size=512"); done; done
for b in $BIOS; do for p in 1 2 3 log; do for g in 1 2 3; do T+=("leftovers::#ff00ff:stump-$b-$p-$g:item=stump&v=c&p=$p&g=$g&bio=$b&size=512"); done; done; done
names() { for j in "$@"; do j=${j#leftovers::\#ff00ff:}; echo "${j%%:*}"; done; }
nice -n 12 node run.js "$OUT" "${S[@]}"
python3 post/leftovers_post.py "$OUT" "$OUT/fin" $(names "${S[@]}") --team
nice -n 12 node run.js "$OUT" "${B[@]}"
python3 post/leftovers_post.py "$OUT" "$OUT/fin" $(names "${B[@]}")
for ((i = 0; i < ${#T[@]}; i += 40)); do nice -n 12 node run.js "$OUT" "${T[@]:i:40}"; done
python3 post/leftovers_post.py "$OUT" "$OUT/fin" $(names "${T[@]}")
