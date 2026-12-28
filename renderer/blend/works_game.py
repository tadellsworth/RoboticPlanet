"""The game's pieces of works.py's picks (Dec 28 2026): bridges in Steel And Timber (B), track in Dark And Lit (C), pipes and the loot crate in Pale Concrete (A).

    python works_game.py <outDir> list                      every piece's name
    python works_game.py <outDir> <name> ... [px=256]       render these (PNG)
    python works_game.py <outDir> all <k>/<n>               render the k-th of n shares, skipping what is there
    python works_game.py <outDir> install                   write the WebP into ../../art

One unit is one tile, the tile's middle at 0,0, x east, y north, z up. Every piece runs on past its tile's edge, so light and shade carry over from tile
to tile, and what repeats (planks, posts, truss, ties, bands, feet) repeats once a tile. Bridges, pipes: the buildings' 57 degrees, the ground kept square
(town.py flush), so z up shows as 0.545 z north. Track: straight down. Each turn is a picture of its own: the light stays top left."""
import math
import os
import sys
import time
import bpy
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import town as T  # noqa: E402
import works as Wk  # noqa: E402
from town import skin, lamp, K, TAU  # noqa: E402
DUST = Wk.DUST
UP = math.cos(math.radians(57))     # a unit of height on the picture
WIDE = dict(bridge=.36, skybridge=.36, railbridge=.40)   # half a deck
DEEP = dict(bridge=.30, skybridge=.62, railbridge=.34)   # its truss
ARMS = dict(n=(0, 1), e=(1, 0), s=(0, -1), w=(-1, 0))
JOINTS = ['ne', 'es', 'sw', 'nw', 'nes', 'esw', 'nsw', 'new', 'nesw']


class Piece(Wk.Work):
    """Work with a turn (quarter turns clockwise) and a shift laid on everything added."""
    q, off = 0, (0, 0)

    def add(s, m, V, F, col=None):
        V = np.array(V, float)
        for _ in range(s.q % 4): V = np.stack([V[:, 1], -V[:, 0], V[:, 2]], -1)
        super().add(m, V + [*s.off, 0], F, col)

    def spot(s, P, L): d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return lambda t: (np.array([np.interp(t, d, P[:, i]) for i in (0, 1)]), np.array([np.interp(t, d, L[:, i]) for i in (0, 1)]))


def new(seed=5):
    s = Piece(seed); Wk.common(s, 'b')
    for i, c in enumerate(('#6b5238', '#75593c', '#5f4a34', '#7d6244')): s.m[f'plank{i}'] = skin(f'plank{i}', c, .9, tone=.32, grime=.5, edge=.25, dust=('#6f6552', .3))
    s.m['asphalt'] = skin('asphalt', '#121317', .92, tone=.12, grime=.35, dust=('#2c2a27', .12))
    s.m['strip'] = skin('strip', '#c3ccd1', .35, .3, edge=.2, grime=.2); s.m['red2'] = s.m.get('red2') or skin('red2', '#a8322a', .5)
    return s


# ------------------------------------------------------------------------------------------------- bridges
def arc(c, r, out, ext=.25):
    """The edge of a deck round the corner c (+-.5, +-.5), r from it, and straight on for `ext` at both ends. Points, outward normals, the arc's length."""
    c = np.array(c, float); g = np.sign(c); t = np.linspace(0, math.pi / 2, 40); d = np.stack([-g[0] * np.cos(t), -g[1] * np.sin(t)], -1); P = c + r * d; N = d if out else -d
    a, b = P[0] + [0, g[1] * ext], P[-1] + [g[0] * ext, 0]; return np.concatenate([[a], P, [b]]), np.concatenate([[N[0]], N, [N[-1]]]), r * math.pi / 2


def edges(arms, W):
    """Every open edge of a deck with these arms."""
    E, n = [], len(arms); two = n == 2 and arms not in ('ew', 'ns')
    for a, b in ('ne', 'es', 'sw', 'nw'):
        if a in arms and b in arms:
            c = np.array(ARMS[a]) * .5 + np.array(ARMS[b]) * .5; E.append(arc(c, .5 - W, False))
            if two: E.append(arc(c, .5 + W, True))
    if not two:
        for a, (x, y) in ARMS.items():
            if a not in arms: u = np.array([y, -x], float); m = np.array([x, y], float) * W; t = np.linspace(-.75, .75, 13)[:, None]; E.append((m + u * t, np.tile([float(x), float(y)], (13, 1)), None))
    return E


