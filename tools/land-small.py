#!/usr/bin/env python3
"""The natural land's pictures made very small, all of them in one sheet that comes with the game's code: js/land-small.js.

A game that opens before a region's own pictures are in is drawn with these (js/land-ready.js), so it opens in its own look, only softer, and
turns sharp when they come; the old look is never seen. Run it again whenever a picture it is made from changes (art/biomes/<biome>/land-*.webp,
Stone, Ore, Crystal and the plants there, art/resources/land-cane.webp and land-crop.webp):

  python3 tools/land-small.py             writes js/land-small.js
  python3 tools/land-small.py --check     says whether it is up to date (by the names, sizes and marks of what it was made from); exit 1 if not

Needs Pillow. The sheet holds one column of cells a region; `at` in the file says where each picture lies: [x, y, w, h] by its name in the game, and for some their mean colour after that.
"""
import base64, hashlib, io, os, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BIOMES = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'volcanic', 'lunar', 'alien', 'springs', 'tropical', 'hollow']
# what: its key in the game ({b}: the region), its file, how wide and high it is here, and whether it is joined up at its sides (shrunk round them)
LAND = [('ground-nl-{b}', 'land-ground', 112, 112, 1), ('rock-nl-{b}', 'land-crag', 96, 96, 1), ('fertile-nl-{b}', 'land-soil', 72, 72, 1), ('drifts-nl-{b}', 'land-drift', 48, 48, 1),
        ('water-nl-{b}', 'land-water', 48, 48, 1), ('cliff-nl-{b}', 'land-cliff', 96, 90, 0)] # (the cliffs' strips: a quarter of their length, laid end to end again in the game: landSmall)
THINGS = [(f'{k}-1-{{b}}', f'{k}-1', 40, 40, 0) for k in ('boulder', 'ore', 'crystal', 'uranium-4', 'titanium-4')] + [(f'plant-{{b}}-{n}', f'plant-{n}', 36, 36, 0) for n in range(1, 7)] # (of three shapes of a deposit the first stands for all)
ONE = [('cane-nl', 'cane', 'art/resources/land-cane.webp', 216, 180), ('crop-nl', 'crop', 'art/resources/land-crop.webp', 96, 72), ('crop-nl-light', 'crop', 'art/resources/land-crop-light.webp', 96, 78)]
ALONE = [('water-nl-ice', 'polar', 'art/biomes/polar/land-ice.webp', 48, 48, 1), ('lava-life-nl', 'volcanic', 'art/biomes/volcanic/land-lava-life.webp', 48, 48, 1)]
WIDE = 368 # the width of a region's column of cells
QUALITY, ALPHA = 48, 50


def sources():
    out = []
    for b in BIOMES:
        for key, f, w, h, wrap in LAND + THINGS:
            path = f'art/biomes/{b}/{f}.webp'
            if b == 'desert' and not os.path.exists(os.path.join(ROOT, path)): path = f'art/resources/{f}.webp' # (the Desert's Stone, Ore and Crystal)
            if os.path.exists(os.path.join(ROOT, path)): out.append((key.format(b=b), b, path, w, h, wrap))
    return out + ALONE + [(k, 'one', p, w, h, 0) for k, _, p, w, h in ONE]


def mark(src):
    h = hashlib.sha1(repr([(k, w, x) for k, _, _, w, x, _ in src]).encode() + f'{QUALITY},{ALPHA}'.encode())
    for _, _, p, *_ in src: h.update(hashlib.sha1(open(os.path.join(ROOT, p), 'rb').read()).digest())
    return h.hexdigest()[:12]


def small(path, w, h, wrap):
    im = Image.open(os.path.join(ROOT, path)); im = im.convert('RGBA')
    if 'land-cliff' in path: im = im.crop((0, 0, im.width // 4, im.height))
    if not wrap: # (what lies outside a see-through picture has no colour of its own: shrunk with its alpha laid in, then taken out again)
        return im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
    W, H = im.size; big = Image.new('RGBA', (W * 3 // 2, H * 3 // 2))
    for y in (-1, 0, 1):
        for x in (-1, 0, 1): big.paste(im, (x * W + W // 4, y * H + H // 4))
    return big.resize((w * 3 // 2, h * 3 // 2), Image.LANCZOS).crop((w // 4, h // 4, w // 4 + w, h // 4 + h))


def main():
    src = sources(); m = mark(src); out = os.path.join(ROOT, 'js/land-small.js')
    if '--check' in sys.argv:
        ok = os.path.exists(out) and f"mark: '{m}'" in open(out).read(); print('land-small.js is up to date' if ok else 'land-small.js is OLD: run python3 tools/land-small.py'); sys.exit(0 if ok else 1)
    # Each region's cells side by side in rows WIDE pixels wide; four regions beside each other in the sheet.
    at, cells, col = {}, [], {}
    for key, b, path, w, h, wrap in src:
        c = col.setdefault(b, {'x': 0, 'y': 0, 'h': 0, 'n': len(col)})
        if c['x'] + w > WIDE: c['x'], c['y'], c['h'] = 0, c['y'] + c['h'], 0
        cells.append((key, b, path, c['x'], c['y'], w, h, wrap)); c['x'] += w; c['h'] = max(c['h'], h)
    rows = max(c['y'] + c['h'] for c in col.values()); per = 4; W, H = WIDE * per, rows * -(-len(col) // per); sheet = Image.new('RGBA', (W, H))
    for key, b, path, x, y, w, h, wrap in cells:
        n = col[b]['n']; X, Y = n % per * WIDE + x, n // per * rows + y; im = small(path, w, h, wrap); sheet.paste(im, (X, Y)); at[key] = [X, Y, w, h]
        if key.split('-')[0] in ('ground', 'rock', 'water'): at[key] += im.convert('RGB').resize((1, 1), Image.BOX).getpixel((0, 0)) # (its mean colour)
    f = io.BytesIO(); sheet.save(f, 'WEBP', quality=QUALITY, method=6, alpha_quality=ALPHA); data = f.getvalue()
    if '--see' in sys.argv: sheet.save(sys.argv[sys.argv.index('--see') + 1])
    with open(out, 'w') as o:
        o.write("'use strict';\n/* Made by tools/land-small.py: the natural land's pictures, very small, for a game that opens before its own are in (js/land-ready.js). Not to be edited by hand. */\n")
        o.write(f"const LAND_SMALL = {{\n  mark: '{m}',\n  at: {{ " + ', '.join(f"'{k}': [{', '.join(map(str, v))}]" for k, v in at.items()) + " },\n")
        o.write(f"  src: 'data:image/webp;base64,{base64.b64encode(data).decode()}',\n}};\n")
    print(f'js/land-small.js: {len(at)} pictures, sheet {W} x {H}, {len(data) // 1024} KB, the file {os.path.getsize(out) // 1024} KB')


main()
