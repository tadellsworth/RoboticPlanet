"""The last of the redraw (Dec 27 2026), three looks each for the owner to pick from: the Walking Factory, road and rail bridges, rail track, pipes, loot crates.

    python works.py <outDir> <walker|road|rail|track|pipes|crate>-<a|b|c> ... [quick]

Built with town.py's builder (boxes, rods and lathes gathered into one mesh a material), units a tile, x right, y up the map, z up. The factory and the
track are seen straight down as the game draws them, the crates from 70 degrees, the rest from the buildings' 57."""
import math
import os
import sys
import time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import town as T  # noqa: E402
from town import skin, lamp, pane, clear, K, TAU  # noqa: E402
DUST = ('#6f6552', .55)


class Work(T.Lot):
    def __init__(s, seed=1):
        super().__init__('c', 1, 1, seed)

    def prism(s, m, P, z0, z1, chamfer=0.):
        """An upright slab of a convex outline (anticlockwise), its top edge cut back by `chamfer`."""
        P = np.asarray(P, float); n = len(P); c = P.mean(0); d = np.linalg.norm(P - c, axis=1, keepdims=True); I = c + (P - c) * (1 - chamfer * 1.3 / d)
        L = [(P, z0), (P, z1 - chamfer * .8), (I, z1)] if chamfer else [(P, z0), (P, z1)]; V = np.concatenate([np.c_[p, np.full(n, z)] for p, z in L]); F = []
        for k in range(len(L) - 1):
            for i in range(n): a, b = k * n + i, k * n + (i + 1) % n; F += [[a, b, b + n], [a, b + n, a + n]]
        o = (len(L) - 1) * n; F += [[o, o + i, o + i + 1] for i in range(1, n - 1)]; s.add(m, V, F)

    def slab(s, m, x0, x1, y0, y1, z0, z1, cut=.1, ch=.02):
        s.prism(m, [(x0 + cut, y0), (x1 - cut, y0), (x1, y0 + cut), (x1, y1 - cut), (x1 - cut, y1), (x0 + cut, y1), (x0, y1 - cut), (x0, y0 + cut)], z0, z1, ch)

    def beam(s, m, a, b, w0, w1, h0, h1=None, ch=.25):
        """A box-section arm from a to b, w wide and h deep at each end, its top edges cut."""
        a, b = np.asarray(a, float), np.asarray(b, float); h1 = h0 if h1 is None else h1; t = b - a; t /= np.linalg.norm(t); v = np.cross([0, 0, 1.], t); v /= np.linalg.norm(v); u = np.cross(t, v); V = []
        for p, w, h in ((a, w0, h0), (b, w1, h1)): V += [p + v * w / 2 * i + u * h / 2 * j for i, j in ((-1, -1), (1, -1), (1, 1 - 2 * ch), (1 - 2 * ch, 1), (-1 + 2 * ch, 1), (-1, 1 - 2 * ch))]
        F = [[i, (i + 1) % 6, (i + 1) % 6 + 6] for i in range(6)] + [[i, (i + 1) % 6 + 6, i + 6] for i in range(6)] + [[0, i + 1, i] for i in range(1, 5)] + [[6, 6 + i, 7 + i] for i in range(1, 5)]; s.add(m, V, F)

    def bolts(s, m, P, r=.012, h=.008):
        for x, y, z in P: s.cyl(m, x, y, r, z, z + h, 8)

    def ring(s, m, x, y, r0, r1, z, h=.004, n=64): s.lathe(m, x, y, [(r0, z), (r0, z + h), (r1, z + h), (r1, z)], n)

    def chevrons(s, x0, x1, y0, y1, z, n, m='yellow', back='black'):
        s.box(back, x0, x1, y0, y1, z, z + .003)
        for i in range(n):
            if x1 - x0 > y1 - y0: w = (x1 - x0) / n; a = x0 + i * w; k = min(w * .5, y1 - y0); s.quad(m, (a, y0, z + .005), (a + w * .5, y0, z + .005), (min(x1, a + w * .5 + k * .8), y1, z + .005), (min(x1, a + k * .8), y1, z + .005))
            else: w = (y1 - y0) / n; a = y0 + i * w; k = min(w * .5, x1 - x0); s.quad(m, (x0, a, z + .005), (x1, min(y1, a + k * .8), z + .005), (x1, min(y1, a + w * .5 + k * .8), z + .005), (x0, a + w * .5, z + .005))

    # ---- lines on the ground
    def ribbon(s, m, P, N, o, w, z, h=0.):
        """A strip along a line (points P, their left normals N), its middle o to the left, w wide, h thick up to z."""
        A, B = P + N * (o - w / 2), P + N * (o + w / 2); c = lambda Q, k: np.c_[Q, np.full(len(Q), k)]
        s.sheet(m, np.stack([c(B, z - h), c(B, z), c(A, z), c(A, z - h)] if h else [c(B, z), c(A, z)], 1)[::-1])


def line(*pts, r=.5, step=.02):
    """A track's middle: corners rounded to radius r. Points and left normals."""
    P = [np.array(pts[0], float)]; pts = [np.array(p, float) for p in pts]
    for i in range(1, len(pts)):
        a, b = P[-1], pts[i]
        if i < len(pts) - 1: d = (b - a) / np.linalg.norm(b - a); e = (pts[i + 1] - b) / np.linalg.norm(pts[i + 1] - b); p, q = b - d * r, b + e * r
        else: p = q = b
        n = max(1, int(np.linalg.norm(p - a) / step)); P += [a + (p - a) * k / n for k in range(1, n + 1)]
        if q is not p:
            c = p + e * r; P += [c - e * r * math.cos(t) + d * r * math.sin(t) for t in np.linspace(0, math.pi / 2, 40)[1:]]
    P = np.array(P); t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); return P, np.stack([-t[:, 1], t[:, 0]], -1)


