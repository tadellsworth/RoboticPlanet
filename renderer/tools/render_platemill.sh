#!/bin/bash
# Renders the Plate Mill (b/platemill.js, ART_GUIDE Batch 75), day, morning, evening and night: the whole building and the
# building without its press's moving parts for each team, and the die table and the ram alone (one set for every team). Run
# from renderer/ after npm install, then tools/install_platemill.py (needs numpy and Pillow). It goes on from where it
# stopped, and does again an image that came out blank (SwiftShader does that now and then).
#   bash tools/render_platemill.sh [out/platemill] [day morning evening night]
cd "$(dirname "$0")/.."
OUT=${1:-out/platemill}; shift; TODS=${*:-day morning evening night}
blank() { python3 -c "import sys, numpy as np; from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(int); sys.exit(not (a[..., 3].mean() < 2 or a[..., :3].max() < 20))" "$1" 2>/dev/null; }
for tod in $TODS; do
  X=""; [ $tod != day ] && X="&tod=$tod"; D=$OUT/$tod; mkdir -p $D
  for try in 1 2 3; do
    J=()
    for t in 0 1; do T='#38d4ff'; [ $t = 1 ] && T='#ff5a6e'
      [ -s $D/plate-mill@$t.beauty.png ] || J+=("platemill::$T:plate-mill@$t:x=1$X")
      [ -s $D/plate-mill-bed@$t.beauty.png ] || J+=("platemill::$T:plate-mill-bed@$t:part=bed$X")
    done
    for p in die ram; do [ -s $D/plate-mill-$p.beauty.png ] || J+=("platemill::#cfe6ee:plate-mill-$p:part=$p$X"); done
    [ ${#J[@]} = 0 ] && break
    ${RUN:-nice -n 12} node run.js $D "${J[@]}"
    for p in $D/*.beauty.png; do if blank $p; then echo "again: $p"; rm $p; fi; done
  done
  N=(); for p in $D/*.beauty.png; do n=$(basename $p .beauty.png); [ $D/$n.png -nt $p ] || N+=($n); done
  [ ${#N[@]} = 0 ] || nice -n 12 python3 compose.py $D "${N[@]}" > /dev/null
  rm -f $D/sheet-*.png
done
echo done
