#!/bin/bash
# Renders the Machine Shop (b/machshop.js, ART_GUIDE Batch 74; the owner's look B, the robot arm) at every time of day: whole
# and without its arm in both teams' lights, and the arm alone in its 11 poses away from the table (one set for every team),
# then composes them. Run from renderer/; then tools/install_machshop.py. About a minute an image, 60 of them; it goes on
# from where it stopped, and does again an image that came out blank (SwiftShader does that now and then).
#   bash tools/render_machshop.sh [out/machshop] [day morning evening night]
cd "$(dirname "$0")/.."
OUT=${1:-out/machshop}; shift; TODS=${*:-day morning evening night}
blank() { python3 -c "import sys, numpy as np; from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(int); sys.exit(not (a[..., 3].mean() < 2 or a[..., :3].max() < 20))" "$1" 2>/dev/null; }
for tod in $TODS; do
  X=""; [ $tod != day ] && X="&tod=$tod"; D=$OUT/$tod; mkdir -p $D
  for try in 1 2 3; do
    J=()
    for t in 0 1; do T='#38d4ff'; [ $t = 1 ] && T='#ff5a6e'
      [ -s $D/machine-shop@$t.beauty.png ] || J+=("machshop::$T:machine-shop@$t:x=1$X")
      [ -s $D/machine-shop-base@$t.beauty.png ] || J+=("machshop::$T:machine-shop-base@$t:part=base$X")
    done
    for f in 1 2 3 4 5 6 7 8 9 10 11; do [ -s $D/machine-shop-work-$f.beauty.png ] || J+=("machshop::#cfe6ee:machine-shop-work-$f:part=work&f=$f$X"); done
    [ ${#J[@]} = 0 ] && break
    nice -n 12 node run.js $D "${J[@]}"
    for p in $D/*.beauty.png; do if blank $p; then echo "again: $p"; rm $p; fi; done
  done
  N=(); for p in $D/*.beauty.png; do n=$(basename $p .beauty.png); [ $D/$n.png -nt $p ] || N+=($n); done
  [ ${#N[@]} = 0 ] || nice -n 12 python3 compose.py $D "${N[@]}" > /dev/null
  rm -f $D/sheet-*.png
done
echo done