def common(s, look):
    s.m |= dict(yellow=skin('yellow', '#d29a2c', .5, .1, edge=.7, dust=DUST), black=skin('black', '#17191a', .6), steel=skin('steel', '#8b9092', .35, .85, edge=.5, dust=('#7a7264', .3)), rubber=skin('rubber', '#1d1e1f', .9),
                iron=skin('iron', '#3b4247', .5, .55, edge=.8, dust=DUST), iron2=skin('iron2', '#565d60', .5, .5, edge=.8, seams=(.42, .42), dust=DUST), pale=skin('pale', '#c4beb0', .55, edge=.4, dust=DUST), pale2=skin('pale2', '#a7a69c', .6, seams=(.5, .5), dust=DUST),
                navy=skin('navy', '#2c4258', .5, .1, edge=.5, dust=('#4a5560', .35)), orange=skin('orange', '#c8622a', .5, edge=.5, dust=DUST), rust=skin('rust', '#7d452b', .85, .25, tone=.3, dust=DUST), rust2=skin('rust2', '#99593a', .85, .2, tone=.3),
                conc=skin('conc', '#8f8b81', .85, seams=(.5, .5), dust=DUST), conc2=skin('conc2', '#6d6b66', .85, seams=(.25, .25), dust=DUST), timber=skin('timber', '#6b5238', .9, seams=(.9, .05), tone=.3), asphalt=skin('asphalt', '#3b3c3e', .95, tone=.12, dust=('#5f594c', .3)),
                stone=skin('stone', '#77706a', .95, tone=.4, bump=.02, grain=2.4), white=skin('white', '#cfcbc0', .6, dust=DUST), dark=skin('dark', '#1f2224', .6, .3), hot=lamp('hot', '#ff8a2e', 5.), glowy=lamp('glowy', '#ffc66a', 3.), team=lamp('team', '#3fa9ff', 1.7), lamp=lamp('lampy', '#fff0cc', 4.))


def earth(col='#6f6552', col2=None):
    return skin('earth', col, .97, tone=.3, grime=.8, bump=.012, dust=('#7d7560', .5))