def edge(s, P, N, L, deep):
    """What stands and hangs along an edge: a yellow kerb and railing, a riveted truss below."""
    at = s.spot(P, N); full = 1.5 if L is None else L + .5
    if L is None: posts, nodes = np.arange(.125, 1.5, .25), np.arange(0, 1.51, .25)
    else: k = max(1, round(L / .25)); j = 2 * max(1, round(L / .5)); posts = [.125, *(.25 + L * (np.arange(k) + .5) / k), full - .125]; nodes = [0, *(.25 + L * np.arange(j + 1) / j), full]
    s.ribbon('yellow', P, N, -.018, .036, .03, .05); hi = .11 if deep[1] else .14
    at3 = lambda t, o, z: (*(at(t)[0] + at(t)[1] * o), z)
    for t in posts: s.rod('yellow', at3(t, -.018, 0), at3(t, -.018, hi), .010, 6)
    run = np.linspace(0, full, 7 if L is None else 34)
    for z in (hi * .52, hi): [s.rod('yellow', at3(a, -.018, z), at3(b, -.018, z), .0085, 6) for a, b in zip(run[:-1], run[1:])]
    h1, h0 = -.075, -deep[0]
    for z in (h0, h1): [s.beam('rust', at3(a, -.02, z), at3(b, -.02, z), .05, .05, .05) for a, b in zip(run[:-1], run[1:])]
    for i, t in enumerate(nodes):
        s.beam('rust', at3(t, -.02, h0), at3(t + 1e-4, -.02, h1), .03, .03, .03) if 0 else s.rod('rust', at3(t, -.02, h0), at3(t, -.02, h1), .016, 8)
        if i < len(nodes) - 1: s.rod('rust2', at3(t, -.02, h0 if i % 2 else h1), at3(nodes[i + 1], -.02, h1 if i % 2 else h0), .014, 8)


def plank(s, Q, m=None):
    Q = Wk.sorted_ccw(Q); s.prism(m or f'plank{int(s.R.integers(4))}', Q, -.045, s.rnd(-.004, 0), .006); c = Q.mean(0); s.prism('black', c + (Q - c) * 1.06, -.06, -.02)


def paved(s, arms, W, ramp=None):
    """A road deck: asphalt in one sheet (the owner, Dec 28 2026: road bridges in asphalt, not planks), a narrow steel joint at the tile's edge. `ramp`: its half toward the land in steel plate."""
    r = .5 - W; two = len(arms) == 2 and arms not in ('ew', 'ns'); ns = 'e' not in arms and 'w' not in arms; lay = lambda Q, m='asphalt': s.prism(m, Wk.sorted_ccw(Q) if len(Q) == 4 else Q, -.06, 0, 0)
    if two:
        c = np.array(ARMS[arms[0]]) * .5 + np.array(ARMS[arms[1]]) * .5; sg = np.sign(c); k = np.linspace(0, math.pi / 2, 25); D = lambda t: np.array([-sg[0] * math.cos(t), -sg[1] * math.sin(t)])
        for a, b in zip(k[:-1], k[1:]): lay([c + D(a) * (.5 + W), c + D(b) * (.5 + W), c + D(b) * r, c + D(a) * r])
        lay([(-W, sg[1] * .5), (W, sg[1] * .5), (W, sg[1] * .75), (-W, sg[1] * .75)]); lay([(sg[0] * .5, -W), (sg[0] * .75, -W), (sg[0] * .75, W), (sg[0] * .5, W)])
    elif ramp:
        for t0, t1 in ((-.75, -.02), (-.02, .75)):
            m = ramp((t0 + t1) / 2, 0) if not ns else ramp(0, (t0 + t1) / 2); lay([(t0, -W), (t1, -W), (t1, W), (t0, W)] if not ns else [(-W, t0), (W, t0), (W, t1), (-W, t1)], m or 'asphalt')
    else:
        if not ns: lo, hi = -.75 if 'w' in arms else -W, .75 if 'e' in arms else W; lay([(lo, -W), (hi, -W), (hi, W), (lo, W)])
        for d, sy in (('n', 1), ('s', -1)):
            if d not in arms: continue
            X = lambda y, side: W if side not in arms or y >= .5 else .5 - math.sqrt(max(0, r * r - (.5 - y) ** 2)); e = [0, .75] if ns else [*np.linspace(W, .5, 13), .75]
            for y0, y1 in zip(e[:-1], e[1:]): lay([(-X(y0, 'w'), sy * y0), (X(y0, 'e'), sy * y0), (X(y1, 'e'), sy * y1), (-X(y1, 'w'), sy * y1)])
    for a in arms:  # the joints
        x, y = np.array(ARMS[a]) * .5; s.box('iron', x - (.007 if x else W - .03), x + (.007 if x else W - .03), y - (.007 if y else W - .03), y + (.007 if y else W - .03), 0, .003)


def deck(s, arms, W, ramp=None):
    p, g = 1 / 16, .004; r = .5 - W; two = len(arms) == 2 and arms not in ('ew', 'ns')
    if two:
        a, b = arms if arms != 'ew' else 'ew'; c = np.array(ARMS[a]) * .5 + np.array(ARMS[b]) * .5; sg = np.sign(c); n = 13; k = np.linspace(0, math.pi / 2, n + 1); D = lambda t: np.array([-sg[0] * math.cos(t), -sg[1] * math.sin(t)]); e = g / .5
        for i in range(n): plank(s, [c + D(k[i] + e) * (.5 + W), c + D(k[i + 1] - e) * (.5 + W), c + D(k[i + 1] - e) * r, c + D(k[i] + e) * r])
        for q in range(4):  # (on into the next tiles)
            o = .5 + q * p; y0, y1 = o + g, o + p - g; plank(s, [(-W, sg[1] * y0), (W, sg[1] * y0), (W, sg[1] * y1), (-W, sg[1] * y1)]); plank(s, [(sg[0] * y0, -W), (sg[0] * y1, -W), (sg[0] * y1, W), (sg[0] * y0, W)])
        return
    ns = 'e' not in arms and 'w' not in arms
    if not ns:  # planks across the east-west way, from arm to arm
        lo, hi = -.75 if 'w' in arms else -W, .75 if 'e' in arms else W
        for i in range(-12, 12):
            x0, x1 = max(lo, i * p + g), min(hi, (i + 1) * p - g)
            if x1 - x0 > .01: plank(s, [(x0, -W), (x1, -W), (x1, W), (x0, W)], ramp and ramp(i * p + p / 2, 0))
    for d, sy in (('n', 1), ('s', -1)):  # and across the north-south way, out to the corners' curves
        if d not in arms: continue
        X = lambda y, side: W if side not in arms or y >= .5 else .5 - math.sqrt(max(0, r * r - (.5 - y) ** 2)); lo = 0 if ns else W; e = [lo] + [i * p for i in range(1, 13) if i * p > lo + .012]
        for y0, y1 in zip(e[:-1], e[1:]): y0, y1 = y0 + g, y1 - g; plank(s, [(-X(y0, 'w'), sy * y0), (X(y0, 'e'), sy * y0), (X(y1, 'e'), sy * y1), (-X(y1, 'w'), sy * y1)], ramp and ramp(0, sy * (y0 + y1) / 2))


