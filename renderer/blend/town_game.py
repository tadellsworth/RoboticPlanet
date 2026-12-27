"""Passenger Town's buildings for the game: the Deep Stack look of town.py (the owner's pick, Dec 27 2026), every lot in tools/town_footprints.json.

    python town_game.py jobs [kind ...]                 the pictures to make, one a line
    python town_game.py render <outDir> <job> ...       makes them (skips what's there); THREADS=1 and four at once
    python town_game.py install <outDir> [<game>/art]   art/town/*.webp and art/town/town-art.js

A job is <kind>-<w>x<h>-<v>, by day, at night (-n), its shadow alone (-sh), or being taken apart (-s1 scaffold, -s2 the bare frame; the lot's first
look only). Pictures are transparent, square on in the 57 degree view, PPT px a tile (PPT_RARE for a rare lot, PPT_S stripped, PPT_SH a shadow), with
the marks js/city.js reads: fl (the lot's front-left corner), roof and roofG (the sentry's post, the ground under it), mast, beacon, flick (lit windows)."""
import json
import math
import os
import re
import sys
import time
HERE = os.path.dirname(os.path.abspath(__file__))
LOTS = json.load(open(os.path.join(HERE, '..', 'tools', 'town_footprints.json')))
PPT, PPT_RARE, PPT_S, PPT_SH = 96, 72, 64, 16
RARE, NO_STRIP, CL = .001, ('arcade', 'car'), math.cos(math.radians(57))
Q, QS = 78, 68


def looks(l): return 3 if (l['k'], l['w'], l['h']) in (('house', 2, 2), ('car', 1, 1)) else 2 if l['share'] >= .003 else 1


def jobs(only=()):
    for l in LOTS:
        if only and l['k'] not in only: continue
        for v in range(1, looks(l) + 1):
            b = f"{l['k']}-{l['w']}x{l['h']}-{v}"
            for t in ('', '-n', '-sh') + (('-s1', '-s2') if v == 1 and l['k'] not in NO_STRIP else ()): yield b + t


def render(out, names):
    import numpy as np
    import town as T
    from PIL import Image
    bpy, K = T.bpy, T.K
    os.makedirs(out, exist_ok=True)
    for name in names:
        if os.path.exists(f'{out}/{name}.json'): continue
        t0 = time.time(); k, w, h, v, tag = re.fullmatch(r'([a-z]+)-(\d+)x(\d+)-(\d)(?:-(\w+))?', name).groups(); w, h, v = int(w), int(h), int(v)
        share = next(l['share'] for l in LOTS if (l['k'], l['w'], l['h']) == (k, w, h)); night = tag == 'n'
        K.clean(); q = T.build('c', k, w, h, v, night)
        if tag in ('s1', 's2'): s = T.Lot('c', w, h, v); s.stripped(q.mass, int(tag[1])); q = s
        if k == 'school' and tag in ('s1', 's2'): s.box('base', .03, w - .03, .03, h - .03, 0, .015)
        q.flush(); T.light(night)
        ground = K.mesh('ground', [[-30, -30, 0], [40, -30, 0], [40, 40, 0], [-30, 40, 0]], [[0, 1, 2, 3]], T.skin('ground', '#77746c', .95, seams=(.5, .5), dust=('#5f5a4d', .6), grime=.9), soft=False)
        if tag == 'sh':
            for o in bpy.data.objects:
                if o.type == 'MESH' and o is not ground: o.visible_camera = False
            plain = K.Mat('plain'); d = plain.n('BsdfDiffuse'); plain.l(d.outputs[0], plain.out.inputs[0])
            for o in bpy.data.objects:  # (only its shape matters: no need for its skins)
                if o.type == 'MESH' and not any(m and m.name.startswith('glass') for m in o.data.materials): o.data.materials.clear(); o.data.materials.append(plain.m)
            ground.is_shadow_catcher = True; top = max(float(p[:, 2].max()) for m in q.V.values() for p in m)
            x0, x1, y0, y1 = -.5, w + .5 + math.ceil(top * .7), -.5 - math.ceil(top * .5), h + .5
            wide, high = x1 - x0, y1 - y0; A = T.snap(round(wide * PPT_SH), round(high * PPT_SH), wide, ((x0 + x1) / 2, (y0 + y1) / 2), 48, 3, 0, raw=True)
            a = np.clip(A[..., 3], 0, 1).reshape(round(high * PPT_SH), 3, round(wide * PPT_SH), 3).mean((1, 3)); a = np.clip((a - .10) / .62, 0, 1)
            Image.fromarray(np.dstack([a * 0] * 3 + [a * 255]).astype(np.uint8), 'RGBA').save(f'{out}/{name}.png'); mk = {'p': PPT_SH, 'fl': [-x0 * PPT_SH, (y1) * PPT_SH]}
        else:
            ground.visible_camera = False; ppt = PPT_S if tag in ('s1', 's2') else PPT if share >= RARE else PPT_RARE; e = .25
            lo, hi, wide = -e, math.ceil((q.high + e) * 4) / 4, w + 2 * e; im = T.snap(round(wide * ppt), round((hi - lo) * ppt), wide, (w / 2, (lo + hi) / 2), 14, 2, .5); im.save(f'{out}/{name}.png')
            at = lambda x, y, z=0.: [(x + e) * ppt, (hi - y - z * CL) * ppt]
            big = [p for p in q.posts if p[1] > .55] or q.posts; z, _, x, y = max(big, key=lambda p: (round(p[0], 2), p[1])) if big else ((1.10, 0, w / 2, h / 2) if k == 'arcade' else (.26, 0, w / 2, h / 2))
            mk = {'p': ppt, 'fl': at(0, 0), 'roof': at(x, y, z), 'roofG': at(x, y), **{m: at(*p) for m, p in q.marks.items() if tag is None or night}}
            if night:  # a few lit windows that really show
                px = np.asarray(im).astype(float); L = [(*at(a, y_, c1), (b - a) * ppt, (c1 - c0) * CL * ppt) for a, b, y_, c0, c1 in q.lits]; np.random.default_rng(w * 31 + h * 7 + v).shuffle(L)
                L = [r for r in L if 3 <= r[2] <= 48 and px[min(px.shape[0] - 1, int(r[1] + r[3] / 2)), int(r[0] + r[2] * .3), :3].sum() > 520]; mk['flick'] = [list(map(float, r)) for r in L[:3]]
        json.dump(mk, open(f'{out}/{name}.json', 'w')); print(name, round(time.time() - t0, 1), 's', flush=True)