# ------------------------------------------------------------------------------------------------- the Walking Factory
def walker(look):
    """Facing right, straight down: hull 5.4 x 3.4, an open deck in its middle, the works at the back, the bay and its chute in front, six legs."""
    s = Work(3); common(s, look); s.m['earth'] = earth(); L = look
    body, top, trim, mark = {'a': ('iron', 'iron2', 'steel', 'yellow'), 'b': ('navy', 'pale', 'pale2', 'orange'), 'c': ('dark', 'rust', 'rust2', 'yellow')}[L]
    s.m['tread'] = skin('tread', {'a': '#4b4f50', 'b': '#8d8a80', 'c': '#54483d'}[L], .6, .4, seams=(.32, .32), dust=DUST, edge=.5)
    z = .9
    # legs: hip, thigh, knee, shin, foot
    for side in (-1, 1):
        for i, (u, sw) in enumerate(((1.85, .32), (0., -.12), (-1.85, -.34))):
            sw = sw * (1 if side > 0 else -1) * .6 + u * .10; hip = np.array([u, side * 1.55, z]); knee = np.array([u + sw * .35, side * 2.45, z + .75]); foot = np.array([u + sw, side * 3.3, .12]); d = side
            if L == 'a':
                s.slab(body, u - .42, u + .42, *sorted((d * 1.35, d * 1.95)), z - .3, z + .16, .1, .05); s.cyl(mark, u, d * 1.72, .22, z + .16, z + .22, 32); s.cyl('steel', u, d * 1.72, .13, z + .22, z + .27, 24)
                s.beam('iron2', hip, knee, .36, .28, .30, .24); 
                for o in (-.23, .23): s.rod('steel', hip + [o, 0, .08], hip + (knee - hip) * .8 + [o * .8, 0, .12], .035, 12); s.rod(body, hip + [o, 0, .08], hip + (knee - hip) * .42 + [o * .9, 0, .1], .06, 12)
                s.beam(mark, hip + (knee - hip) * .30 + [0, 0, .12], hip + (knee - hip) * .78 + [0, 0, .10], .20, .16, .1)
                s.beam(body, knee, foot + [0, 0, .25], .26, .17, .24); s.rod('steel', knee + [.13, 0, .05], foot + [.09, 0, .3], .03, 10)
                s.rod(mark, knee - [.22, 0, 0], knee + [.22, 0, 0], .17, 24); s.rod('steel', knee - [.25, 0, 0], knee + [.25, 0, 0], .08, 16)
                a = np.arange(8) / 8 * TAU + .39; s.prism('dark', [(foot[0] + .34 * math.cos(k), foot[1] + .34 * math.sin(k)) for k in a], 0, .13, .06); s.lathe(body, foot[0], foot[1], [(.2, .13), (.16, .26), (0, .3)], 24)
                for k in range(4): e = k * 1.571 + .785; s.beam(mark, (foot[0] + .18 * math.cos(e), foot[1] + .18 * math.sin(e), .13), (foot[0] + .33 * math.cos(e), foot[1] + .33 * math.sin(e), .09), .09, .06, .05)
            elif L == 'b':
                s.lathe(body, u, d * 1.72, [(.34, z - .2), (.34, z + .06), (.26, z + .18), (0, z + .22)], 40); s.lathe(mark, u, d * 1.72, [(.12, z + .2), (.12, z + .235), (0, z + .24)], 24)
                mid = (hip + knee) / 2 + [0, 0, .12]; s.beam(top, hip + [0, d * .12, .1], mid, .24, .34, .2, .26, .32); s.beam(top, mid, knee, .34, .16, .26, .2, .32); s.beam(mark, mid - (knee - hip) * .10 + [0, 0, .11], mid + (knee - hip) * .12 + [0, 0, .10], .10, .08, .06)
                s.ball(body, knee, .16, 20); s.ball('steel', knee + [0, 0, .09], .09, 16); k2 = knee + (foot - knee) * .45 + [0, 0, .10]; s.beam(top, knee + (foot - knee) * .1, k2, .14, .22, .18, .18, .32); s.beam(top, k2, foot + [0, 0, .12], .22, .07, .18, .1, .32)
                for k in (-.9, 0, .9): e = math.atan2(d, 0) + k; s.beam(body, foot + [0, 0, .06], foot + [.3 * math.cos(e), .3 * math.sin(e), -.08], .11, .04, .1, .05)
                s.beam(body, foot + [0, 0, .06], foot + [0, -d * .2, -.08], .1, .05, .1, .05); s.ball(mark, foot + [0, 0, .08], .075, 14)
            else:
                s.box(body, u - .5, u + .5, *sorted((d * 1.3, d * 1.88)), z - .3, z + .05); s.rod('rust', (u - .55, d * 1.78, z), (u + .55, d * 1.78, z), .17, 20)
                for o in (-.2, .2): s.beam('rust2' if o > 0 else 'rust', hip + [o, d * .2, .05], knee + [o * .8, 0, 0], .13, .11, .26, .2); [s.rod('iron', hip + (knee - hip) * k + [-.2, 0, .1], hip + (knee - hip) * (k + .16) + [.2, 0, .1], .025, 8) for k in (.25, .45, .65)]
                s.path('black', [hip + [.33, 0, .1], hip + [.36, d * .4, .55], knee + [.24, -d * .15, .12]], .03, 8)
                s.rod(mark, knee - [.27, 0, 0], knee + [.27, 0, 0], .13, 20)
                for o in (-.12, .12): s.beam('iron', knee + [o, 0, 0], foot + [o * .8, 0, .25], .10, .09, .2)
                s.rod('steel', knee + [0, d * .05, 0], foot + [0, 0, .3], .05, 12); s.slab('dark', foot[0] - .38, foot[0] + .38, foot[1] - .25, foot[1] + .25, 0, .1, .1, .04); s.slab('rust', foot[0] - .2, foot[0] + .2, foot[1] - .16, foot[1] + .16, .1, .24, .06, .04)
                for o in (-.3, -.1, .1, .3): s.box('iron', foot[0] + o - .03, foot[0] + o + .03, foot[1] - .27, foot[1] + .27, .02, .12)
    # hull
    if L == 'b': s.prism(body, [(-2.5, -1.2), (-1.9, -1.62), (1.9, -1.62), (2.55, -1.05), (2.55, 1.05), (1.9, 1.62), (-1.9, 1.62), (-2.5, 1.2), (-2.72, 0)], z - .35, z + .02, .06)
    else: s.slab(body, -2.7, 2.55, -1.62, 1.62, z - .35, z + .02, .42 if L == 'a' else .18, .05)
    s.box('tread', -1.05, 1.55, -1.42, 1.42, z + .0, z + .045)
    dz = z + .045
    for e in (-1, 1):  # flanks: armor over the hips, the holder's band
        for k in range(4 if L != 'c' else 6):
            n = 4 if L != 'c' else 6; a = -2.25 + k * 4.35 / n; b = a + 4.35 / n - .04; h = z + (.12 if L != 'c' else .06 + .05 * (k % 2))
            if L == 'a': s.slab(top, a, b, *sorted((e * 1.44, e * 1.72)), z - .1, h, .05, .025); s.bolts('steel', [(x, e * 1.50, h) for x in (a + .09, b - .09)], .018)
            elif L == 'b': s.prism(top, sorted_ccw([(a, e * 1.42), (b, e * 1.42), (b - .08, e * 1.74), (a + .10, e * 1.74)]), z - .05, h + .05, .05)
            else: s.box('rust' if k % 3 else 'iron2', a, b, *sorted((e * 1.44, e * 1.70)), z - .1, h); s.bolts('iron', [(x, e * 1.5, h) for x in np.arange(a + .06, b, .14)], .014)
        s.box('team', -1.0, 1.5, *sorted((e * 1.415, e * 1.445)), dz, dz + .03)
        for x in np.arange(-1.0, 1.56, .32): s.rod(mark if L != 'b' else 'white', (x, e * 1.40, dz), (x, e * 1.40, dz + .16), .012)
        s.rod(mark if L != 'b' else 'white', (-1.0, e * 1.40, dz + .16), (1.5, e * 1.40, dz + .16), .013, 8)
    s.ring(mark, .25, 0, 1.06, 1.12, dz); s.ring('white', .25, 0, .80, .82, dz)
    for k in range(4): e = k * 1.571 + .785; s.cyl(mark, .25 + 1.09 * math.cos(e), 1.09 * math.sin(e), .06, dz, dz + .012, 20)
    for x, y in ((-.95, -1.32), (-.95, 1.32), (1.45, -1.32), (1.45, 1.32)): s.cyl('dark', x, y, .06, dz, dz + .1, 16); s.cyl('lamp', x, y, .035, dz + .1, dz + .106, 12)
    s.chevrons(-1.05, -.95, -1.38, 1.38, dz, 14)
    # the works at the back
    if L == 'a':
        s.slab(top, -2.62, -1.12, -1.38, 1.38, z, z + .34, .32, .05)
        for y in (-.02, .52): s.lathe(body, -2.2, y, [(.27, z + .3), (.27, z + .5), (.22, z + .55), (.22, z + 1.15), (.26, z + 1.15), (.26, z + 1.25), (.17, z + 1.25), (.17, z + .9)], 40); s.cyl('black', -2.2, y, .17, z + .9, z + .91); s.ring(mark, -2.2, y, .222, .235, z + 1.0, .06)
        s.lathe('iron', -1.52, .62, [(.36, z + .3), (.36, z + .62), (.42, z + .66), (.42, z + .74), (.31, z + .74), (.30, z + .60)], 48); s.cyl('hot', -1.52, .62, .30, z + .6, z + .61, 40); s.ring('steel', -1.52, .62, .33, .40, z + .74, .012)
        s.lathe('pale', -1.62, -.78, [(.33, z + .3), (.33, z + .7), (.28, z + .82), (.1, z + .9), (0, z + .9)], 40); s.ring('steel', -1.62, -.78, .325, .345, z + .5, .03); s.ring('orange', -1.62, -.78, .325, .345, z + .62, .03)
        s.path('rust2', [(-1.62, -.78, z + .92), (-1.62, -.2, z + .92), (-1.2, -.2, z + .92), (-1.2, -.2, z + .3)], .05, 14); s.path('steel', [(-2.2, -.75, z + .4), (-1.95, -.75, z + .5), (-1.9, -.78, z + .5)], .045, 12)
        for k in range(7): s.box('black', -2.45 + k * .075, -2.41 + k * .075, -1.1, -.55, z + .34, z + .346)
        s.fan(-2.2, 1.02, z + .34, .17, 7); s.box('hot', -1.18, -1.115, .45, .80, z + .12, z + .26)
        X, Y = -1.32, 1.18; s.cyl(mark, X, Y, .2, z + .34, z + .7, 28); s.box(mark, X - .22, X + .16, Y - .16, Y + .16, z + .7, z + .95); tip = np.array([.85, .28, z + 1.35]); base = np.array([X + .1, Y, z + .95])
        d = tip - base; v = np.array([-d[1], d[0], 0]) / np.hypot(d[0], d[1]) * .07
        for o in (-1, 1): s.rod(mark, base + v * o, tip + v * o * .5, .02, 8)
        for k in np.arange(0, 1, .08): j = 1 if int(round(k / .08)) % 2 else -1; f = lambda t: 1 - .5 * t; s.rod(mark, base + d * k + v * j * f(k), base + d * (k + .08) - v * j * f(k), .012, 6)
        s.rod('black', tip, tip - [0, 0, .8], .01, 6); s.box('steel', tip[0] - .07, tip[0] + .07, tip[1] - .05, tip[1] + .05, tip[2] - .1, tip[2] + .04); s.box('dark', X - .34, X - .2, Y - .13, Y + .13, z + .72, z + .92)
    elif L == 'b':
        for k, (r, h) in enumerate(((1.36, .16), (1.12, .30), (.86, .42))):  # a layered shell
            a = np.linspace(math.pi / 2, math.pi * 1.5, 17); P = [(-1.18 + r * 1.06 * math.cos(t), r * math.sin(t)) for t in a]; s.prism(top if k != 1 else 'pale2', P, z, z + h, .06)
        s.lathe('navy', -1.72, 0, [(.52, z + .4), (.52, z + .5), (.45, z + .56), (.36, z + .56), (.36, z + .5)], 56); s.cyl('hot', -1.72, 0, .36, z + .5, z + .505, 48)
        for k in range(6): e = k * TAU / 6; s.beam('steel', (-1.72 + .1 * math.cos(e), .1 * math.sin(e), z + .56), (-1.72 + .42 * math.cos(e), .42 * math.sin(e), z + .56), .05, .05, .04)
        s.cyl('orange', -1.72, 0, .12, z + .54, z + .6, 28)
        for y in (-.98, .98): s.lathe('pale', -1.62, y, [(.2, z + .2), (.2, z + .62), (.15, z + .7), (.1, z + .7), (.1, z + .55)], 32); s.cyl('black', -1.62, y, .1, z + .55, z + .56); s.ring('orange', -1.62, y, .2, .212, z + .5, .04)
        for y in (-.5, .5): s.box('glowy', -2.42, -2.18, y - .02, y + .02, z + .30, z + .315); s.path('steel', [(-1.35, y, z + .46), (-1.2, y, z + .46), (-1.2, y, z + .1)], .04, 12)
        for e in (-1, 1): s.beam('pale', (-1.0, e * 1.15, z + .1), (-.55, e * 1.15, z + .75), .13, .1, .12); s.beam('orange', (-.55, e * 1.15, z + .75), (.05, e * .78, z + .9), .09, .06, .09); s.ball('navy', (-.55, e * 1.15, z + .77), .09, 16); s.ball('steel', (.05, e * .78, z + .9), .06, 12)
    else:
        s.box('iron2', -2.62, -1.12, -1.36, 1.36, z, z + .22)
        for i, (x, y, w, d, h, m) in enumerate(((-2.5, -1.25, .62, .95, .62, 'rust'), (-1.82, -1.25, .6, .55, .42, 'iron2'), (-2.5, -.2, .5, .6, .85, 'rust2'), (-1.9, .75, .66, .5, .5, 'rust'))):
            s.box(m, x, x + w, y, y + d, z + .22, z + h); s.box('iron', x - .02, x + w + .02, y - .02, y + d + .02, z + h, z + h + .03)
            for k in np.arange(x + .06, x + w - .04, .1): s.box('iron2', k, k + .02, y, y + d, z + h + .03, z + h + .05)
        for x, y, r in ((-2.35, 1.05, .2), (-2.35, .62, .16), (-1.98, .25, .13)): s.lathe('rust', x, y, [(r, z + .2), (r * .9, z + 1.2), (r, z + 1.2), (r, z + 1.28), (r * .72, z + 1.28), (r * .72, z + 1.)], 28); s.cyl('black', x, y, r * .72, z + 1.0, z + 1.01); s.ring('yellow', x, y, r * .93, r * .97, z + 1.05, .07)
        s.box('iron', -1.75, -1.2, -.55, .35, z + .2, z + .5); s.box('hot', -1.68, -1.27, -.48, .28, z + .5, z + .505); [s.box('iron', -1.70, -1.25, y, y + .035, z + .505, z + .53) for y in np.arange(-.46, .28, .1)]
        for y, r, m in ((-1.28, .05, 'steel'), (-1.16, .035, 'yellow'), (1.28, .05, 'steel')): s.path(m, [(-2.4, y, z + .7), (-1.1, y, z + .7), (-1.1, y, z + .12), (1.5, y, z + .12)], r, 12)
        s.box('black', -1.16, .9, -1.30, -1.06, dz + .1, dz + .13); [s.box('iron2', x, x + .03, -1.32, -1.04, dz + .13, dz + .145) for x in np.arange(-1.1, .9, .11)]; [s.box('timber' if i % 2 else 'steel', x, x + .13, -1.25, -1.12, dz + .14, dz + .24) for i, x in enumerate(np.arange(-.9, .8, .36))]
    # the bay and its chute in front
    x0, x1, h = 1.62, 2.5, .34
    for y in (-.92, .80): (s.slab(top, x0, x1, y, y + .12, z, z + h, .02, .02) if L != 'c' else s.box('rust', x0, x1, y, y + .12, z, z + h))
    s.box(top if L != 'c' else 'iron2', x0, x0 + .1, -.92, .92, z, z + h); s.box('dark', x0 + .1, x1, -.8, .8, z + .02, z + .03)
    for y in np.linspace(-.72, .64, 6): s.box('glowy', x0 + .16, x1 - .06, y, y + .05, z + .03, z + .035)
    for y in (-.5, .5): s.box('steel', x0 + .1, x1, y - .03, y + .03, z + .035, z + .05)
    for x in (1.86, 2.28): s.beam('steel' if L != 'b' else 'pale', (x, -.9, z + h + .02), (x, .9, z + h + .02), .07, .07, .07)
    s.beam(mark, (1.98, -.35, z + h + .05), (2.16, .1, z + h - .02), .07, .05, .07); s.ball('steel', (2.16, .1, z + h), .05, 12); s.cyl(mark, 1.98, -.35, .09, z + h, z + h + .07, 20)
    s.box('team', x1 - .02, x1 + .03, -.86, .86, z + .06, z + .12)
    a, b = z - .02, .06; V = lambda y: [(x1, y, a), (3.55, y, b)]
    s.quad('tread', (x1, -.6, a), (3.55, -.6, b), (3.55, .6, b), (x1, .6, a))
    for e in (-1, 1): s.beam(mark if L != 'b' else 'white', (x1, e * .62, a + .03), (3.55, e * .62, b + .03), .06, .06, .1)
    for k in np.linspace(.08, .92, 9): x = x1 + (3.55 - x1) * k; w = a + (b - a) * k; s.box('iron', x, x + .02, -.58, .58, w, w + .02)
    for e in (-1, 1): s.rod('steel', (x1 - .1, e * .95, z + .1), (3.2, e * .66, a + (b - a) * .66), .025, 8)
    for y in ((-1.25, -1.0), (1.0, 1.25)): s.chevrons(1.7, 2.35, y[0], y[1], z + .02, 5)
    s.box('earth', -20, 20, -20, 20, -.03, 0.)
    return s, 88, (8.2, 7.6), (.3, 0), 100


