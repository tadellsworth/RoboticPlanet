#!/bin/bash
# Renders the Barracks (ART_GUIDE Batch 47), the owner's pick from the design canvas: concept C, the Rack Yard
# (b/barracks.js v=c), both teams at every time of day, plus the 3/4 hero view for the guide. One browser per job:
# SwiftShader in a long-lived browser now and then crashes or hands back a blank frame, so a blank one (or one whose glow pass came
# back as a second beauty pass) is retried.
# Composed by compose.py (the hero by compose_any.py). Run from renderer/; then tools/install_barracks.py. ~5 min.
cd "$(dirname "$0")/.."
OUT=${1:-out/barracks}
job() { # dir job name
  for t in 1 2 3 4; do rm -f "$1/$3.beauty.png"; nice -n 12 node run.js "$1" "$2" | grep -E 'ERROR|margins'
    [ "$(stat -c %s "$1/$3.beauty.png" 2>/dev/null || echo 0)" -gt 200000 ] && python3 -c "import sys, numpy as np; from PIL import Image
sys.exit(np.asarray(Image.open(sys.argv[1]).convert('RGB')).mean() > 8)" "$1/$3.glow.png" && return; echo "retry $3"; done; }
for tod in day morning evening night; do
  X="v=c"; [ $tod != day ] && X="v=c&tod=$tod"
  for t in 0 1; do T='#38d4ff'; [ $t = 1 ] && T='#ff5a6e'; job $OUT/$tod "barracks::$T:barracks@$t:$X" "barracks@$t"; done
  python3 compose.py $OUT/$tod barracks@0 barracks@1 > /dev/null
done
job $OUT/hero 'barracks:::barracks-hero:v=c&hero=1' barracks-hero
python3 compose_any.py $OUT/hero barracks-hero --b1 9 --b2 28 > /dev/null
