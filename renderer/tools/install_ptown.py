"""Writes Passenger Town's art (b/ptown.js: the atlas's landmark, look B) into the game's art folder as WebP, from the renders
tools/render_ptown.sh makes. Run from renderer/:
    python3 tools/install_ptown.py [<game>/art]     install, and print the manifest's lines

  landmarks/lm-pt-<piece>.webp             the day art (every key starts lm-pt-: it loads only in a game with the town)
  tod/<time>/landmarks/lm-pt-<piece>.webp  the standing pieces and the shadows (lm-pt-shade-*) for morning, evening and night

Each standing piece is bloomed from its glow pass (softer than the other landmarks': its lights are windows) and taken down 2x.
The ground is flat and soft, so it is kept small (its ragged edge of grass most of all: the alpha's quality).
"""
import json
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'out', 'ptown')
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(ROOT), 'art')
STANDING = ['welcome', 'home', 'flats', 'school', 'stele', 'tram']
FLAT = {'ground': (11, 1024, 58), 'ground-s': (11, 1024, 58), 'shade-n': (13, 384, 60), 'shade-s': (13, 384, 60)}  # tiles across, pixels, quality
TODS = ['day', 'morning', 'evening', 'night']


def load(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255


def image(prem, a):
    rgb = np.where(a > 1e-4, prem / np.maximum(a, 1e-4), 0)
    return Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), np.clip(a, 0, 1)], axis=2) * 255 + 0.5).astype(np.uint8), 'RGBA')


def standing(d, n):
    b = load(f'{d}/{n}.beauty.png'); g = load(f'{d}/{n}.glow.png')
    a = b[..., 3:4]; prem = b[..., :3] * a
    gi = Image.fromarray((g[..., :3] * g[..., 3:4] * 255).astype(np.uint8))
    add = sum(0.75 * np.asarray(gi.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255 for r in (5, 16))
    prem = np.clip(prem + add, 0, 1); a = np.clip(a + add.max(axis=2, keepdims=True) * 0.95, 0, 1)
    o = np.concatenate([prem, a], axis=2); h, w = o.shape[0] // 2, o.shape[1] // 2
    o = o.reshape(h, 2, w, 2, 4).mean(axis=(1, 3))
    return image(o[..., :3], o[..., 3:4])


def flat(d, n, px):
    b = load(f'{d}/{n}.beauty.png'); k = b.shape[0] // px if b.shape[0] % px == 0 else 0
    a = b[..., 3:4]; o = np.concatenate([b[..., :3] * a, a], axis=2)
    if k: o = o.reshape(px, k, px, k, 4).mean(axis=(1, 3))
    else: o = np.stack([np.asarray(Image.fromarray(o[..., c]).resize((px, px), Image.BOX)) for c in range(4)], axis=2)
    if n.startswith('shade'):  # (one colour: only how dark it is matters)
        o[..., :3] = np.array([6, 12, 8]) / 255 * o[..., 3:4]
        o[..., 3:4] = np.where(o[..., 3:4] < 0.012, 0, o[..., 3:4])
    return image(o[..., :3], o[..., 3:4])


total, lines = 0, []
for n in STANDING + list(FLAT):
    for tod in TODS:
        d = f'{OUT}/{tod}'
        if not os.path.exists(f'{d}/{n}.beauty.png') or (n.startswith('ground') and tod != 'day'): continue
        im = flat(d, n, FLAT[n][1]) if n in FLAT else standing(d, n)
        p = os.path.join(ART, *([] if tod == 'day' else ['tod', tod]), 'landmarks', f'lm-pt-{n}.webp')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        im.save(p, 'WEBP', quality=FLAT[n][2] if n in FLAT else 78, alpha_quality=50 if n.startswith('ground') else 80, method=6)
        total += os.path.getsize(p); print(f'{tod:8} {n:10} {im.size[0]:5} px {os.path.getsize(p) / 1000:6.1f} kB')
    if n in FLAT: sc, an = FLAT[n][0], [0.5, 0.5]
    else:
        g = json.load(open(f'{OUT}/day/{n}.geom.json'))
        sc, an = round(1 / (g['padTop'][2][0] - g['padTop'][3][0]), 4), [round(v, 4) for v in g['anchor']]
    lines.append(f"  'lm-pt-{n}': {{ src: 'landmarks/lm-pt-{n}.webp', scale: {sc}, anchor: {an} }},")
print(f'{total / 1000:.0f} kB in all'); print('\n'.join(lines))