def sorted_ccw(P):
    P = np.array(P, float); c = P.mean(0); return P[np.argsort(np.arctan2(P[:, 1] - c[1], P[:, 0] - c[0]))]


# ------------------------------------------------------------------------------------------------- bridges
def water(s):
    m = K.Mat('water'); p, n, b = m.n('BsdfPrincipled'), m.n('TexNoise'), m.n('Bump'); p.inputs['Base Color'].default_value, p.inputs['Roughness'].default_value = (.012, .05, .062, 1), .16
    n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, b.inputs['Distance'].default_value = 5., 4, .05; m.l(n.outputs[0], b.inputs['Height']); m.l(b.outputs[0], p.inputs['Normal']); m.l(p.outputs[0], m.out.inputs[0]); s.m['water'] = m.m
    s.box('water', -20, 30, -20, 20, -.62, -.55)
    for x0, x1, e in ((-20, .1, 1), (4.9, 30, -1)):
        s.box('earth', x0, x1, -20, 20, -.7, -.01); X = x1 if e > 0 else x0
        for _ in range(170): y = s.rnd(-2, 6); k = s.rnd(.05, .18); s.ball('stone', (X + e * s.rnd(-.05, .2) , y, s.rnd(-.6, -.1)), k, 7, .7)


def bridge(look, rail):
    """A span of three tiles between two banks, west to east, its ends on the land; road or rail on it."""
    s = Work(5); common(s, look); s.m['earth'] = earth(); L = look; y, W = 1.0, .33; x0, x1, z = -.4, 5.4, .06
    s.m['deck'] = skin('deck', {'a': '#8a867b', 'b': '#5b4a38', 'c': '#33383c'}[L], .85, seams=(.5, 4) if L != 'b' else (.055, 4), tone=.2, dust=('#6f6552', .35), edge=.5); water(s); P, N = line((x0, y), (x1, y))
    a, b = .5, 4.5; piers = (1.35, 2.5, 3.65)
    if L == 'a':  # pale concrete, arched
        s.box('conc', x0, x1, y - W, y + W, z - .10, z); t = np.linspace(0, 1, 15)
        for u, v in zip((.2,) + piers, piers + (4.8,)):
            for f in (y - W + .005, y + W - .05):
                Q = [(u + (v - u) * k, -.10 - .34 * (2 * k - 1) ** 2) for k in t]
                for (xa, za), (xb, zb) in zip(Q[:-1], Q[1:]): V = [[q, f + o, h] for o in (0, .045) for q, h in ((xa, za), (xb, zb), (xb, z - .06), (xa, z - .06))]; s.add('pale', V, [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1]])
        for x in piers: s.slab('conc', x - .11, x + .11, y - W + .02, y + W - .02, -.75, -.2, .05, .02); s.slab('pale', x - .16, x + .16, y - W - .05, y + W + .05, -.62, -.47, .07, .03)
        for e in (-1, 1): s.box('pale', x0, x1, *sorted((y + e * W, y + e * (W - .055))), z, z + .10); s.box('pale', x0, x1, *sorted((y + e * (W + .012), y + e * (W - .067))), z + .10, z + .122); [s.box('conc2', x, x + .012, *sorted((y + e * (W + .004), y + e * (W - .06))), z + .01, z + .123) for x in np.arange(x0, x1, .25)]
        for x in (a, b): s.slab('pale', x - .1, x + .1, y - W - .1, y - W + .07, -.3, z + .2, .03, .02); s.slab('pale', x - .1, x + .1, y + W - .07, y + W + .1, -.1, z + .2, .03, .02); s.box('orange', x - .03, x + .03, y - W + .06, y + W - .06, z, z + .006)
        for x in np.arange(1., 4.5, 1.): s.rod('iron', (x, y + W - .02, z + .1), (x, y + W - .02, z + .5), .011); s.box('lamp', x - .03, x + .03, y + W - .12, y + W - .02, z + .49, z + .5)
    elif L == 'b':  # riveted steel and timber
        s.box('deck', x0, x1, y - W + .02, y + W - .02, z - .05, z)
        for f in (y - W, y + W):
            h0, h1 = z - .36, z - .02
            for h in (h0, h1): s.box('rust', .3, 4.7, f - .025, f + .025, h - .025, h + .025)
            X = np.arange(.3, 4.71, .22)
            for i, x in enumerate(X):
                s.rod('rust', (x, f, h0), (x, f, h1), .014, 6)
                if i < len(X) - 1: s.rod('rust2', (x, f, h0 if i % 2 else h1), (X[i + 1], f, h1 if i % 2 else h0), .014, 6)
        for x in piers:
            for e in (-1, 1): s.beam('rust', (x, y + e * (W - .02), -.2), (x, y + e * (W + .08), -.8), .07, .09, .07); s.rod('rust2', (x, y - e * W, -.3), (x, y + e * W, -.6), .014, 6)
            s.box('conc', x - .17, x + .17, y - W - .16, y + W + .16, -.7, -.5)
        for e in (-1, 1):
            s.box('yellow', x0, x1, *sorted((y + e * W, y + e * (W - .03))), z, z + .03)
            for x in np.arange(x0 + .1, x1, .25): s.rod('yellow', (x, y + e * (W - .015), z), (x, y + e * (W - .015), z + .15), .009, 6)
            for h in (.08, .15): s.rod('yellow', (x0, y + e * (W - .015), z + h), (x1, y + e * (W - .015), z + h), .008, 6)
        for x in (a, b): s.box('conc', x - .12, x + .12, y - W - .1, y + W + .1, -.4, z - .055); [s.box('iron', x - .06, x + .06, y + e * W - .06, y + e * W + .06, z - .05, z + .24) for e in (-1, 1)]; [s.ball('hot', (x, y + e * W, z + .26), .025, 10) for e in (-1, 1)]
    else:  # a dark box girder, its edges lit
        s.prism('iron', sorted_ccw([(x0, y - W), (x1, y - W), (x1, y + W), (x0, y + W)]), z - .09, z - .003, 0); s.box('deck', x0, x1, y - W + .07, y + W - .07, z - .01, z)
        s.quad('iron2', (x0, y - W + .1, -.32), (x1, y - W + .1, -.32), (x1, y - W, z - .09), (x0, y - W, z - .09)); s.box('dark', x0, x1, y - W + .1, y + W - .1, -.32, z - .08)
        for e in (-1, 1):
            s.rod('pale', (x0, y + e * (W + .0), z + .045), (x1, y + e * (W + .0), z + .045), .042, 14); s.box('team', x0, x1, *sorted((y + e * (W - .052), y + e * (W - .066))), z, z + .022)
            for x in np.arange(x0, x1, .5): s.box('dark', x - .03, x + .03, y + e * W - .05, y + e * W + .05, z - .02, z + .093)
        for x in piers:
            for e in (-1, 1): s.beam('pale', (x, y - .02, -.34), (x + e * .20, y - W + .02, -.8), .12, .07, .12)
            s.box('iron', x - .14, x + .14, y - W + .06, y + W, -.40, -.3)
        for x in (a, b): s.slab('iron2', x - .14, x + .14, y - W - .1, y + W + .1, -.4, z - .012, .06, .02); [s.slab('pale', x - .07, x + .07, y + e * (W + .02) - .06, y + e * (W + .02) + .06, z, z + .16, .02, .02) for e in (-1, 1)]; [s.box('team', x - .05, x + .05, y + e * (W + .02) - .004, y + e * (W + .02) + .004, z + .16, z + .166) for e in (-1, 1)]
    if rail: track(s, L, P, N, z + .001, bed=False)
    else:
        if L == 'a': s.box('asphalt', x0, x1, y - .2, y + .2, z, z + .004)
        for x in np.arange(x0, x1, .25): s.box('white' if L != 'b' else 'yellow', x, x + .12, y - .008, y + .008, z + .004, z + .0065)
    if not rail:  # its road, on the land
        for q0, q1 in ((-20, x0 + .02), (x1 - .02, 30)): s.box('asphalt', q0, q1, y - .22, y + .22, -.02, .05)
    return s, 57, (5.8, 2.5), (2.5, .85), 170


