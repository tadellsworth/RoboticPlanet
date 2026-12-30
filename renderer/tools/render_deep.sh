#!/bin/bash
# The Deep's Ring with roots (b/murmur_deep.js, look D) on the three largest nests: renders, finishes and installs them (run from
# renderer/): tools/render_deep.sh <work folder>
# nest-3 (512) and maw-mound (768) at every time of day; the Hollow's deep-mound (768), always night. Each with its -pulse: the
# light its veins add when all are lit (pulse=on less pulse=off), which the game sends outward in rings (js/render.js, deepPulse).
set -e
O=${1:?work folder}; mkdir -p $O
one() { node run.js $O "murmur_dark:::$1-$2$3:v=mask&c=deep&roots=1&game=$1&tod=$2&pulse=${3:-off}&det=1.2" > $O/$1-$2$3.log 2>&1 || { cat $O/$1-$2$3.log; return 1; }; }
export -f one; export O
printf '%s\n' {nest,maw}\ {day,morning,evening,night} hollow\ night {nest,maw,hollow}\ night\ on | xargs -P 3 -L 1 bash -c 'one "$@"' _
python3 post/crude_fin.py $O $O/s {nest,maw}-{day,morning,evening,night} hollow-night {nest,maw,hollow}-nighton
python3 - $O/s ../art <<'P'
from PIL import Image; import numpy as np, sys, os
s, a = sys.argv[1:]
def save(i, d, q): i.save(f'{a}/{d}.webp', quality=q, method=6); print(d, i.size, i.getbbox(), os.path.getsize(f'{a}/{d}.webp'))
def put(n, d, q): save(Image.open(f'{s}/{n}.png').convert('RGBA'), d, q)
for t in ('day', 'morning', 'evening', 'night'):
    p = '' if t == 'day' else f'tod/{t}/'
    put(f'nest-{t}', p + 'buildings/nest-3', 84); put(f'maw-{t}', p + 'buildings/maw-mound', 84)
put('hollow-night', 'biomes/hollow/deep-mound', 84)
def prem(n): v = np.asarray(Image.open(f'{s}/{n}.png').convert('RGBA')).astype(float) / 255; return v[..., :3] * v[..., 3:]
for k, d in (('nest', 'buildings/nest-3-pulse'), ('maw', 'buildings/maw-mound-pulse'), ('hollow', 'biomes/hollow/deep-mound-pulse')):
    L = np.clip(prem(k + '-nighton') - prem(k + '-night'), 0, 1); m = L.max(-1, keepdims=True); w = np.clip(m * 1.8, 0, 1)  # (violet at its brightest too)
    L = L * (1 - w) + w * m * np.array([0.80, 0.56, 1.0]); m = np.where(m < 0.012, 0, m)
    save(Image.fromarray((np.concatenate([np.where(m > 0, L / np.maximum(m, 1e-4), 0), m], -1).clip(0, 1) * 255).round().astype(np.uint8), 'RGBA'), d, 80)
P