def lane(s, arms):
    """The middle's yellow dashes."""
    two = len(arms) == 2 and arms not in ('ew', 'ns')
    def dash(p, t): t = np.array(t); v = np.array([-t[1], t[0]]) * .011; s.prism('yellow', Wk.sorted_ccw([p - t * .06 - v, p + t * .06 - v, p + t * .06 + v, p - t * .06 + v]), 0, .004)
    if arms in ('ew', 'ns'): u = np.array([1., 0]) if arms == 'ew' else np.array([0, 1.]); [dash(u * k, u) for k in np.arange(-.5, .51, .25)]
    elif two: c = np.array(ARMS[arms[0]]) * .5 + np.array(ARMS[arms[1]]) * .5; g = np.sign(c); [dash(c + .5 * np.array([-g[0] * math.cos(t), -g[1] * math.sin(t)]), np.array([g[0] * math.sin(t), -g[1] * math.cos(t)])) for t in np.linspace(0, math.pi / 2, 4)]
    else: [dash(np.array(ARMS[a]) * .5, np.array(ARMS[a], float)) for a in arms]


def landing(s, style, side, W):
    """The abutment where a deck comes down on land: a concrete block, a joint, iron posts with red lamps. Laid out for the west side, then turned."""
    s.q = dict(w=0, n=1, e=2, s=3)[side]; b = W + .07
    s.prism('conc', [(-.8, -b - .02), (-.42, -b - .02), (-.24, -b), (-.24, b), (-.42, b + .02), (-.8, b + .02)], -.5, .012, .02)
    if style != 'railbridge': s.prism('asphalt', [(-.8, -.40), (-.5, -.40), (-.31, -W + .03), (-.31, W - .03), (-.5, .40), (-.8, .40)], .0, .016); [s.box('yellow', x - .05, x + .05, -.011, .011, .016, .019) for x in (-.5, -.37)]
    s.box('iron', -.31, -.24, -W + .02, W - .02, .0, .020); [s.box('black', -.30 + k * .02, -.293 + k * .02, -W + .03, W - .03, .02, .022) for k in range(3)]
    for e in (-1, 1): s.slab('iron', -.33, -.21, e * (W + .01) - .055, e * (W + .01) + .055, -.1, .20, .02, .015); s.chevrons(-.32, -.22, e * (W + .01) - .045, e * (W + .01) + .045, .2, 3); s.ball('hot', (-.27, e * (W + .01), .225), .026, 12); s.beam('yellow', (-.33, e * (W + .012), .10), (-.8, e * (W + .012), .10), .03, .03, .03); [s.rod('yellow', (x, e * (W + .012), 0), (x, e * (W + .012), .1), .012, 6) for x in (-.5, -.42)]
    s.q = 0


def bridge(style, piece):
    s = new(5); W = WIDE[style]; deep = (DEEP[style], style == 'railbridge')
    side = piece[-1] if piece[:3] in ('end', 'ram') else None; arms = piece[2:] if piece[:2] == 'j-' else ('ew' if side in 'ew' else 'ns') if side else piece; ramp = None
    if piece.startswith('ramp'):  # its half toward the land in ribbed steel plate, running down
        v = ARMS[side]; ramp = lambda x, y: 'iron2' if x * v[0] + y * v[1] > -.02 else None
        s.q = dict(w=0, n=1, e=2, s=3)[side]; [s.box('yellow' if k % 4 == 0 else 'steel', -.03 - k * .03125, -.022 - k * .03125, -W + .05, W - .05, -.002, .007) for k in range(8)]; s.q = 0
    (deck if style == 'railbridge' else paved)(s, arms, W, ramp); E = edges(arms, W); [edge(s, *e, deep) for e in E]
    if style != 'railbridge' and not ramp: lane(s, arms)
    for x in np.arange(-.75, .76, .25):  # cross beams under the deck
        if arms == 'ew' or 's' not in arms and 'e' in arms and 'w' in arms: s.rod('rust', (x, -W, -DEEP[style]), (x, W, -DEEP[style]), .02, 6)
    if side: landing(s, style, side, W)
    return s