# ------------------------------------------------------------------------------------------------- track
def track(s, L, P, N, z, bed=True, lift=0.):
    """Rail along a line: its bed, sleepers or plates, two rails and the power strip (white: the game gives it its owner's color)."""
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; at = lambda t: (np.array([np.interp(t, d, P[:, i]) for i in (0, 1)]), np.array([np.interp(t, d, N[:, i]) for i in (0, 1)])); z = z + lift

    def tie(m, t, o0, o1, w, h, z0=0.):
        p, n = at(t); u = np.array([n[1], -n[0]]); s.prism(m, sorted_ccw([p + n * o0 - u * w / 2, p + n * o1 - u * w / 2, p + n * o1 + u * w / 2, p + n * o0 + u * w / 2]), z + z0, z + z0 + h, .004)
    g = .135
    if L == 'a':  # pale slab track
        if bed: s.ribbon('stone', P, N, 0, .66, z + .008, .008); s.ribbon('conc', P, N, 0, .50, z + .03, .03)
        zz = .03 if bed else .0
        for o in (-g, g): s.ribbon('pale', P, N, o, .12, z + zz + .018, .02)
        for t in np.arange(.06, d[-1], .125): [tie('dark', t, o - .045, o + .045, .03, .008, zz + .018) for o in (-g, g)]
        if bed: [tie('conc2', t, -.25, .25, .012, .002, zz) for t in np.arange(.25, d[-1], .5)]; [s.ribbon('pale2', P, N, o, .035, z + .05, .04) for o in (-.245, .245)]
        r = zz + .05
    elif L == 'b':  # crushed stone and timber
        if bed:
            s.ribbon('stone', P, N, 0, .60, z + .02, .02); n = int(d[-1] * 420); R = s.R
            t, o, k = R.uniform(0, d[-1], n), R.uniform(-.33, .33, n), R.uniform(.008, .019, n)
            for i in range(n): p, q = at(t[i]); c = p + q * o[i]; h = z + .02 * (abs(o[i]) < .3) ; v = R.normal(size=(6, 3)) * .25 + [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; s.add(('stone', 'conc2', 'conc')[i % 3], v * k[i] + [*c, h], [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]])
        for t in np.arange(.05, d[-1], .105): tie('timber', t + s.rnd(-.004, .004), -.23 + s.rnd(-.01, .01), .23 + s.rnd(-.01, .01), .058, .035, .012)
        for t in np.arange(.05, d[-1], .105): [tie('rust', t, o - .03, o + .03, .035, .006, .047) for o in (-g, g)]
        r = .075
    else:  # a dark guideway
        if bed: s.ribbon('stone', P, N, 0, .68, z + .006, .006); s.ribbon('iron', P, N, 0, .56, z + .035, .035); s.ribbon('iron2', P, N, 0, .36, z + .04, .02); [s.ribbon('pale', P, N, o, .05, z + .075, .06) for o in (-.255, .255)]; [s.ribbon('team', P, N, o, .012, z + .079, .004) for o in (-.255, .255)]
        zz = .04 if bed else 0.; [tie('dark', t, -.21, .21, .02, .004, zz) for t in np.arange(.125, d[-1], .25)]
        if bed: [tie('dark', t, o - .028, o + .028, .03, .012, .07) for t in np.arange(.25, d[-1], .5) for o in (-.255, .255)]
        r = zz + .032
        for o in (-g, g): s.ribbon('black', P, N, o, .06, z + zz + .008, .008)
    for o in (-g, g): s.ribbon('rust' if L == 'b' else 'dark', P, N, o, .045, z + r - .018, .012); s.ribbon('steel', P, N, o, .024, z + r, .03)
    if L == 'b': s.ribbon('team', P, N, .20, .014, z + .075, .01); [tie('white', t, .185, .215, .02, .03, .04) for t in np.arange(.1, d[-1], .42)]
    else: s.ribbon('dark', P, N, 0, .05, z + r - .02, .02); s.ribbon('team', P, N, 0, .022, z + r - .012, .012)


