"""Writes the building ruins (b/ruin.js) into the game's art folder as WebP, from the renders tools/render_ruins.sh
makes. Run from renderer/:
    python3 tools/install_ruins.py [<game>/art]

  buildings/ruins/ruin-industry.webp   a works (the Smelter's scene, broken): Harvesters, Mines, Smelters, plants...
  buildings/ruins/ruin-plant.webp      a second works (the Chip Fab's), so a wrecked industrial quarter isn't stamped
  buildings/ruins/ruin-fort.webp       a fortification (the Bunker's): Outposts, Bunkers, Barracks, gun pits, silos
  buildings/ruins/ruin-tower.webp      a tower or mast fallen across its pad (the Disruptor Tower's)
  buildings/ruins/ruin-depot.webp      a yard or store (the Depot's): Depots, Ports, Stations, Airfields, Labs
  buildings/ruins/ruin-mega.webp       a megastructure (a generic one, 3 x 3), scaled to its footprint
  buildings/ruins/ruin-lander.webp     the Command Base (its own scene, broken)
  buildings/ruins/ruin-keep.webp       the Keep
  buildings/ruins/ruin-foundry.webp    the Bot Foundry
  tod/<time>/buildings/ruins/...       the same, re-lit for morning, evening and night

The morning, evening and night versions are the 3D re-lit render mixed with the day render graded as the game grades
the ground at that time (art/tod/shared/time-of-day.json): a ruin has no lamps of its own, and lit only by the night sky
it would draw as a black hole on the night ground; mixed, it keeps the moonlight and reads as dark, burnt rubble.

Team-neutral. The single-tile ones are framed like the buildings (B3D: scale 1.4, anchor [0.5, 0.615]); the mega ruin
is framed for a 3 x 3 footprint: it prints its frame (scale in tiles, anchor) for js/ruins.js, and each ruin's smoke
marks (where its smoke and embers rise, in tiles from the anchor on screen).
"""
import json
import os
import sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
OUT = os.path.join(ROOT, 'out', 'ruins-game')
KEYS = ('ruin-industry', 'ruin-plant', 'ruin-fort', 'ruin-tower', 'ruin-depot', 'ruin-mega', 'ruin-lander', 'ruin-keep', 'ruin-foundry')
written = []
GRADE = json.load(open(os.path.join(ROOT, '..', 'art', 'tod', 'shared', 'time-of-day.json')))['times']
MIX = {'morning': (0.6, 1.0), 'evening': (0.5, 1.1), 'night': (0.35, 1.35)}  # (the 3D render's share, the graded day's lift)


def load(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255


for tod in ('day', 'morning', 'evening', 'night'):
    pre = '' if tod == 'day' else f'tod/{tod}/'
    for k in KEYS:
        p = os.path.join(ART, f'{pre}buildings/ruins/{k}.webp')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        im = load(f'{OUT}/{tod}/{k}.png')
        if tod != 'day':
            d = load(f'{OUT}/day/{k}.png'); w, lift = MIX[tod]
            g = np.clip(d[..., :3] * np.array(GRADE[tod]['grade_multiply']) + np.array(GRADE[tod]['grade_add']), 0, 1) * lift
            im = np.concatenate([np.clip(w * im[..., :3] + (1 - w) * g, 0, 1), np.maximum(im[..., 3:], d[..., 3:])], axis=2)
        Image.fromarray((im * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, 'WEBP', quality=80, method=6)
        written.append(os.path.getsize(p))

marks = {}
for k in KEYS:
    g = json.load(open(f'{OUT}/day/{k}.geom.json'))
    a = g['anchor']
    # the frame's width in tiles: 1.4 for the building frame; the mega's square (30 world units = 3 tiles) measured
    if k == 'ruin-mega':
        pt = g['padTop']  # (the 10-unit pad's corners: the middle tile of the square)
        sc = round(1 / (pt[2][0] - pt[3][0]), 4)
        print('RUIN_MEGA frame: scale', sc, 'anchor', a)
    else:
        sc = 1.4
    marks[k] = [[round((m[0] - a[0]) * sc, 3), round((m[1] - a[1]) * sc, 3)] for n, m in sorted(g['marks'].items()) if n.startswith('smoke') or n == 'heart']
print('RUIN_MARKS =', json.dumps(marks))
print(f'{len(written)} files, {sum(written) // 1024} KB')
