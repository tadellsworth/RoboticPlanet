"""Passenger Town's streets and its roof sentry, in the Deep Stack look (town.py; the buildings are town_game.py's).

    python town_street.py render <outDir> [name ...]     makes them: the named ones, or all that aren't there yet; THREADS=1 and four at once
    python town_street.py install <outDir> [<game>/art]  art/town/st-*.webp, sentry-*.webp (-g: its lights alone) and art/town/street-art.js

Grounds (road, walk, plaza, paint) are 4 x 4 tiles and repeat without a seam. The rest are pieces laid on them, and the sentry facing eight ways
(sentry-0 east, then round by way of north), with the mark `fl`: the piece's own spot on the ground (a sentry's and a lamp's foot, else its middle)."""
import json
import math
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
GP, PP, SP = 64, 96, 128                       # px a tile: the grounds, the pieces, the sentry
GROUNDS = ('road', 'walk', 'plaza', 'paint')
# each piece: half its width, how far it reaches down and up from its spot (tiles)
PIECES = dict(manhole=(.30, .30, .30), drain=(.26, .16, .16), patch1=(.75, .5, .5), patch2=(.45, .65, .65), crack1=(.9, .5, .5), crack2=(.6, .8, .8), weed1=(.24, .2, .24), weed2=(.24, .2, .24), weed3=(.34, .2, .24),
              fountain=(1.5, 1.25, 1.25), planter=(.68, .52, .62), median1=(.62, .46, .55), median2=(.62, .46, .45), bench=(.42, .2, .4), lamp=(1.25, .75, .80))
NAMES = [*GROUNDS, *PIECES, *(f'sentry-{k}' for k in range(8))]


def piece(q, n, R):
    c, s = math.cos, math.sin
    if n == 'manhole':
        q.cyl('dark', 0, 0, .215, 0, .004, 40); q.cyl('steel', 0, 0, .185, 0, .010, 40); q.cyl('iron', 0, 0, .165, 0, .012, 40)
        for a in range(-4, 5):
            for b in range(-4, 5):
                if a * a + b * b < 15: q.box('steel', a * .036 - .011, a * .036 + .011, b * .036 - .011, b * .036 + .011, .01, .017)
        for a in (.12, -.12): q.box('dark', a - .02, a + .02, -.008, .008, .012, .0175)
    elif n == 'drain':
        q.box('iron', -.20, .20, -.085, .085, 0, .008); q.box('dark', -.18, .18, -.068, .068, .004, .0085)
        for k in range(9): x = -.16 + k * .04; q.box('steel', x - .008, x + .008, -.068, .068, .006, .014)
        q.leaves((.14, -.09, .01), (.06, .03, .015), 26, .02)
    elif n in ('patch1', 'patch2'):
        w, h = (.62, .34) if n == 'patch1' else (.30, .50)
        q.box('tar', -w, w, -h, h, 0, .006); q.box('tar', -w * .4, w + .06, -h - .05, h * .3, 0, .0058)
    elif n in ('crack1', 'crack2'):
        def run(p, a, m, w):
            for i in range(m):
                a += R.normal(0, .42); L = R.uniform(.05, .12); e = (p[0] + L * c(a), p[1] + L * s(a)); u = (-s(a) * w, c(a) * w)
                q.quad('dark', (p[0] - u[0], p[1] - u[1], .003), (e[0] - u[0] * .9, e[1] - u[1] * .9, .003), (e[0] + u[0] * .9, e[1] + u[1] * .9, .003), (p[0] + u[0], p[1] + u[1], .003))
                if w > .005 and R.random() < .28: run(e, a + R.choice([-1, 1]) * .9, 4, w * .6)
                p, w = e, w * .95
        run((-.75, 0) if n == 'crack1' else (0, -.7), 0 if n == 'crack1' else 1.57, 15, .009)
    elif n.startswith('weed'):
        k = int(n[4])
        for _ in range(3 + k): x = R.uniform(-.06 * k, .06 * k); q.leaves((x, R.uniform(-.03, .03), .03), (.055, .03, .035), 46, .024)
    elif n == 'fountain':                      # dry, leaves blown into it
        q.lathe('stone', 0, 0, [(1.02, 0), (1.02, .10), (.98, .12), (.86, .12), (.84, .10), (.84, .02), (0, .02)], 56); q.lathe('stone', 0, 0, [(.30, 0), (.30, .14), (.18, .18), (.13, .42), (.34, .50), (.40, .56), (.36, .57), (.10, .50), (0, .5)], 40)
        q.cyl('steel', 0, 0, .03, .5, .66)
        for a in range(8): x, y = .58 * c(a * .785 + .2), .58 * s(a * .785 + .2); q.cyl('iron', x, y, .03, .02, .06, 12)
        for _ in range(16): a, r = R.uniform(0, 6.28), R.uniform(.42, .8); q.leaves((r * c(a), r * s(a), .03), (.09, .06, .012), 26, .024, str(R.choice(['#6b5a2c', '#7a4f26', '#5b6430'])))
        for _ in range(5): a = R.uniform(0, 6.28); q.leaves((1.03 * c(a), 1.03 * s(a), .03), (.07, .04, .03), 40, .024)
    elif n in ('planter', 'median1', 'median2'):
        w = .30 if n == 'planter' else .27
        q.box('stone', -w, w, -w, w, 0, .13); q.box('soil', -w + .05, w - .05, -w + .05, w - .05, .1, .134)
        if n == 'median2':                     # nothing left but dry sticks
            for _ in range(9): x, y = R.uniform(-.17, .17, 2); q.rod('wood', (x, y, .12), (x + R.uniform(-.07, .07), y + R.uniform(-.07, .07), R.uniform(.24, .42)), .006)
            for _ in range(4): x, y = R.uniform(-.15, .15, 2); q.leaves((x, y, .15), (.06, .06, .02), 26, .022, '#7a6a36')
        else:
            for _ in range(7 if n == 'planter' else 5): x, y = R.uniform(-.16, .16, 2); q.leaves((x, y, R.uniform(.18, .30)), (.12, .12, .10), 150, .034)
        for _ in range(4): a = R.choice([-1, 1]) * w; b = R.uniform(-w, w); q.leaves((*((a, b) if R.random() < .5 else (b, a)), .02), (.05, .04, .025), 22, .02)
    elif n == 'bench':
        for k in range(3): q.box('wood', -.30, .30, -.09 + k * .06, -.045 + k * .06, .12, .135)
        for x in (-.24, .24): q.box('stone', x - .03, x + .03, -.09, .08, 0, .12)
    elif n == 'lamp':
        q.box('iron', -.045, .045, -.045, .045, 0, .10); q.rod('frame', (0, 0, .1), (0, 0, 1.12), .017, 10); q.rod('frame', (0, 0, 1.12), (.25, 0, 1.17), .013, 8); q.box('trim', .14, .33, -.045, .045, 1.155, 1.185); q.box('white', .17, .31, -.03, .03, 1.148, 1.156); q.box('cyan', -.018, .018, -.02, -.016, .5, .64)