def rails(look):
    s = Work(7); common(s, look); s.m['earth'] = earth(); L = look; s.box('earth', -20, 30, -20, 20, -.05, 0)
    s.box('asphalt', 3.75, 4.25, -20, 30, -.02, .006); [s.box('white', 3.99, 4.01, y, y + .12, .006, .008) for y in np.arange(-1, 5, .25) if abs(y + .06 - 1) > .35]
    track(s, L, *line((-1, 1), (5.45, 1)), 0); track(s, L, *line((1.5, 1), (2.5, 1), (2.5, 5)), 0, lift=.0015); track(s, L, *line((-1, 2.5), (1.0, 2.5), (1.0, 5)), 0)
    m, m2 = {'a': ('pale', 'orange'), 'b': ('timber', 'rust'), 'c': ('iron2', 'yellow')}[L]  # the buffer
    s.box(m, 5.45, 5.6, .68, 1.32, 0, .16); s.chevrons(5.46, 5.59, .7, 1.3, .16, 6, 'white' if L == 'a' else 'yellow', 'orange' if L == 'a' else 'black'); [s.beam(m2, (5.2, 1 + o, .07), (5.47, 1 + o, .13), .05, .05, .05) for o in (-.135, .135)]; [s.cyl('hot', 5.525, y, .025, .165, .18, 16) for y in (.74, 1.26)]
    t = {'a': 'conc', 'b': 'timber', 'c': 'iron2'}[L]; top = {'a': .078, 'b': .073, 'c': .07}[L]  # the level crossing
    for y0, y1 in ((.60, .835), (.90, 1.10), (1.165, 1.40)): s.box(t, 3.7, 4.3, y0, y1, 0, top)
    for x, y in ((3.6, .6), (4.4, 1.4)): s.cyl('white', x, y, .035, 0, .3, 16); e = 1 if x < 4 else -1; s.beam('white', (x, y, .3), (x + e * .12, y, .32), .03, .03, .02); s.box('dark', x - .05, x + .05, y - .02, y + .02, .3, .34); s.ball('red', (x - .03, y, .35), .018, 10); s.ball('red', (x + .03, y, .35), .018, 10)
    return s, 88, (5.9, 3.4), (2.85, 1.65), 160