def pier(style, high):
    """Under an east-west deck: a steel trestle on a concrete footing, in water, or far down on the ground."""
    s = new(8); W = WIDE[style]; h = -DEEP[style] + .03; f = -(1.93 - W - .06) / UP if high else -.62; X = (.10, .20) if high else (.12, .16)
    if high: s.slab('conc', -.27, .27, -W - .10, W + .10, f, f + .12, .05, .03)
    else:
        s.slab('conc', -.23, .23, -W - .13, W + .13, f, f + .16, .06, .03); s.box('yellow', -.12, .12, -W - .134, -W - .129, f + .06, f + .10)
        for r, w in ((.012, .016), (.05, .007)): P = np.array([(x * (1 + r / .3), y * (1 + r / .5)) for x, y in ((-.23, -W - .07), (-.17, -W - .13), (.17, -W - .13), (.23, -W - .07), (.23, W + .07), (.17, W + .13), (-.17, W + .13), (-.23, W + .07), (-.23, -W - .07))]); L = np.linspace(0, 8, 97); P = np.stack([np.interp(L, range(9), P[:, i]) for i in (0, 1)], -1) + s.R.normal(size=(97, 2)) * .004; [s.rod('white', (*a, f), (*b, f), w * .5, 5) for a, b in zip(P[:-1], P[1:])]
    for y in (-W + .02, W - .02):
        for e in (-1, 1): s.beam('rust', (e * X[0], y, h), (e * X[1], y, f + .1), .07, .08, .07)
        n = 7 if high else 1; w = lambda k: X[0] + (X[1] - X[0]) * k; z = lambda k: h + (f + .12 - h) * k
        for k in range(n): a, b = k / n, (k + 1) / n; s.rod('rust2', (-w(a), y, z(a)), (w(b), y, z(b)), .018, 8); s.rod('rust2', (w(a), y, z(a)), (-w(b), y, z(b)), .018, 8); s.beam('rust', (-w(b), y, z(b)), (w(b), y, z(b)), .04, .04, .04) if high else 0
    s.beam('rust', (-.2, -W + .02, h), (.2, -W + .02, h), .07, .07, .07)
    return s


def tower(ns, lit=False):
    """A suspension tower standing astride the deck: its legs north and south of it (or east and west)."""
    s = new(9); W = WIDE['skybridge'] + .045; H = 1.70; s.q = 1 if ns else 0
    for e in (-1, 1):
        y = e * W
        for dx, dy in ((-.05, -.035), (.05, -.035), (-.05, .035), (.05, .035)): s.rod('rust', (dx * 1.5, y + dy, -.2), (dx, y + dy, H), .018, 8)
        for k in range(8): z = -.1 + k * .22; [s.rod('rust2', (-.06 * a, y + dy, z), (.06 * a, y + dy, z + .2), .011, 6) for a, dy in ((1, -.035), (-1, .035), (-1, -.035))]
        s.slab('iron', -.10, .10, y - .06, y + .06, -.1, .10, .03, .02); s.slab('iron', -.085, .085, y - .06, y + .06, H, H + .07, .03, .02); s.cyl('yellow', 0, y, .05, H + .07, H + .10, 20); s.ball('hot' if lit else 'red2', (0, y, H + .13), .034, 14)
    for z in (H - .12, 1.12): s.beam('rust', (0, -W, z), (0, W, z), .10, .10, .12); s.chevrons(-.045, .045, -W + .08, W - .08, z + .062, 9)
    s.q = 0; return s


def abut(side):
    """A Viaduct's tile on the cliff top, its span leaving toward `side`."""
    s = new(6); W = .36; s.q = dict(w=0, n=1, e=2, s=3)[side]
    s.prism('conc', [(-.2, -.47), (.44, -.47), (.47, -.44), (.47, .44), (.44, .47), (-.2, .47)], -.1, .02, .02); [s.box('conc', -.8, -.2, *sorted((e * W, e * .47)), -.1, .02) for e in (-1, 1)]; s.box('asphalt', -.18, .8, -W, W, .0, .026)
    s.box('asphalt', -.8, -.18, -W, W, -.06, .0)
    s.box('iron', -.21, -.16, -W, W, .0, .034); [s.box('yellow', x - .06, x + .06, -.011, .011, .026, .03) for x in (0, .25, .5)]; [s.box('yellow', x - .06, x + .06, -.011, .011, .002, .006) for x in (-.5, -.27)]
    for e in (-1, 1):
        s.box('yellow', -.8, .44, *sorted((e * W, e * (W + .035))), 0, .06); [s.rod('yellow', (x, e * (W + .018), 0), (x, e * (W + .018), .14), .010, 6) for x in np.arange(-.625, .4, .25)]; [s.rod('yellow', (-.8, e * (W + .018), z), (.40, e * (W + .018), z), .0085, 6) for z in (.08, .14)]
        s.slab('iron', .34, .46, e * .415 - .05, e * .415 + .05, 0, .2, .02, .015); s.chevrons(.35, .45, e * .415 - .04, e * .415 + .04, .2, 3); s.rod('iron', (-.3, e * .44, 0), (-.3, e * .44, .34), .014, 8); s.beam('iron', (-.3, e * .44, .34), (-.3, e * .30, .36), .025, .02, .02); s.box('lamp', -.33, -.27, *sorted((e * .28, e * .34)), .345, .35)
    s.q = 0; return s


# ------------------------------------------------------------------------------------------------- track
G, C, HALF = .17, .27, .30     # a rail's, a curb's line and the bed's edge from the middle