def hull(q, m, rows, out=0.):
    """A block with cut corners, lofted: (z, back, front, half its width) or (z, back, front, 0, left, right) from its foot up."""
    V = []
    for z, a, b, w, *lr in rows:
        lo, hi = lr or (-w, w); a, b, lo, hi = a - out, b + out, lo - out, hi + out; k = .30 * min(b - a, hi - lo)
        V += [(a + k, lo, z), (b - k, lo, z), (b, lo + k, z), (b, hi - k, z), (b - k, hi, z), (a + k, hi, z), (a, hi - k, z), (a, lo + k, z)]
    F = [t for r in range(len(rows) - 1) for i in range(8) for a, b, c, d in [(r * 8 + i, r * 8 + (i + 1) % 8, r * 8 + 8 + (i + 1) % 8, r * 8 + 8 + i)] for t in ((a, b, c), (a, c, d))]
    n = len(V) - 8; q.add(m, V, F + [(n, n + i, n + i + 1) for i in range(1, 7)] + [(0, i + 1, i) for i in range(1, 7)])


def sentry(q):                                 # faces +x; about half a tile high on the screen
    B = q.box
    for s in (-1, 1):
        y = s * .105
        B('iron', -.09, .15, y - .062, y + .062, 0, .035); B('white', -.05, .125, y - .05, y + .05, .035, .075); q.rod('dark', (-.01, y, .06), (.03, y, .24), .030, 10); B('white', -.02, .085, y - .047, y + .047, .10, .235); q.ball('trim', (.03, y, .26), .046, 14); q.rod('dark', (.03, y, .26), (-.015, y * .85, .42), .036, 10); B('white', -.055, .06, y * .92 - .046, y * .92 + .046, .30, .405)
    B('dark', -.09, .09, -.13, .13, .40, .47); hull(q, 'white', [(.44, -.10, .09, .12), (.53, -.15, .15, .175), (.66, -.16, .19, .205), (.76, -.13, .11, .165), (.785, -.09, .06, .11)]); hull(q, 'blue', [(.555, -.158, .163, .186), (.61, -.162, .184, .201)], .006); B('dark', -.02, .02, -.215, .215, .66, .72)
    B('trim', .12, .20, -.085, .085, .635, .725); B('cyan', .199, .204, .02, .06, .665, .69); B('trim', -.285, -.15, -.125, .125, .48, .74); B('blue', -.29, -.283, -.09, .09, .60, .66)
    for y in (-.06, .06): q.cyl('steel', -.24, y, .032, .74, .775, 16)
    q.rod('dark', (-.24, .105, .72), (-.27, .11, 1.20), .006, 6); q.ball('red', (-.27, .11, 1.20), .016, 10)
    q.cyl('dark', 0, 0, .05, .77, .83, 18)     # a low helmet: a brow over a narrow visor
    hull(q, 'dark', [(.815, -.075, .095, .066), (.90, -.08, .108, .072)]); hull(q, 'white', [(.80, -.09, .06, .078), (.895, -.10, .062, .084), (.945, -.085, .06, .072)]); hull(q, 'white', [(.80, .05, .112, .05), (.842, .05, .118, .062)]); hull(q, 'white', [(.893, -.10, .128, .084), (.918, -.10, .122, .084), (.958, -.07, .055, .056)])
    B('blue', -.075, .10, -.016, .016, .92, .962); B('cyan', .107, .112, -.058, .058, .855, .882)
    for s in (-1, 1): B('cyan', .085, .108, s * .072 - .002, s * .072 + .002, .855, .882); B('trim', -.05, .0, s * .092 - .012, s * .092 + .012, .85, .90)
    for s in (-1, 1):
        y0, y1 = sorted((s * .205, s * .335)); hull(q, 'white', [(.615, -.085, .085, 0, y0 + .01, y1), (.72, -.095, .095, 0, y0, y1), (.765, -.055, .055, 0, y0 + .015, y1 - .04)]); B('blue', -.098, .098, y0 - .002, y1 + .003, .655, .685); q.rod('dark', (0, s * .27, .67), (.07, s * .265, .54), .032, 10); q.ball('trim', (.07, s * .265, .54), .038, 12)
    q.rod('white', (.07, .265, .54), (.27, .10, .555), .036, 10); q.rod('white', (.07, -.265, .54), (.15, -.12, .54), .036, 10); q.ball('dark', (.28, .09, .555), .036, 12); q.ball('dark', (.16, -.11, .54), .036, 12)
    y = -.055                                  # the old service carbine, held across
    B('dark', -.02, .10, y - .022, y + .022, .505, .575); B('iron', .09, .40, y - .027, y + .027, .535, .60); B('steel', .13, .34, y - .012, y + .012, .60, .622); B('dark', .20, .25, y - .018, y + .018, .45, .54); q.rod('steel', (.40, y, .572), (.60, y, .572), .013, 10); q.rod('dark', (.565, y, .572), (.625, y, .572), .021, 10); B('cyan', .30, .36, y - .029, y - .026, .56, .578)