# ------------------------------------------------------------------------------------------------- pipes
def pipes(look):
    s = Work(9); common(s, look); s.m['earth'] = earth(); L = look; s.box('earth', -20, 30, -20, 20, -.05, 0); s.box('asphalt', 3.2, 3.8, -20, 30, -.02, .006); [s.box('white', 3.49, 3.51, y, y + .14, .006, .008) for y in np.arange(-1, 5, .3)]
    r, h = {'a': (.085, .16), 'b': (.075, .14), 'c': (.055, .13)}[L]; m = {'a': 'pale', 'b': 'rust', 'c': 'iron2'}[L]; band = {'a': 'orange', 'b': 'iron', 'c': 'yellow'}[L]; offs = (0.,) if L != 'c' else (-.075, .075)

    def run(P):
        P = [np.array(p, float) for p in P]
        for o in offs:
            Q = []
            for i, p in enumerate(P):  # (a pair keeps side by side around a corner)
                d = [P[j + 1] - P[j] for j in (i - 1, i) if 0 <= j < len(P) - 1]; n = [np.array([-v[1], v[0], 0]) / (np.linalg.norm(v[:2]) or 1) for v in d if np.linalg.norm(v[:2]) > 1e-6]; Q.append(p + o * (sum(n) if len(n) > 1 and abs(np.dot(n[0], n[1])) < .5 else n[0] if n else np.array([0, 1., 0])))
            for a, b in zip(Q[:-1], Q[1:]): s.rod(m, a, b, r, 24)
            for q in Q[1:-1]: s.ball(m, q, r * (1.02 if L != 'b' else 1.2), 20)
        for a, b in zip(P[:-1], P[1:]):
            l = np.linalg.norm(b - a); t = (b - a) / l; v = np.array([-t[1], t[0], 0]); flat = abs(t[2]) < .3
            for k in np.arange(.25, l, .5):
                c = a + t * k
                for o in offs: s.rod(band, c + v * o - t * (.018 if L != 'a' else .03), c + v * o + t * (.018 if L != 'a' else .03), r * (1.28 if L == 'b' else 1.06), 24)
                if L == 'b': [s.rod('iron', c + (v * math.cos(e) + np.array([0, 0, 1.]) * math.sin(e)) * r * 1.12 - t * .03, c + (v * math.cos(e) + np.array([0, 0, 1.]) * math.sin(e)) * r * 1.12 + t * .03, .01, 6) for e in np.arange(8) / 8 * TAU]
                if L == 'c' and flat and k + .38 < l - .1: s.beam('team', c + t * .12 + [0, 0, .002], c + t * .38 + [0, 0, .002], .022, .022, r * 1.2)
            if flat:
                for k in np.arange(.5, l + .01, .5):
                    c = a + t * k; w = .15 if L != 'c' else .16; A, B = c - v * w, c + v * w; sm = {'a': 'conc', 'b': 'iron', 'c': 'dark'}[L]
                    s.beam(sm, (A[0], A[1], .035), (B[0], B[1], .035), .1 if L != 'b' else .07, .1 if L != 'b' else .07, .07)
                    if c[2] > h + .1: [s.rod('steel', (q[0], q[1], 0), (q[0], q[1], c[2]), .016, 8) for q in (A, B)]; s.beam('iron', (*A[:2], c[2] - r), (*B[:2], c[2] - r), .06, .06, .04)
    run([(-1, 1, h), (2.9, 1, h), (2.9, 1, h + .42), (4.1, 1, h + .42), (4.1, 1, h), (4.6, 1, h), (4.6, 2.2, h), (7, 2.2, h)]); run([(1.5, 1, h), (1.5, 5, h)]); run([(-1, 2.3, h), (.5, 2.3, h)])
    x, y = 1.5, 1.  # a tee, its valve
    if L == 'a': s.lathe('pale', x, y, [(.14, .02), (.15, h + .06), (.10, h + .13), (0, h + .14)], 32); s.ring('orange', x, y, .148, .158, h, .035)
    elif L == 'b': s.box('iron', x - .13, x + .13, y - .13, y + .13, .03, h + .09); s.cyl('steel', x, y, .02, h + .09, h + .2); a = np.linspace(0, TAU, 25); s.path('red2', [(x + .09 * math.cos(t), y + .09 * math.sin(t), h + .2) for t in a], .012, 6); [s.rod('red2', (x, y, h + .2), (x + .09 * math.cos(t), y + .09 * math.sin(t), h + .2), .008, 6) for t in (0, 2.09, 4.19)]
    else: s.slab('iron', x - .19, x + .19, y - .17, y + .17, 0, h + .08, .06, .03); s.box('team', x - .1, x + .1, y - .015, y + .015, h + .08, h + .085); [s.cyl('yellow', x + a, y + b, .018, h + .08, h + .09, 10) for a in (-.14, .14) for b in (-.11, .11)]
    x = .5; y = 2.3; s.rod('iron' if L != 'a' else 'orange', (x - .02, y, h), (x + .05, y, h), r * 1.4 if L != 'c' else .15, 24); s.box('conc', x - .1, x + .12, y - .17, y + .17, 0, .05)
    return s, 57, (5.9, 3.2), (2.7, 1.55), 160