def bend(c): P, N, L = arc(c, .5, True); return P, N


def rail(piece, q):
    s = new(7); s.q = q; X = np.linspace(-.75, .75, 61); st = lambda P: (np.array(P, float), None); left = lambda P: (lambda t: np.stack([-t[:, 1], t[:, 0]], -1) / np.linalg.norm(t, axis=1, keepdims=True))(np.gradient(P, axis=0))
    ew = np.stack([X, X * 0], -1); fine = lambda c: (lambda P: np.concatenate([np.linspace(P[0], P[1], 12)[:-1], P[1:-1], np.linspace(P[-2], P[-1], 12)[1:]]))(bend(c)[0])
    ws, es = fine((-.5, -.5)), fine((.5, -.5)); real, ghost = [ew], []
    if piece == 'curve': real = [ws]
    elif piece == 'tee': real, ghost = [ew, ws], [es]
    elif piece == 'cross': real, ghost = [ew, ew[:, ::-1]], [ws, es, fine((.5, .5)), fine((-.5, .5))]
    elif piece == 'end': real = [np.stack([np.linspace(-.75, .40, 47), np.zeros(47)], -1)]
    elif piece == 'diag': t = np.linspace(-1.1, 1.1, 90)[:, None] / 2; real = [np.array([-.25, -.25]) + np.array([1, -1.]) / math.sqrt(2) * t]
    every = real + ghost; away = lambda p, P: np.sqrt(((P - p) ** 2).sum(1).min())
    def cut(m, P, N, o, w, z, h, keep):
        """A ribbon only where keep(point) holds."""
        ok = np.array([keep(p) for p in P + N * o]); i = 0
        while i < len(P):
            if not ok[i]: i += 1; continue
            j = i
            while j + 1 < len(P) and ok[j + 1]: j += 1
            if j - i > 1: s.ribbon(m, P[i:j + 1], N[i:j + 1], o, w, z, h)
            i = j + 1
    for i, P in enumerate(every):
        N = left(P); e = i * .0006; other = [Q for Q in every if Q is not P]
        s.ribbon('stone', P, N, 0, .665, .006 + e, .006); s.ribbon('iron', P, N, 0, 2 * HALF, .035 + e, .035); s.ribbon('iron2', P, N, 0, .24, .041 + e, .02)
        for o in (-C, C):
            f = lambda p: all(away(p, Q) > .262 for Q in other)
            f = (lambda p, f=f: f(p) and not (piece == 'level' and abs(p[0]) < .345)); cut('pale', P, N, o, .05, .075 + e, .06, f); cut('strip', P, N, o, .015, .080 + e, .006, f)
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; at = s.spot(P, N)
        arcs = piece == 'curve'; T0 = np.arange(.125, L[-1], .25) if not arcs else np.r_[.125, .25 + (L[-1] - .5) * (np.arange(3) + .5) / 3, L[-1] - .125]
        if piece == 'diag': T0 = 1.1 / 2 + np.arange(-2.5, 3) * .7071 / 3
        if i == 0 and piece in ('straight', 'curve', 'end', 'diag', 'tee', 'level'):
            for t in T0: p, n = at(t); u = np.array([n[1], -n[0]]); s.prism('dark', Wk.sorted_ccw([p + n * a + u * b for a in (-.115, .115) for b in (-.008, .008)]), .035, .044)
        caps = [.25, .75, 1.25] if not arcs else [.25, L[-1] / 2, L[-1] - .25]
        if piece == 'diag': caps = [.55 - .35355, .55, .55 + .35355]
        for t in caps:
            p, n = at(min(t, L[-1])); u = np.array([n[1], -n[0]])
            for o in (-C, C):
                if all(away(p + n * o, Q) > .262 for Q in other) and not (piece == 'level' and abs(p[0]) < .345): s.prism('dark', Wk.sorted_ccw([p + n * (o + a) + u * b for a in (-.03, .03) for b in (-.014, .014)]), .03, .088, .004)
    for i, P in enumerate(real):
        N = left(P); e = i * .0007; other = [Q for Q in real if Q is not P]; cross = lambda p: all(abs(away(p, Q) - G) > .045 for Q in other); stop = .14 if piece == 'end' else 9
        for o in (-G, G): s.ribbon('black', P, N, o, .075, .044 + e, .012); s.ribbon('dark', P, N, o, .05, .056 + e, .012); s.ribbon('steel', P, N, o, .026, .074 + e, .03)
        gap = (lambda p: cross(p) and p[0] < stop and not (piece == 'level' and abs(p[0]) < .33)); cut('dark', P, N, 0, .055, .050 + e, .012, gap); cut('strip', P, N, 0, .026, .060 + e, .012, gap)
    if piece == 'end':
        s.slab('iron2', .36, .47, -.31, .31, 0, .17, .03, .02); s.chevrons(.375, .455, -.28, .28, .17, 6); [s.beam('yellow', (.18, o, .08), (.37, o, .13), .05, .05, .05) for o in (-G, G)]; [s.cyl('hot', .415, y, .026, .172, .19, 16) for y in (-.25, .25)]; s.cyl('iron', .14, 0, .03, .04, .068, 16)
    if piece == 'level':
        for y0, y1 in ((-.40, -.20), (-.14, .14), (.20, .40)):
            s.slab('iron2', -.33, .33, y0, y1, 0, .072, .012, .008)
            for x in np.arange(-.30, .31, .05): s.box('iron', x - .006, x + .006, y0 + .015, y1 - .015, .072, .077)
        for e in (-1, 1): s.box('white', -.32, .32, *sorted((e * .43, e * .465)), .004, .012); s.box('yellow', -.33, .33, *sorted((e * .385, e * .40)), .072, .079); [s.box('steel', x - .014, x + .014, -.40, .40, .0, .078) for x in (-.335, .335)]
        for o in (-G, G): s.box('steel', -.34, .34, o - .013, o + .013, .05, .0785)
    s.q = 0; return s


