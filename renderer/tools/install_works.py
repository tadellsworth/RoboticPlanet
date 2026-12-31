"""Writes the factories' working loops (ART_GUIDE Batch 84) into the game's art folder as WebP, from what tools/render_works.sh made.
Run from renderer/:
    for t in day morning evening night; do bash tools/render_works.sh out/works $t; done; python3 tools/install_works.py out/works [more folders ...] [only=kiln,quarry]

  buildings/<b>-work-<k>.webp      the moving parts alone, every team, cropped to one square a building (its corner and size are printed for
                                   WORK_LOOPS in art/art-manifest.js: a loop of whole 512 px pictures would take four times the memory)
  buildings/<b>-base@<team>.webp   the building without them, where they leave the place they stand in when idle, 512 px
  buildings/kiln@<team>.webp       the Kiln, its drum with ribs so that it can be seen turning
  tod/<morning|evening|night>/buildings/...   the same, re-lit
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, '..', 'art')
ONLY = [a[5:].split(',') for a in sys.argv[1:] if a.startswith('only=')]
OUTS = [a for a in sys.argv[1:] if not a.startswith('only=')] or [os.path.join(ROOT, 'out', 'works')]
FRAMES = {'foundry': 16, 'fab': 8, 'armory': 16, 'munitions': 24, 'kiln': 8, 'mine': 24, 'quarry': 16, 'tap': 16, 'harvester': 8}
BASE = ['foundry', 'armory', 'munitions', 'mine', 'quarry']
TODS = ('day', 'morning', 'evening', 'night')


def find(tod, name):
    for o in OUTS:
        p = os.path.join(o, tod, name + '.png')
        if os.path.exists(p):
            im = Image.open(p).convert('RGBA')
            assert im.size == (512, 512), (p, im.size)
            return im
    raise SystemExit(f'missing: {tod}/{name}')


def put(im, tod, name, q=82):
    p = os.path.join(ART, '' if tod == 'day' else f'tod/{tod}', 'buildings', name + '.webp')
    im.save(p, 'WEBP', quality=q, method=6)
    return os.path.getsize(p)


def one(b):
    k, size = FRAMES[b], []
    F = {(t, f): find(t, f'{b}-work-{f}') for t in TODS for f in range(k)}
    B = [im.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox() for im in F.values()]
    B = [x for x in B if x]
    x0, y0, x1, y1 = min(x[0] for x in B) - 2, min(x[1] for x in B) - 2, max(x[2] for x in B) + 2, max(x[3] for x in B) + 2
    s = (max(x1 - x0, y1 - y0) + 7) // 8 * 8
    x0, y0 = max(0, min(512 - s, x0)), max(0, min(512 - s, y0))
    for (t, f), im in F.items():
        size.append(put(im.crop((x0, y0, x0 + s, y0 + s)), t, f'{b}-work-{f}'))
    for t in TODS:
        for team in (0, 1):
            if b in BASE:
                size.append(put(find(t, f'{b}-base@{team}'), t, f'{b}-base@{team}'))
            if b == 'kiln':
                size.append(put(find(t, f'kiln@{team}'), t, f'kiln@{team}'))
    return f'{b}: [{k}, {x0}, {y0}, {s}],', size


if __name__ == '__main__':
    with ProcessPoolExecutor() as ex:
        R = list(ex.map(one, ONLY[0] if ONLY else FRAMES))
    print('\n'.join(r[0] for r in R))
    print(f'{sum(len(r[1]) for r in R)} files, {sum(sum(r[1]) for r in R) // 1024} KB')