def install(out, art):
    import numpy as np
    from PIL import Image
    dst = os.path.join(art, 'town'); idx, total = {}, 0; new = set()

    def put(name, q):
        nonlocal total
        im, m = Image.open(f'{out}/{name}.png'), json.load(open(f'{out}/{name}.json')); a = np.asarray(im)[..., 3]; ys, xs = np.nonzero(a > 3)
        x0, y0, x1, y1 = max(0, xs.min() - 1), max(0, ys.min() - 1), min(im.width, xs.max() + 2), min(im.height, ys.max() + 2); im = im.crop((int(x0), int(y0), int(x1), int(y1))); f = f'{dst}/{name}.webp'
        im.save(f, 'WEBP', quality=q, method=6, alpha_quality=85); total += os.path.getsize(f); new.add(name + '.webp'); c = lambda p: [round(p[0] - float(x0), 1), round(p[1] - float(y0), 1)]
        e = {**({} if m['p'] in (PPT, PPT_SH) else {'p': m['p']}), 'size': [im.width, im.height], **{k: c(m[k]) for k in ('fl', 'roof', 'roofG', 'mast', 'beacon') if k in m}}
        if m.get('flick'): e['flick'] = [[*c(r), round(r[2], 1), round(r[3], 1)] for r in m['flick']]
        return e
    for l in LOTS:
        key = f"{l['k']}-{l['w']}x{l['h']}"; first = {}
        for v in range(1, looks(l) + 1):
            b = f'{key}-{v}'; e = {'v': v, 'd': put(b, Q), 'n': put(b + '-n', Q), 'sh': put(b + '-sh', 80)}
            if v == 1 and l['k'] not in NO_STRIP: first = {s: {'src': f'{b}-{s}', **put(f'{b}-{s}', QS)} for s in ('s1', 's2')}
            idx.setdefault(key, []).append({**e, **first})
    for f in os.listdir(dst):
        if f.endswith('.webp') and f not in new: print('not in the new set, left alone:', f)
    js = ('// Passenger Town\'s buildings (renderer/blend/town_game.py; made by it, do not edit): every lot\'s sprites and their marks,\n// in the sprite\'s pixels at `ppt` a tile. Loaded only for a Passenger Town map (js/city.js).\n'
          'window.TOWN_ART = ' + json.dumps({'ppt': PPT, 'sh': PPT_SH, 'lots': idx}, separators=(',', ':')).replace('],"', '],\n"') + ';\n')
    open(f'{dst}/town-art.js', 'w').write(js); print(f'{sum(map(len, idx.values()))} looks of {len(idx)} lots, {(total + len(js)) / 1e6:.2f} MB')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'jobs': print('\n'.join(jobs(a[1:])))
    elif a[0] == 'render': render(a[1], a[2:])
    else: install(a[1], a[2] if len(a) > 2 else os.path.join(HERE, '..', '..', 'art'))