def barrier(how):
    """A level crossing's two barrier posts (north-west and south-east): 'up', 'down', or their lamps alone."""
    s = new(4)
    for k, (x, y) in enumerate(((-.39, .385), (.39, -.385))):
        d = 1 if k == 0 else -1; s.slab('iron', x - .05, x + .05, y - .04, y + .04, 0, .05, .015, .01); s.cyl('white', x, y, .024, .05, .26, 16); s.box('dark', x - .055, x + .055, y - .022, y + .022, .26, .31)
        for a in (-.03, .03): s.cyl('hot' if how == 'lights' else 'red2', x + a, y, .017, .31, .32, 16)
        s.slab('iron2', x - d * .075 - .025, x - d * .075 + .025, y - .03, y + .03, .1, .17, .01, .01)
        for i in range(7): m = ('red2', 'white')[i % 2]; a, b = i * .055, (i + 1) * .055; f = (lambda t: (x + d * (.05 + t), y, .20)) if how != 'up' else (lambda t: (x + d * (.03 + t * .30), y - d * t * .05, .2 + t * .95)); s.beam(m, f(a), f(b), .032, .032, .02)
    return s


# ------------------------------------------------------------------------------------------------- pipes
PR, PH, LIFT = .085, .16, .30


def pipe(piece, q):
    """straight, corner (west and south), tee (no north), cross, end (from the west), raised (up over a road and down), raised-a (up in the west, on in
    the east), raised-m (high all along). A raised one up and down looks the same from both ends but for its light, so raised-b is raised-a turned twice."""
    s = new(9); s.q = q; s.off = (0, -PH * UP); r, h, H = PR, PH, PH + LIFT; far = .95

    def run(P):
        """One smooth tube, its corners rounded."""
        P = [np.array(p, float) for p in P]; Q = [P[0]]; e = .115; n = 32
        for a, p, b in zip(P[:-2], P[1:-1], P[2:]): u, v = (a - p) / np.linalg.norm(a - p), (b - p) / np.linalg.norm(b - p); c = p + (u + v) * e; Q += [c - v * e * math.cos(t) - u * e * math.sin(t) for t in np.linspace(0, math.pi / 2, 14)]
        Q = np.array(Q + [P[-1]]); t = np.gradient(Q, axis=0); t[0], t[-1] = Q[1] - Q[0], Q[-1] - Q[-2]; t /= np.linalg.norm(t, axis=1, keepdims=True); k = np.arange(n + 1) / n * TAU; R = []
        flat2 = abs(Q[:, 2].max() - Q[:, 2].min()) < 1e-6; side = np.array([0, 0, 1.]) if flat2 else np.array([-t[0][1], t[0][0], 0.])
        for q, d in zip(Q, t): w = np.cross(d, side); R.append(q + r * (np.cos(k)[:, None] * side + np.sin(k)[:, None] * w))
        s.sheet('pale', np.array(R))

    def bands(u, a, b, z):
        u = np.array([*u, 0.]); 
        for k in np.arange(-.75, .76, .5):
            if a - 1e-6 <= k <= b + 1e-6: c = u * k + [0, 0, z]; s.rod('orange', c - u * .032, c + u * .032, r * 1.06, 28)

    def foot(x, y, u, z=PH):
        v = np.array([-u[1], u[0]]) * .15; s.beam('conc', (x - v[0], y - v[1], .035), (x + v[0], y + v[1], .035), .10, .10, .07)
        if z > PH: [s.rod('steel', (x + d * v[0], y + d * v[1], 0), (x + d * v[0], y + d * v[1], z), .018, 8) for d in (-1, 1)]; s.beam('iron', (x - v[0] * 1.15, y - v[1] * 1.15, z - r - .01), (x + v[0] * 1.15, y + v[1] * 1.15, z - r - .01), .06, .06, .05); s.rod('iron', (x - v[0], y - v[1], .08), (x + v[0], y + v[1], z - r - .05), .010, 6)
    W, E_, S_, N_ = (-far, 0, h), (far, 0, h), (0, -far, h), (0, far, h); ex, ey = (1, 0), (0, 1)
    if piece == 'straight': run([W, E_]); bands(ex, -1, 1, h); [foot(x, 0, ex) for x in (-.5, 0, .5)]
    elif piece == 'corner': run([W, (0, 0, h), S_]); bands(ex, -1, -.2, h); bands(ey, -1, -.2, h); foot(-.5, 0, ex); foot(0, -.5, ey); s.slab('conc', -.13, .13, -.13, .13, 0, .06, .03, .01); [s.rod('orange', a, b, r * 1.07, 28) for a, b in (((-.125, 0, h), (-.10, 0, h)), ((0, -.125, h), (0, -.10, h)))]
    elif piece in ('tee', 'cross'):
        run([W, E_]); run([(0, 0, h), S_]); bands(ex, -1, 1, h); bands(ey, -1, -.2, h); foot(-.5, 0, ex); foot(.5, 0, ex); foot(0, -.5, ey)
        if piece == 'cross': run([(0, 0, h), N_]); bands(ey, .2, 1, h); foot(0, .5, ey)
        s.lathe('pale', 0, 0, [(.15, .02), (.16, h + .06), (.11, h + .13), (0, h + .14)], 40); s.ring('orange', 0, 0, .158, .170, h, .035); s.cyl('iron', 0, 0, .045, h + .13, h + .165, 20); s.bolts('steel', [(.075 * math.cos(a), .075 * math.sin(a), h + .135) for a in np.arange(6) / 6 * TAU], .010, .01)
    elif piece == 'end': run([W, (.02, 0, h)]); bands(ex, -1, -.2, h); foot(-.5, 0, ex); s.rod('orange', (.0, 0, h), (.055, 0, h), r * 1.4, 28); s.rod('iron', (.055, 0, h), (.07, 0, h), r * .9, 24); s.slab('conc', -.14, .06, -.16, .16, 0, .06, .02, .01)
    elif piece == 'raised-m': run([(-far, 0, H), (far, 0, H)]); bands(ex, -1, 1, H); [foot(x, 0, ex, H) for x in (-.5, .5)]
    else:
        a, b = -.42, .42; both = piece == 'raised'; run([W, (a, 0, h), (a, 0, H)] + ([(b, 0, H), (b, 0, h), E_] if both else [(far, 0, H)])); bands(ex, -.3, .3 if both else 1, H)
        for x in ((a, b) if both else (a,)): s.slab('conc', x - .12, x + .12, -.16, .16, 0, .06, .02, .01); s.lathe('orange', x, 0, [(r * 1.08, h + .10), (r * 1.08, h + .15)], 28); s.rod('iron', (x, -.13, .03), (x, -.13, .26), .012, 6); s.rod('iron', (x, .13, .03), (x, .13, .26), .012, 6)
        if not both: foot(.5, 0, ex, H)
    s.q, s.off = 0, (0, 0); return s