# ------------------------------------------------------------------------------------------------- crates
def crates(look):
    s = Work(11); common(s, look); s.m['earth'] = earth(); L = look; s.box('earth', -20, 20, -20, 20, -.05, 0)
    for i, (x, y, col) in enumerate(((0, 0, '#c8783a'), (1.25, .05, '#58b7d8'), (2.5, 0, '#7bb35a'), (.62, 1.05, '#d8c04a'), (1.9, 1.1, '#a878d0'))):
        lid = f'lid{i}'; s.m[lid] = skin(lid, col, .5, .1, dust=DUST, edge=.6); lg = f'lg{i}'; s.m[lg] = lamp(lg, col, 2.6); w, d, h = .42, .36, .48; X = lambda a: x + a; b = lambda m, a0, a1, b0, b1, z0, z1: s.box(m, x + a0, x + a1, y + b0, y + b1, z0, z1)
        if L == 'a':  # a molded case
            s.slab('pale', x - w, x + w, y - d, y + d, .03, h, .09, .03); s.slab('iron', x - w - .012, x + w + .012, y - d - .012, y + d + .012, h * .62, h * .70, .09, 0); s.slab(lid, x - w + .05, x + w - .05, y - d + .05, y + d - .05, h, h + .05, .08, .03)
            for a in (-.25, .25): b('iron', a - .05, a + .05, -d - .03, d + .02, h * .5, h * .82); b('steel', a - .025, a + .025, -d - .04, -d - .03, h * .54, h * .74); b('iron', a - .03, a + .03, -d + .02, d - .02, h + .03, h + .062)
            for e in (-1, 1): s.path('dark', [(x + e * (w), y - .12, h * .4), (x + e * (w + .06), y - .12, h * .4), (x + e * (w + .06), y + .12, h * .4), (x + e * w, y + .12, h * .4)], .018, 8)
            for a in (-w + .09, w - .09): [b('dark', a - .06, a + .06, c - .05, c + .05, 0, .04) for c in (-d + .08, d - .08)]
            b('white', -.1, .1, -d - .002, -d, h * .16, h * .4); b(lid, -.08, .08, -d - .004, -d, h * .18, h * .26); s.ring('white', x, y, .09, .12, h + .05, .003)
        elif L == 'b':  # steel frame, planks and straps
            b('timber', -w + .02, w - .02, -d + .02, d - .02, .04, h - .02)
            for z in (.1, .2, .3): b('black', -w + .03, w - .03, -d + .014, -d + .02, z + .03, z + .036)
            for a in (-w, w - .06):
                for c in (-d, d - .06): b('iron', a, a + .06, c, c + .06, 0, h); s.bolts('steel', [(x + a + .03, y + c + .03, h + .02)], .016)
            for z in (.02, h - .05): [b('iron', -w, w, c, c + .05, z, z + .06) for c in (-d, d - .05)]; [b('iron', a, a + .05, -d, d, z, z + .06) for a in (-w, w - .05)]
            b(lid, -w + .05, w - .05, -d + .05, d - .05, h - .04, h + .004); [b('iron2', a, a + .02, -d + .05, d - .05, h + .004, h + .012) for a in np.linspace(-w + .1, w - .12, 6)]
            for a in (-.2, .2): b('yellow', a - .025, a + .025, -d - .008, d + .008, h + .012, h + .02); b('yellow', a - .025, a + .025, -d - .01, -d, 0, h + .02); b('steel', a - .035, a + .035, -d - .022, -d - .01, h * .5, h * .5 + .06)
            s.beam('iron', (x - w + .06, y - d - .004, .08), (x - .23, y - d - .004, h - .06), .03, .03, .02); s.beam('iron', (x + w - .06, y - d - .004, .08), (x + .23, y - d - .004, h - .06), .03, .03, .02)
        else:  # an armored pod, its edges lit
            O = lambda k: [(x + a * k, y + c * k * .88) for a, c in ((-.44, -.22), (-.26, -.42), (.26, -.42), (.44, -.22), (.44, .22), (.26, .42), (-.26, .42), (-.44, .22))]
            s.prism('dark', O(.92), 0, h, .0); s.prism('iron2', O(1.), .05, h * .42, .03); s.prism(lg, O(.955), h * .42, h * .50, 0); s.prism('iron2', O(1.), h * .52, h * .95, .06); s.prism(lid, O(.70), h * .9, h + .035, .03); s.prism('dark', O(.34), h, h + .05, .02); s.prism(lg, O(.18), h, h + .056, 0)
            for a, c in O(.93)[::1]: s.cyl('iron', a, c, .035, 0, h * .98, 12)
            for e in (-1, 1): s.beam('steel', (x + e * .3, y - .1, h + .02), (x + e * .3, y + .1, h + .02), .03, .03, .04)
            s.chevrons(x - .2, x + .2, y - .375, y - .372, .1, 1)
    return s, 70, (3.7, 2.35), (1.25, .62), 260


KIND = dict(walker=walker, road=lambda l: bridge(l, False), rail=lambda l: bridge(l, True), track=rails, pipes=pipes, crate=crates)
if __name__ == '__main__':
    out, names, quick = sys.argv[1], [a for a in sys.argv[2:] if a != 'quick'], 'quick' in sys.argv; os.makedirs(out, exist_ok=True)
    for name in names:
        t = time.time(); K.clean(); kind, look = name.rsplit('-', 1); T.LEAN = math.radians(88 if kind in ('walker', 'track') else 70 if kind == 'crate' else 57); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN)
        s, _, (w, h), at, ppt = KIND[kind](look); s.m['red2'] = s.m['pop2']; ppt = ppt * (.6 if quick else 1.25); s.flush(); T.light(False)
        T.snap(round(w * ppt), round(h * ppt), w, at, 12, 1 if quick else 2, .5).save(f'{out}/{name}.png'); print(name, round(time.time() - t, 1), 's', flush=True)
