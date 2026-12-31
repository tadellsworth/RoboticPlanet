#!/bin/bash
# The parts of a building site (b/site.js; ART_GUIDE Batch 83) at one time of day: the pad with its materials for both teams, the crane at ten
# turns with a beam (1) and without (0), the scaffold one to three levels high. Run from renderer/, then tools/install_site.py.
#   bash tools/render_site.sh <out> <day|morning|evening|night>
set -e
cd "$(dirname "$0")/.."
OUT=$1/$2; X="&tod=$2"; W='#cfe6ee'; J=(); N=""
for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e'); J+=("site:$T:$T:site-base@$t:part=base$X"); done
for l in 0 1; do for k in 0 1 2 3 4 5 6 7 8 9; do J+=("site:$W:$W:crane-$l-f$k:part=crane&swing=$((k*6))&load=$l$X"); N="$N crane-$l-f$k"; done; done
for v in 1 2 3; do J+=("site:$W:$W:scaf-$v:part=scaf&lv=$v$X"); N="$N scaf-$v"; done
nice -n 12 node run.js $OUT "${J[@]}" | grep -i err || true
nice -n 12 python3 compose.py $OUT site-base@0 site-base@1 > /dev/null
nice -n 12 python3 compose_any.py $OUT $N --b1 3.5 --b2 10 --glow 0.7 > /dev/null
