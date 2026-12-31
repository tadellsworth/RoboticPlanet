#!/bin/bash
# The factories at work (ART_GUIDE Batch 84): each one's moving parts, a frame at a time (part=work), and the picture without them for both teams
# (part=base) where they leave the place they stand in when idle. Run from renderer/, then tools/install_works.py.
#   bash tools/render_works.sh <out> <day|morning|evening|night> [scene ...]
set -e
cd "$(dirname "$0")/.."
OUT=$1/$2; TOD=$2; shift 2; X=""; [ $TOD != day ] && X="&tod=$TOD"
#    scene:accent:game name:frames:base
ALL="foundry:#8fdcff:foundry:16:1 fab:#b4ff3c:fab:8:0 ammoplant::armory:16:1 missilefactory::munitions:24:1 cement:#ff5a1a:kiln:8:0 mine:#ff7a1a:mine:24:1 quarry:#ffb02e:quarry:16:1 tap:#8f7bff:tap:16:0 harvester:#3ff0d0:harvester:8:0"
J=(); N=""
for spec in $ALL; do
  IFS=: read -r s a g n b <<< "$spec"
  [ $# -gt 0 ] && [[ " $* " != *" $s "* ]] && continue
  for ((f=0; f<n; f++)); do J+=("$s:$a:#cfe6ee:$g-work-$f:part=work&f=$f&n=$n$X"); N="$N $g-work-$f"; done
  P=""; [ $b = 1 ] && P=1; [ $s = cement ] && P=2
  [ -n "$P" ] && for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e'); o=$([ $P = 1 ] && echo "$g-base@$t" || echo "$g@$t"); q=$([ $P = 1 ] && echo "part=base$X" || echo "${X#&}"); J+=("$s:$a:$T:$o:$q"); N="$N $o"; done
done
nice -n 12 node run.js $OUT "${J[@]}" | grep -i err || true
nice -n 12 python3 compose.py $OUT $N > /dev/null
rm -f $OUT/*.beauty.png $OUT/*.glow.png
echo "$OUT: $(ls $OUT/*.png | wc -l) pictures"
