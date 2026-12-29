#!/usr/bin/env python3
"""The little sheets the setup screen's planet is drawn with (js/planet-slab.js): python3 tools/planet-art.py

art/planet/<biome>.webp, 768 by 352, cut from the game's own art: three textures of 256 (ground, rock, water), and below them
eight cells of 96: Stone, Ore, Crystal, Uranium, two clumps of cane, two empty. `deck` is the space stations' plating."""
import os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')
def first(*names):
    for n in names:
        p = os.path.join(ROOT, n + '.webp')
        if os.path.exists(p): return Image.open(p).convert('RGBA')
    raise SystemExit('missing: ' + names[0])
cane = first('resources/land-cane')
for b in ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'lunar', 'alien', 'springs', 'tropical', 'hollow', 'seafloor', 'deck']:
    a = {'deck': 'lunar'}.get(b, b); q = f'biomes/{a}/'
    S = Image.new('RGBA', (768, 352))
    tex = [first('space/orb-plate') if b == 'deck' else first(q + 'land-ground', q + 'ground', 'tiles/ground'),
           first(q + 'land-crag', q + 'rock', 'tiles/rock'), first(q + 'land-water', q + 'water', 'tiles/water')]
    for i, t in enumerate(tex): S.paste(t.resize((256, 256), Image.LANCZOS), (i * 256, 0))
    for i, k in enumerate(['boulder', 'ore', 'crystal', 'uranium']):
        im = first(f'{q}{k}-1-1', f'{q}{k}-1', q + k, f'resources/{k}-1-1', f'resources/{k}-1', f'resources/{k}').resize((96, 96), Image.LANCZOS)
        S.paste(im, (i * 96, 256))
    for i, r in enumerate([1, 4]): S.paste(cane.crop((3 * 192, r * 192, 4 * 192, (r + 1) * 192)).crop((36, 20, 156, 140)).resize((96, 96), Image.LANCZOS), ((4 + i) * 96, 256))
    out = os.path.join(ROOT, 'planet', b + '.webp'); S.save(out, quality=80, method=6)
    print(b, os.path.getsize(out) // 1024, 'KB')