def render(out, names):
    import numpy as np
    import town as T
    from PIL import Image
    K, skin = T.K, T.skin
    os.makedirs(out, exist_ok=True)
    for n in names or [n for n in NAMES if not os.path.exists(f'{out}/{n}.png')]:
        K.clean(); q = T.Lot('c', 5, 5, 3 + NAMES.index(n)); R = np.random.default_rng(100 + NAMES.index(n)); d = ('#5a5548', .6)
        q.m |= dict(road=skin('road', '#3f4041', .95, dust=('#565249', .2), grime=.3, tone=.14), tar=skin('tar', '#2a2b2c', .9, dust=('#4a463c', .35), edge=.1), walk=skin('walk', '#87847a', .95, seams=(.25, .25), dust=T.GRIT), plaza=skin('plaza', '#938b7c', .92, seams=(.5, .5), dust=('#6d6656', .55), tone=.22),
                    paint=skin('paint', '#c6c0ac', .9, dust=('#4a473e', .85), tone=.2), stone=skin('stone', '#8f8a7e', .85, dust=T.MOSS, edge=.6), iron=skin('iron', '#4a4c4d', .6, .6, dust=('#5c4a38', .45), edge=.7),
                    blue=skin('blue', '#2c5f92', .5, .1, dust=d, edge=.8), white=skin('white', '#d6d3c8', .5, .05, dust=('#8a826f', .35), edge=.5, streak=.35))
        if n.startswith('sentry'): q.m['cyan'] = T.lamp('cyan', '#38d8ee', 3.2)
        if n in GROUNDS:                       # 5 x 5, the last tile laid over the first, so it repeats
            q.box(n, -2, 8, -2, 8, -.05, 0)
            if n == 'plaza':
                for a in range(-1, 7): q.box('walk', a - .03, a + .03, -2, 8, 0, .004); q.box('walk', -2, 8, a - .03, a + .03, 0, .005)
            q.flush(); T.light(False); im = np.asarray(T.snap(5 * GP, 5 * GP, 5, (2.5, 2.5), 12, 2, 0)).astype(float)[..., :3]; N = 4 * GP
            w = np.linspace(0, 1, GP); w = w * w * (3 - 2 * w)
            a = im[:, :N].copy(); a[:, :GP] = im[:, :GP] * w[None, :, None] + im[:, N:] * (1 - w[None, :, None]); b = a[:N].copy(); b[:GP] = a[:GP] * w[:, None, None] + a[N:] * (1 - w[:, None, None])
            Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).save(f'{out}/{n}.png'); json.dump({'p': GP}, open(f'{out}/{n}.json', 'w')); print(n, flush=True); continue
        if n.startswith('sentry'):
            sentry(q); t = int(n[-1]) * math.pi / 4; c, s = math.cos(t), math.sin(t)
            for m in q.V: q.V[m] = [np.stack([v[:, 0] * c - v[:, 1] * s, v[:, 0] * s + v[:, 1] * c, v[:, 2]], -1) for v in q.V[m]]
            hw, lo, hi, p = 1.15, .75, 1.02, SP
        else: piece(q, n, R); hw, lo, hi = PIECES[n]; p = PP
        q.flush(); T.light(False); g = K.mesh('ground', [[-30, -30, 0], [40, -30, 0], [40, 40, 0], [-30, 40, 0]], [[0, 1, 2, 3]], skin('ground', '#77746c' if 'sentry' in n else '#4a4a48', .95), soft=False); g.is_shadow_catcher = True
        w, h = round(2 * hw * p), round((lo + hi) * p); T.snap(w, h, 2 * hw, (0, (hi - lo) / 2), 32, 2, .5 if n.startswith('sentry') else 0).save(f'{out}/{n}.png')
        json.dump({'p': p, 'fl': [hw * p, hi * p]}, open(f'{out}/{n}.json', 'w')); print(n, w, h, flush=True)


