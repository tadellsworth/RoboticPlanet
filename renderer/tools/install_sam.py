"""Installs the SAM Launcher's art (b/sam.js, the owner's pick C, "Twin Rail") into the game's art folder as WebP, from
the finished renders (renderer/tools/sam/: render.sh renders jobs.txt, organize.py finishes them into <out>/C/art with
compose.py, fin.py the missiles and flash.py the launch flashes). Run from renderer/:
    python3 tools/install_sam.py <out>/C/art [<game>/art]

  buildings/sam@T.webp             the emplacement (round sandbagged pit, pedestal, reload trolley), turntable empty,
                                   512, B3D anchor [0.5, 0.615], scale 1.3 like the Flak Gun's
  buildings/sam-down@T.webp        the same battle-damaged (drawn below 30% armor)
  buildings/sam-head-D-K.webp      the launcher (two rails either side of a tracking dish) turned way D of 16 (0 east, then
                                   clockwise), K of its 2 rounds still on the rails; no team colour
  effects/sam-missile@T.webp       a missile in flight seen from above, nose +x, 128 px (drawn 0.75 tile)
  effects/sam-missile-flame.webp   its exhaust, added over it
  effects/sam-muzzle.webp          the launch flash at a tube's mouth, and the back-blast at its breech: 6 frames in a row,
  effects/sam-backblast.webp       256 px cells, pointing +x
  tod/night/buildings/...          the base and heads re-lit for night (the base lightened a little: LIFT)

It prints SAM_MUZZLES for art/emitters.js (per heading, per tube: the mouth, one unit further along, the breech, in
fractions of the 512 frame).
"""
import json
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
ART = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, '..', 'art')
LIFT = (1.22, 1.3, 1.36)  # the night base read too dark beside the Flak Gun's at night (mean 66 against 82): lifted, a little bluer
written = []


def save(im, rel, q=84):
    p = os.path.join(ART, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, 'WEBP', quality=q, method=6)
    written.append((rel, os.path.getsize(p)))


def lift(im):
    r, g, b, a = im.split()
    r, g, b = (ch.point(lambda v, k=k: min(255, int(v * k + 0.5))) for ch, k in zip((r, g, b), LIFT))
    return Image.merge('RGBA', (r, g, b, a))


for t in (0, 1):
    for k in ('sam', 'sam-down'):
        save(Image.open(f'{SRC}/buildings/{k}@{t}.png').convert('RGBA'), f'buildings/{k}@{t}.webp')
    save(lift(Image.open(f'{SRC}/tod/night/buildings/sam@{t}.png').convert('RGBA')), f'tod/night/buildings/sam@{t}.webp')
    save(Image.open(f'{SRC}/effects/sam-missile@{t}.png').convert('RGBA'), f'effects/sam-missile@{t}.webp', 90)
for d in range(16):
    for k in range(3):
        n = f'sam-head-{d}-{k}'
        save(Image.open(f'{SRC}/buildings/{n}.png').convert('RGBA'), f'buildings/{n}.webp')
        save(Image.open(f'{SRC}/tod/night/buildings/{n}.png').convert('RGBA'), f'tod/night/buildings/{n}.webp')
for n in ('sam-missile-flame', 'sam-muzzle', 'sam-backblast'):
    save(Image.open(f'{SRC}/effects/{n}.png').convert('RGBA'), f'effects/{n}.webp', 90)

m = json.load(open(f'{SRC}/buildings/sam-muzzles.json'))
r4 = lambda p: [round(p[0], 4), round(p[1], 4)]
heads = [[[*r4(tb['muzzle']), *r4(tb['fwd']), *r4(tb['breech'])] for tb in h] for h in m['head']]
print('const SAM_MUZZLES = Object.assign(' + json.dumps(heads, separators=(',', ':')) + ', { scale: %s, anchor: %s });' % (m['scale'], json.dumps(m['anchor'])))
total = sum(n for _, n in written)
print(f'{len(written)} files, {total // 1024} KB')
