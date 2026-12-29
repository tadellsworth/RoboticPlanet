"""Stormhold's pictures for the game (js/stormhold-ui.js): storm.py's Slate Storm look, the owner's pick (Dec 28 2026).

    python storm_game.py jobs                      the pictures to make, one a line
    python storm_game.py render <work> <job> ...   makes them (skips what's there); THREADS=1 and four at once
    python storm_game.py install <work>            art/storm/*.webp and art/storm/storm-art.js (window.STORM_ART: name -> [tiles across, tiles down, x and y of the corner of its deck or its spot])

low-1..3 raised-1..3 home old: a deck whole, its top on the game's grid, its legs down to the water. up-<low|raised>-1..3: one going up. fall-<low|raised>-0..13:
one tipping over and going down. wall-<n|e|s|w>. buoy-<ore|crystal|stone|oil>. rod (and rod-team, the rings its owner's color goes on). tray: the soil under a grove or a crop.
sea-0..15: the sea, SEA tiles across, repeating across, down and in time. wave-<n|e|s|w>: a stretch of the giant wave, from that side."""
import json
import math
import os
import re
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SEA, FRAMES, FALL = 16, 16, 14
P = 96


def jobs():
    out = [f'{k}-{v}' for k in ('low', 'raised') for v in (1, 2, 3)] + ['home', 'old', 'rod', 'rod-team', 'tray'] + [f'wall-{d}' for d in 'nesw'] + [f'buoy-{k}' for k in ('ore', 'crystal', 'stone', 'oil')]
    out += [f'up-{k}-{v}' for k in ('low', 'raised') for v in (1, 2, 3)] + [f'wave-{d}' for d in 'nesw'] + [f'sea-{f}' for f in range(FRAMES)] + [f'fall-{k}-{f}' for k in ('low', 'raised') for f in range(FALL)]
    return out


def job(name):
    """The scene of one, and what the list says of it."""
    base = dict(v='a', hold=1, nosea=1, n=24, over=2, ppt=P, decks=[])
    k, *a = name.split('-')
    if k in ('low', 'raised'):
        v = int(a[0]); lamp = {'1': [[.4, 3.5]], '2': [[3.5, .5]], '3': []}[a[0]]
        return base | dict(reg=[-.25, -.75, 4.5, 6.25], decks=[dict(k=k, r=[0, 0, 4, 4], lamps=lamp, i=v * 5)]), (.25, .75)
    if k == 'up': return base | dict(reg=[-.25, -.75, 4.5, 6.25], n=16, decks=[dict(k=a[0], r=[0, 0, 4, 4], stage=int(a[1]))]), (.25, .75)
    if k == 'home': return base | dict(reg=[-.25, -.75, 12.5, 14.5], n=16, decks=[dict(k='home', r=[0, 0, 12, 12], lamps=[[1.1, 2.2], [10.9, 2.2], [1.1, 9.9], [10.9, 9.9]])]), (.25, .75)
    if k == 'old': return base | dict(reg=[-.25, -1.75, 8.5, 11.5], n=16, decks=[dict(k='old', r=[0, 0, 8, 8], red=[[.6, .6], [7.4, 7.3]], crane=[[1.2, 1.6]])]), (.25, 1.75)
    if k == 'wall': return base | dict(reg=[-.25, -.75, 4.5, 5.25], decks=[dict(k='low', r=[0, 0, 4, 4], wall=a[0], only='wall')]), (.25, .75)
    if k == 'buoy': return base | dict(reg=[-2, -2, 4, 4], hold=0, spots=[[a[0], 0, 0]]), (2, 2)
    if k == 'rod': return base | dict(reg=[-.5, -2.2, 2, 3], ppt=128, n=48, decks=[dict(k='low', r=[-1.5, -1.5, 4, 4], only='rod', rod=[[2, 2.05, 2.6]])], team=bool(a)), (.5, 2.2)
    if k == 'tray': return base | dict(reg=[-.25, -.25, 1.5, 1.5], ppt=128, n=48, decks=[dict(k='low', r=[-1.5, -1.5, 4, 4], only='tray', tray=[[2, 2]])]), (.25, .25)
    if k == 'fall':
        f = int(a[1]); u = f / (FALL - 1); lean = 3 + 5 * min(1, u * 4) + 34 * max(0, u - .2) ** 1.35; dz = -.1 - 6.2 * max(0, u - .15) ** 1.6
        return base | dict(reg=[-2, -2, 8, 9], ppt=56, n=14, decks=[dict(k=a[0], r=[0, 0, 4, 4], tilt=[lean, lean * .75, dz])]), (2, 2)
    if k == 'sea': return dict(v='a', reg=[-1, -1, SEA + 2, SEA + 2], n=14, over=1, ppt=48, decks=[], amp=.2, tile=SEA, res=.04, loop=int(a[0]) / FRAMES), (0, 0)
    if k == 'wave':
        d = a[0]; ns = d in 'ns'; back, front = 6., 2.2; lo, hi = (back, front) if d in 'nw' else (front, back)
        return dict(v='a', reg=[-1, -lo, SEA + 2, lo + hi] if ns else [-lo, -1, lo + hi, SEA + 2], n=14, over=1, ppt=64, decks=[], amp=.2, tile=SEA, res=.045, wave=[{'from': d, 'at': 0, 'high': 2.4}]), (0, lo) if ns else (lo, 0)