def install(out, art):
    import numpy as np
    from PIL import Image
    dst, idx, total = os.path.join(art, 'town'), {}, 0
    for n in NAMES:
        f = n if n.startswith('sentry') else 'st-' + n; im = Image.open(f'{out}/{n}.png'); m = json.load(open(f'{out}/{n}.json'))
        if n not in GROUNDS:                   # the catcher's faint film goes, its shadows as deep as the buildings'
            a = np.asarray(im).astype(float); dark = a[..., :3].max(-1) < 14; al = a[..., 3] / 255; a[..., 3] = np.where(dark, np.clip((al - .12) / .62, 0, 1) * .5, al) * 255; im = Image.fromarray(a.round().astype(np.uint8), 'RGBA')
        im.save(f'{dst}/{f}.webp', 'WEBP', quality=82, method=6, alpha_quality=90); total += os.path.getsize(f'{dst}/{f}.webp')
        if n == 'lamp' or n.startswith('sentry'):  # its own lights alone (visor, strip, aerial): the game lays them over it in the dark
            a = np.asarray(im).astype(float); r_, g_, b_ = a[..., 0], a[..., 1], a[..., 2]; k = np.clip(np.maximum((b_ - r_ - 60) / 60, (r_ - g_ - 70) / 60), 0, 1); a[..., 3] *= k
            Image.fromarray(a.round().astype(np.uint8), 'RGBA').save(f'{dst}/{f}-g.webp', 'WEBP', quality=80, method=6, alpha_quality=90); total += os.path.getsize(f'{dst}/{f}-g.webp')
        idx[f] = {'p': m['p'], 'size': list(im.size), **({'fl': [round(v, 1) for v in m['fl']]} if 'fl' in m else {})}
    js = "// Passenger Town's streets and roof sentry (renderer/blend/town_street.py; made by it, do not edit): px a tile, size, and each piece's own\n// spot on the ground in its pixels. Loaded only for a Passenger Town map (js/city.js).\nwindow.TOWN_STREET = " + json.dumps(idx, separators=(',', ':')).replace('},"', '},\n"') + ';\n'
    open(f'{dst}/street-art.js', 'w').write(js); print(f'{len(idx)} pictures, {total / 1024:.0f} KB')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'render': render(a[1], a[2:])
    else: install(a[1], a[2] if len(a) > 2 else os.path.join(HERE, '..', '..', 'art'))
