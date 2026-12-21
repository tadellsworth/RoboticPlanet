"""Launch flash sheets for the SAM Launcher options, drawn with the renderer's particle painter (fx/fxlib.py).
   python3 flash.py <v> <outdir>
Writes <outdir>/sam-muzzle.png and sam-backblast.png: 6 frames each in a row of 256 px cells (0.7 of a tile at the
building art's scale), the origin at each cell's centre, pointing +x (the game turns them along the tube on screen:
the muzzle sheet at the tube's mouth pointing along it, the back-blast at its breech pointing back). B's cells fire
straight up: its muzzle sheet is the ignition column and the back-blast the gas venting from the uptake.
Frame k is the flash k/6 of the way through its 0.6 s."""
import sys, os, math
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renderer', 'fx'))
from fxlib import Canvas, sheet

v, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
C = 256; O = C / 2; NF = 6
rng = np.random.default_rng({'a': 3, 'b': 5, 'c': 7}[v])
HOT = {'a': (1.0, 0.78, 0.42), 'b': (1.0, 0.92, 0.75), 'c': (1.0, 0.85, 0.5)}[v]
SMOKE = {'a': (0.62, 0.6, 0.57), 'b': (0.86, 0.86, 0.86), 'c': (0.6, 0.55, 0.48)}[v]

def muzzle(k):
    t = k / (NF - 1); cv = Canvas(C, C, 2); fade = (1 - t) ** 1.4
    if v == 'b':   # the ignition column: a white-hot tongue rising out of the cell, a ring of smoke spilling round it
        for i in range(7):
            a = i / 7 * 2 * math.pi; r = 26 + 40 * t
            cv.puff(O + math.cos(a) * r * 0.9, O + math.sin(a) * r * 0.45, 16 + 18 * t, dens=0.8 * (1 - 0.6 * t), albedo=SMOKE, seed=i + 3 * k, temp=0.6 * fade, underglow=0.6 * fade)
        L = 70 + 40 * (1 - t)
        cv.streak(O + L, O, O, O, 20 * (0.5 + 0.5 * fade), HOT, alpha=fade, glowk=1.2)
        cv.streak(O + L * 0.6, O, O, O, 10, (1, 1, 0.95), alpha=fade, glowk=1.6)
        cv.blob(O, O, 44 * (0.6 + 0.6 * fade), (1.0, 0.7, 0.35), alpha=0.6 * fade, glowk=0.8)
    else:          # the round leaving the mouth: a flare of fire, shreds of the cap, a puff of smoke drifting forward
        L = (60 if v == 'a' else 75) * (0.6 + 0.6 * (1 - t))
        cv.puff(O + 26 + 30 * t, O, 18 + 20 * t, dens=0.7 * (1 - 0.5 * t), albedo=SMOKE, seed=k, temp=0.7 * fade, underglow=0.5 * fade)
        cv.streak(O + L, O, O, O, 16 * (0.4 + 0.6 * fade), HOT, alpha=fade, glowk=1.1)
        cv.blob(O + 6, O, 30 * (0.5 + 0.7 * fade), (1.0, 0.95, 0.8), alpha=fade, glowk=1.4)
        if v == 'a':
            for i in range(8):
                a = rng.uniform(-1.2, 1.2); r0 = 20 + 70 * t * rng.uniform(0.6, 1.2)
                x, y = O + math.cos(a) * r0, O + math.sin(a) * r0
                cv.streak(x + math.cos(a) * 5, y + math.sin(a) * 5, x, y, 2.4, (0.92, 0.88, 0.76), alpha=1 - t * 0.7)
        else:
            for i in range(10):
                a = rng.uniform(-0.9, 0.9); r0 = 20 + 50 * rng.uniform(0.5, 1.2) * (0.3 + t)
                cv.streak(O + math.cos(a) * (r0 + 10), O + math.sin(a) * (r0 + 10), O + math.cos(a) * r0, O + math.sin(a) * r0, 1.6, (1, 0.7, 0.3), alpha=fade, glowk=0.8)
    return cv.finish(bloom=(3, 10), bloomk=(0.55, 0.35))

def backblast(k):
    t = k / (NF - 1); cv = Canvas(C, C, 2); fade = (1 - t) ** 1.2
    if v == 'b':   # gas venting up out of the uptake between the cells: a white billow, no fire
        for i in range(6):
            cv.puff(O + 10 + i * (8 + 8 * t), O + rng.uniform(-8, 8), 16 + 8 * t + i * 2.5, dens=0.9 * (1 - 0.55 * t), albedo=SMOKE, seed=i + 7 * k, temp=0.3 * fade)
    else:          # the back-blast: a jet of fire out of the breech, a big rolling billow of dust and smoke behind
        n = 7 if v == 'a' else 6
        for i in range(n):
            d = 14 + i * (8 + 7 * t); sp = (0.3 + 0.12 * i) * (1 + t)
            cv.puff(O + d, O + rng.uniform(-1, 1) * min(40, d * sp * 0.3), 12 + 4.5 * i * (0.6 + t), dens=0.95 * (1 - 0.5 * t), albedo=SMOKE, seed=i + 5 * k, temp=0.9 * fade * (1 - i / n), underglow=0.7 * fade, soft=1.5, rough=0.25)
        cv.streak(O + 64 * (0.6 + 0.4 * fade), O, O, O, 14 * fade + 2, HOT, alpha=fade, glowk=1.2)
    return cv.finish(bloom=(3, 10), bloomk=(0.55, 0.35))

sheet([muzzle(k) for k in range(NF)], NF).save(f'{out}/sam-muzzle.png')
sheet([backblast(k) for k in range(NF)], NF).save(f'{out}/sam-backblast.png')
print('flash', v)
