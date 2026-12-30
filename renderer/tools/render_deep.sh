#!/bin/bash
# The Deep's Ring (b/murmur_deep.js) on the three largest nests: renders, finishes and installs them (run from renderer/):
#   tools/render_deep.sh <work folder>
# nest-3 (512) and maw-mound with its -glow (768) at every time of day; the Hollow's deep-mound (768), always night.
set -e
O=${1:?work folder}; mkdir -p $O
one() { node run.js $O "murmur_dark:::$1-$2:v=mask&c=deep&game=$1&tod=$2&det=1.2" > $O/$1-$2.log 2>&1 || { cat $O/$1-$2.log; return 1; }; }
for t in day morning evening night; do one nest $t & one maw $t & wait; done
one hollow night
python3 post/crude_fin.py $O $O/s nest-{day,morning,evening,night} maw-{day,morning,evening,night} hollow-night --glowlayer
python3 - $O/s ../art <<'P'
from PIL import Image; import sys, os
s, a = sys.argv[1:]
def put(n, d, q): Image.open(f'{s}/{n}.png').convert('RGBA').save(f'{a}/{d}.webp', quality=q, method=6); print(d, os.path.getsize(f'{a}/{d}.webp'))
for t in ('day', 'morning', 'evening', 'night'):
    p = '' if t == 'day' else f'tod/{t}/'
    put(f'nest-{t}', p + 'buildings/nest-3', 82); put(f'maw-{t}', p + 'buildings/maw-mound', 82)
put('maw-day-glow', 'buildings/maw-mound-glow', 80); put('hollow-night', 'biomes/hollow/deep-mound', 84)
P