# ------------------------------------------------------------------------------------------------- the loot crate
def crate():
    """crates() 'a' for one, its lid pale: the game paints it the good's color through the mask."""
    s = new(11); s.m['strip'] = skin('strip', '#d8d8d4', .5, .1, dust=DUST, edge=.6); w, d, h = .42, .36, .48; b = lambda m, a0, a1, b0, b1, z0, z1: s.box(m, a0, a1, b0, b1, z0, z1)
    s.slab('pale', -w, w, -d, d, .03, h, .09, .03); s.slab('iron', -w - .012, w + .012, -d - .012, d + .012, h * .62, h * .70, .09, 0); s.slab('strip', -w + .05, w - .05, -d + .05, d - .05, h, h + .05, .08, .03)
    for a in (-.25, .25): b('iron', a - .05, a + .05, -d - .03, -d + .02, h * .5, h * .82); b('steel', a - .025, a + .025, -d - .04, -d - .03, h * .54, h * .74); b('iron', a - .03, a + .03, -d + .02, d - .02, h + .03, h + .062)
    for e in (-1, 1): s.path('dark', [(e * w, -.12, h * .4), (e * (w + .06), -.12, h * .4), (e * (w + .06), .12, h * .4), (e * w, .12, h * .4)], .018, 8)
    for a in (-w + .09, w - .09): [b('dark', a - .06, a + .06, c - .05, c + .05, 0, .04) for c in (-d + .08, d - .08)]
    b('white', -.1, .1, -d - .002, -d, h * .16, h * .4); s.ring('white', 0, 0, .09, .12, h + .05, .003)
    return s


# ------------------------------------------------------------------------------------------------- pictures
def names():
    """Every picture: name -> (maker, degrees, tiles wide and high, the picture's middle, pixels a tile, ground takes shadow, extra pictures)."""
    D = {}
    for st in ('bridge', 'skybridge', 'railbridge'):
        for p in ['ew', 'ns'] + [f'{k}-{a}' for k in ('end', 'ramp') for a in 'wens'] + ['j-' + a for a in JOINTS]:
            D[f'bridges/{st}-{p}'] = (lambda st=st, p=p: bridge(st, p), 57, (1, 1.5), (0, -.25), 1, False, 'under')
    for n, st, hi in (('bridge-pier', 'bridge', 0), ('skybridge-pier', 'skybridge', 1), ('railbridge-pier', 'railbridge', 0), ('railbridge-pier-high', 'railbridge', 1)): D['bridges/' + n] = (lambda st=st, hi=hi: pier(st, hi), 57, (1, 2), (0, -1), 1, False, '')
    for n, ns in (('skybridge-tower', 0), ('skybridge-tower-ns', 1)): D['bridges/' + n] = (lambda ns=ns: tower(ns), 57, (1, 2), (0, .5), 1, False, 'lamp')
    for a in 'wens': D[f'bridges/viaduct-abut-{a}'] = (lambda a=a: abut(a), 57, (1, 1), (0, 0), 1, False, '')
    for p, n in (('straight', 2), ('curve', 4), ('tee', 4), ('cross', 1), ('end', 4), ('level-crossing', 2), ('diag', 4)):
        for q in range(n): D[f'rail/rail-{p}-{q}'] = (lambda p=p, q=q: rail(p.split('-')[0], q), 90, (1, 1), (0, 0), 1, False, 'strip' + (' glow' if p == 'end' else ''))
    for k in ('up', 'down'): D['rail/rail-barrier-' + k] = (lambda k=k: barrier(k), 90, (1, 1), (0, 0), 1, True, 'on' if k == 'down' else '')
    for p, n in (('straight', 2), ('corner', 4), ('tee', 4), ('cross', 1), ('end', 4), ('raised', 2), ('raised-m', 2), ('raised-a', 4)):
        for q in range(n): D[f'pipes/pipe-{p}-{q}'] = (lambda p=p, q=q: pipe(p, q), 57, (1, 1.25 if 'raised' in p else 1), (0, .125 if 'raised' in p else 0), 1, True, '')
    D['effects/loot-crate'] = (crate, 70, (1.72, 1.72), (0, .07), 1 / 1.72, True, 'team')
    return D