def render(work, names):
    import storm as M
    os.makedirs(work, exist_ok=True)
    for name in names:
        if os.path.exists(f'{work}/{name}.png'): continue
        c, _ = job(name)
        c = json.loads(json.dumps(c)); M.LOOP = c.get('loop')
        if c.get('hold'): c['pw'] = 1.
        if name.startswith('rod'):
            def after(bpy, K, base, team=c['team']):
                m = base.m['orange']; plain = K.Mat('plain'); d = plain.n('BsdfDiffuse'); plain.l(d.outputs[0], plain.out.inputs[0])
                for o in bpy.data.objects:
                    if o.type != 'MESH' or o.name.startswith('hold'): continue
                    ring = any(q == m for q in o.data.materials)
                    if ring: o.data.materials.clear(); o.data.materials.append(plain.m)
                    if team and not ring: o.is_holdout = True
            c['after'] = after
        M.main(c, f'{work}/{name}.tmp.png'); os.replace(f'{work}/{name}.tmp.png', f'{work}/{name}.png')


def wrap(A, p, across, down):
    """Cut a picture made one tile too big on each side to one that repeats: the last tile fades into the one before the first."""
    if across: k = np.linspace(0, 1, p)[None, :, None]; B = A[:, p:-p].copy(); B[:, -p:] = B[:, -p:] * (1 - k) + A[:, :p] * k; A = B
    if down: k = np.linspace(0, 1, p)[:, None, None]; B = A[p:-p].copy(); B[-p:] = B[-p:] * (1 - k) + A[:p] * k; A = B
    return A


def install(work):
    from PIL import Image
    from scipy import ndimage
    out = os.path.join(HERE, '..', '..', 'art', 'storm'); os.makedirs(out, exist_ok=True); L = {}
    sm = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    for name in jobs():
        c, (ax, ay) = job(name); A = np.asarray(Image.open(f'{work}/{name}.png').convert('RGBA')).astype(float); p = c['ppt']; w, h = c['reg'][2:]; q = 90
        if name.startswith('sea'): A = wrap(A, p, 1, 1); w, h, q = SEA, SEA, 76; A[..., 3] = 255
        if name.startswith('wave'):
            d = name[-1]; ns = d in 'ns'; A = wrap(A, p, ns, not ns); w, h = (SEA, h) if ns else (w, SEA); q = 84
            H, W = A.shape[:2]; y, x = np.mgrid[:H, :W] / p; s = {'n': y - ay, 's': ay - y, 'w': x - ax, 'e': ax - x}[d]  # (tiles ahead of the crest)
            lum = A[..., :3].mean(-1) / 255; r = ndimage.gaussian_filter(np.random.default_rng(3).normal(size=(H, W)), 9, mode='wrap'); r /= r.std()
            a = (1 - sm(.75, 1.55, s + .16 * r)) * sm(-5.8, -2.2, s + .5 * r); a = np.maximum(a, sm(.42, .62, lum) * (1 - sm(1.4, 2.1, s)) * sm(-5.9, -5., s)); A[..., 3] = 255 * a
        im = Image.fromarray(np.clip(A + .5, 0, 255).astype(np.uint8), 'RGBA')
        if name.startswith('sea'): im = im.convert('RGB')
        im.save(f'{out}/{name}.webp', quality=q, method=6); L[name] = [round(w, 3), round(h, 3), ax, ay]
    # The lace of foam a wave leaves on a deck, and that breaks round a leg: made here, both repeat.
    n = 512; R = np.random.default_rng(8); k = np.fft.fftfreq(n) * n; r = np.hypot(*np.meshgrid(k, k)); r[0, 0] = 1
    noise = lambda lo, pw: (lambda f: (f - f.mean()) / f.std())(np.fft.ifft2(np.fft.fft2(R.normal(size=(n, n))) * np.exp(-(lo / r) ** 2) / r ** pw).real)
    a, b = noise(5, 1.5), noise(14, 1.1); lace = np.exp(-(a / .20) ** 2) * .8 + np.exp(-(b / .22) ** 2) * .55; lace = np.clip(lace * sm(-1.2, .6, noise(3, 2.)), 0, 1)
    Image.fromarray(np.dstack([np.full((n, n), v, np.uint8) for v in (222, 232, 234)] + [(lace * 235).astype(np.uint8)]), 'RGBA').save(f'{out}/lace.webp', quality=82, method=6); L['lace'] = [6, 6, 0, 0]
    y, x = np.mgrid[:n, :n] / n * 2 - 1; d = np.hypot(x, y) + .05 * a
    Image.fromarray(np.dstack([np.full((n, n), v, np.uint8) for v in (222, 232, 234)] + [(np.clip(lace * 1.3 + .35, 0, 1) * np.clip(1.15 - d * 1.25, 0, 1) ** .8 * 245).astype(np.uint8)]), 'RGBA').resize((256, 256), 1).save(f'{out}/froth.webp', quality=84, method=6); L['froth'] = [1, 1, .5, .5]
    open(f'{out}/storm-art.js', 'w').write("'use strict';\n// Made by renderer/blend/storm_game.py: name: [tiles across, tiles down, x, y of its spot].\nwindow.STORM_ART = " + json.dumps(L, separators=(',', ':')) + ';\n')
    print(len(L), 'pictures', round(sum(os.path.getsize(f'{out}/{f}') for f in os.listdir(out)) / 1e6, 2), 'MB')


if __name__ == '__main__':
    if sys.argv[1] == 'jobs': print('\n'.join(jobs()))
    elif sys.argv[1] == 'render': render(sys.argv[2], sys.argv[3:])
    else: install(sys.argv[2])