def flat(only):
    """Only the material `only` left, white; the rest black."""
    def e(n, v): m = K.Mat(n); q = m.n('ShaderNodeEmission') if 0 else m.n('Emission'); q.inputs[0].default_value = (v, v, v, 1); m.l(q.outputs[0], m.out.inputs[0]); return m.m
    a, b = e('w', 1), e('k', 0)
    for o in bpy.data.objects:
        if o.type == 'MESH': o['was'] = o.get('was') or next((m.name.split('.')[0] for m in o.data.materials if m), ''); hit = o['was'] == only; o.data.materials.clear(); o.data.materials.append(a if hit else b)


def render(out, name, px=256, samples=12):
    make, deg, (w, h), at, scale, shade, extra = names()[name]; K.clean(); T.LEAN = math.radians(deg); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); t = time.time(); f = f'{out}/{name}'; os.makedirs(os.path.dirname(f), exist_ok=True)
    s = make(); s.flush(); T.light(False); p = round(px * scale); W, H = round(w * p), round(h * p)
    if shade: bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0)); ground = bpy.context.object; ground.is_shadow_catcher = True
    im = np.asarray(T.snap(W, H, w, at, samples, 2, .10)).astype(float)
    if shade: im[..., 3] = np.clip((im[..., 3] - 26) * 255 / 229, 0, 255)     # (the open ground's own faint shade is no part of it)
    P = lambda a: Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8), 'RGBA')
    if extra == 'under':
        P(im[:p]).save(f + '.png'); arms = name.split('-j-')[-1] if '-j-' in name else name.rsplit('-', 1)[-1]
        if '-j-' in name and 's' not in arms or name.endswith(('-ew', '-w', '-e')): P(im[p:]).save(f + '-under.png')
    else: P(im).save(f + '.png')
    def mask(only, n, over=4):
        flat(only)
        if 'Plane' in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects['Plane'], do_unlink=True)
        for o in bpy.data.lights: o.energy = 0
        bpy.context.scene.world = None
        return np.clip(T.snap(n, round(n * h / w), w, at, 4, over, 0, raw=True)[..., 0], 0, 1).reshape(round(n * h / w), over, n, over).mean((1, 3))
    white = lambda a, c=(255, 255, 255): P(np.dstack([np.full(a.shape, float(v)) for v in c] + [a * 255]))
    halo = lambda a, k: np.clip(a + ndimage.gaussian_filter(a, 1.6 * k) * .9 + ndimage.gaussian_filter(a, 4. * k) * .7, 0, 1)
    if 'glow' in extra: white(halo(mask('hot', 64), 1), (255, 176, 74)).save(f + '-glow.png')
    if 'strip' in extra or extra == 'team': white(mask('strip', W)).save(f + ('-team.png' if extra == 'team' else '-strip.png'))
    if extra in ('lamp', 'on'):
        K.clean(); (tower(name.endswith('ns'), True) if extra == 'lamp' else barrier('lights')).flush(); shade = False; white(halo(mask('hot', W), W / 90), (255, 84, 58)).save(f'{out}/bridges/{name[8:]}-lamp.png' if extra == 'lamp' else f'{out}/rail/rail-lights-on.png')
    print(name, round(time.time() - t, 1), 's', flush=True)


def install(out):
    art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art'); n = k = 0
    for r, _, fs in os.walk(out):
        for f in sorted(fs):
            if not f.endswith('.png'): continue
            im = Image.open(os.path.join(r, f)); d = os.path.join(art, os.path.relpath(r, out), f[:-4] + '.webp'); im.save(d, 'WEBP', quality=86, method=6, lossless=f.endswith(('-strip.png', '-team.png'))); n += 1; k += os.path.getsize(d)
    print(n, 'pictures', k // 1024, 'KB')


if __name__ == '__main__':
    out, a = sys.argv[1], sys.argv[2:]; px = next((int(x[3:]) for x in a if x.startswith('px=')), 256); a = [x for x in a if not x.startswith('px=')]
    if a == ['list']: print('\n'.join(names()))
    elif a == ['install']: install(out)
    elif a[0] == 'all':
        i, n = map(int, a[1].split('/'))
        for x in list(names())[i::n]:
            if not os.path.exists(f'{out}/{x}.png'): render(out, x, px)
    else: [render(out, x, px) for x in a]
