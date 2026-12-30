"""The giant walking war robot, six looks to pick from. "e" is the Juggernaut, in the game: juggernaut_game.py makes its art.

    python stevedore.py <outDir> <a..f>-<hero|top> ... [quick]

  a "Gantry"     a harbor crane on four tall legs: two girders, the gun on the trolley where the hoist ran, Plate slung underneath in a box
  b "Ironclad"   a warship's hull on four straight legs: a prow, a bridge, a deck turret firing over it, gun ports down both sides
  c "Bullnose"   wide shoulders and a sloped shield of a face, a heavy gun on each shoulder, low at the back
  d "Ironclad, low" b brought down: a long, broad hull in two halves on six short legs. The owner's pick (Dec 30 2026: the middle one, more squat)
  e "Siege tank"   the low walker squared off and dark: slab sides hung with armor bricks, a flat wedge of a turret, square legs and feet
  f "Twin guns"    the low walker with a broader, lower turret and a gun down each side of the bridge, in slate blue

All walk on four legs or six: the owner wants an assault walker, not an upright mech (Dec 30 2026). The design is ours.
Sizes in tiles, facing +x, z up. hero: from the front quarter, standing on the ground. top: straight down, as the game draws its robots."""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import town as T  # noqa: E402
import kit as K  # noqa: E402
from kit import TAU  # noqa: E402
TEAM = '#27c4e8'
skin, lamp, pane = T.skin, T.lamp, T.pane


def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-9)


class Bot(T.Lot):
    def __init__(s, look):
        s.R = np.random.default_rng(ord(look)); s.V, s.F, s.C = {}, {}, {}
        d = ('#5b5346', .35)
        s.m = dict(paint=skin('paint', dict(a='#c98a1e', b='#8f958f', c='#6d7355', d='#8f958f', e='#34383b', f='#4d6070')[look], .55, .15, dust=d, edge=.9, tone=.2, streak=.6), paint2=skin('paint2', dict(a='#a56f17', b='#6d736f', c='#565b43', d='#6d736f', e='#26292c', f='#394855')[look], .6, .15, dust=d, edge=.8, streak=.6),
                   hull=skin('hull', '#454b50', .55, .5, dust=d, edge=.8, seams=(.23, .19)), dark=skin('dark', '#1d2023', .55, .5, edge=.5), steel=skin('steel', '#9a9d9e', .35, .85, dust=('#6b5b45', .3), edge=.5), gun=skin('gun', '#33383c', .42, .75, edge=.9),
                   plate=skin('plate', '#aebfca', .32, .75, edge=.7), team=skin('team', TEAM, .45, .05, edge=.7, dust=('#4a463c', .25)), haz=skin('haz', '#e0b022', .6, edge=.8), black=skin('black', '#17181a', .7), rubber=skin('rubber', '#101112', .9), wood=skin('wood', '#6f553a', .9),
                   glow=lamp('glow', TEAM, 6), warm=lamp('warm', '#ffc27a', 5), red=lamp('red', '#ff3a22', 5), glass=pane('glass', '#0b1216'))

    def lim(s, m, a, b, w0, d0, w1=None, d1=None, side=(0, 1, 0), cut=.28, over=0.):
        """A beam from a to b with cut corners: w across (along side), d the other way, tapering."""
        a, b = np.asarray(a, float), np.asarray(b, float); t = unit(b - a); a, b = a - t * over, b + t * over; w1, d1 = w1 or w0, d1 or d0; v = np.asarray(side, float); v = unit(v - t * v.dot(t)); u = np.cross(v, t); P = []
        for c, w, d in ((a, w0, d0), (b, w1, d1)):
            k = cut * min(w, d)
            P += [c + v * x + u * y for x, y in ((-w + k, -d), (w - k, -d), (w, -d + k), (w, d - k), (w - k, d), (-w + k, d), (-w, d - k), (-w, -d + k))]
        F = [t3 for i in range(8) for t3 in ((i, (i + 1) % 8, 8 + (i + 1) % 8), (i, 8 + (i + 1) % 8, 8 + i))] + [(8, 8 + i, 9 + i) for i in range(1, 7)] + [(0, i + 1, i) for i in range(1, 7)]
        s.add(m, P, F)

    def turn(s, m, a, b, prof, n=28):
        """Turned about the line from a toward b: prof of (radius, how far along)."""
        a = np.asarray(a, float); t = unit(np.asarray(b, float) - a); u = unit(np.cross(t, [0, 0, 1.] if abs(t[2]) < .9 else [1., 0, 0])); w = np.cross(t, u); k = np.arange(n) / n * TAU
        V = np.concatenate([a + t * z + r * (np.cos(k)[:, None] * u + np.sin(k)[:, None] * w) for r, z in prof]); F = K.quads(len(prof), n, True); s.add(m, V, np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]))

    def drum(s, m, c, ax, r, h, n=26, m2=None):
        c, ax = np.asarray(c, float), unit(ax); a, b = c - ax * h, c + ax * h; e = min(.018, r * .2); s.turn(m, a, b, [(0, 0), (r - e, 0), (r, e), (r, 2 * h - e), (r - e, 2 * h), (0, 2 * h)], n)
        if m2:
            for q, w in ((a, -ax), (b, ax)): s.turn(m2, q, q + w, [(0, .012), (r * .55, .012), (r * .55, 0)], n)
            for q, w in ((a, -ax), (b, ax)):
                u = unit(np.cross(ax, [.3, .2, 1])); v = np.cross(ax, u)
                for k in range(6): p = q + r * .77 * (math.cos(k * 1.047) * u + math.sin(k * 1.047) * v); s.turn('steel', p, p + w, [(0, .014), (r * .09, .014), (r * .09, 0)], 8)

    def ram(s, a, b, r=.022, part=.55):
        a, b = np.asarray(a, float), np.asarray(b, float); c = a + (b - a) * part; s.rod('dark', a, c, r, 12); s.rod('steel', c, b, r * .55, 12); s.ball('dark', a, r * 1.35, 10); s.ball('dark', b, r * 1.1, 10); s.turn('steel', c - unit(b - a) * .02, b, [(r * 1.12, 0), (r * 1.12, .02)], 14)

    def hose(s, *P, r=.011, m='rubber'):
        P = np.asarray(P, float); t = np.linspace(0, 1, 14)[:, None]
        if len(P) == 3: Q = (1 - t) ** 2 * P[0] + 2 * t * (1 - t) * P[1] + t * t * P[2]
        else: Q = (1 - t) ** 3 * P[0] + 3 * t * (1 - t) ** 2 * P[1] + 3 * t * t * (1 - t) * P[2] + t ** 3 * P[3]
        for a, b in zip(Q[:-1], Q[1:]): s.rod(m, a, b, r, 8)

    def stripes(s, x0, x1, y0, y1, z0, z1, axis=0, n=8):
        """Hazard stripes on a thin block."""
        s.box('black', x0, x1, y0, y1, z0, z1); L = (x1 - x0) if axis == 0 else (y1 - y0); e = .0025
        for k in range(n):
            a, b = k / n, (k + .5) / n
            if axis == 0: s.box('haz', x0 + a * L, x0 + b * L, y0 - e, y1 + e, z0 - e, z1 + e)
            else: s.box('haz', x0 - e, x1 + e, y0 + a * L, y0 + b * L, z0 - e, z1 + e)

    def rail(s, P, h=.07):
        for a, b in zip(P[:-1], P[1:]):
            a, b = np.asarray(a, float), np.asarray(b, float); n = max(1, round(np.linalg.norm(b - a) / .12))
            for z in (h, h * .55): s.rod('haz', a + [0, 0, z], b + [0, 0, z], .0042, 6)
            for k in range(n + 1): p = a + (b - a) * k / n; s.rod('haz', p, p + [0, 0, h], .0048, 6)

    def vent(s, x0, x1, y0, y1, z, n=6):
        s.box('dark', x0, x1, y0, y1, z, z + .008)
        for k in range(n): a = x0 + (x1 - x0) * (k + .2) / n; s.box('steel', a, a + (x1 - x0) / n * .45, y0 + .008, y1 - .008, z, z + .018)

    def cannon(s, a, b, r, brake=True):
        """The heavy gun, breech at a, muzzle at b."""
        a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); t = unit(b - a)
        s.turn('gun', a, b, [(0, 0), (r * 1.75, 0), (r * 1.9, .03), (r * 1.9, L * .20), (r * 1.55, L * .23), (r * 1.55, L * .40), (r * 1.25, L * .42), (r * 1.12, L * .46), (r, L * .9), (r, L * .985), (r * .62, L * .985), (r * .62, L * .9)], 36)
        for q in (.25, .29, .33, .37): s.turn('dark', a + t * L * q, b, [(r * 1.55, 0), (r * 1.68, .006), (r * 1.68, .016), (r * 1.55, .022)], 32)
        s.turn('team', a + t * L * .50, b, [(r * 1.1, 0), (r * 1.2, .006), (r * 1.2, .06), (r * 1.08, .066)], 32)
        if brake:
            p = a + t * L * .86; s.turn('gun', p, b, [(r, 0), (r * 1.6, .015), (r * 1.7, .04), (r * 1.7, L * .14 - .02), (r * 1.55, L * .14), (r * .66, L * .14), (r * .66, L * .10)], 32)
            v = unit(np.cross(t, [0, 0, 1])); 
            for k in range(3): c = p + t * (.06 + k * L * .036); s.lim('black', c - v * r * 1.72, c + v * r * 1.72, r * .62, L * .011, side=(0, 0, 1), cut=0)
        u = unit(np.cross(unit(np.cross(t, [0, 0, 1])), t)); 
        for w in (-1, 1): v = unit(np.cross(t, [0, 0, 1])) * w * r * 1.0 + u * r * 1.75; s.rod('steel', a + v + t * L * .05, a + v + t * L * .44, r * .30, 12); s.rod('dark', a + v + t * L * .02, a + v + t * L * .22, r * .46, 12)

    def sheets(s, x0, x1, y0, y1, z, n=8, t=.016, gap=.007):
        for k in range(n): e = s.R.uniform(-.008, .008, 2); s.box('plate', x0 + e[0], x1 + e[0], y0 + e[1], y1 + e[1], z + k * (t + gap), z + k * (t + gap) + t)
        for x in (x0 + (x1 - x0) * .25, x0 + (x1 - x0) * .75): s.box('team', x - .012, x + .012, y0 - .012, y1 + .012, z - .01, z + n * (t + gap) + .004)

    def pad(s, c, r=.17, ax=(1, 0)):
        x, y = c[:2]; s.lathe('dark', x, y, [(0, 0), (r * 1.02, 0), (r * 1.05, .02), (r, .05), (r * .72, .075), (0, .08)], 10); s.lathe('steel', x, y, [(r * .5, .07), (r * .5, .105), (r * .3, .13), (0, .13)], 18); s.lathe('haz', x, y, [(r * 1.052, .021), (r * 1.06, .024), (r * 1.02, .046), (r * 1.005, .047)], 10)
        for k in range(5): a = k * TAU / 5 + .3; s.lim('hull', (x + r * .55 * math.cos(a), y + r * .55 * math.sin(a), .07), (x + r * 1.22 * math.cos(a), y + r * 1.22 * math.sin(a), .022), r * .2, .024, r * .15, .014, side=(-math.sin(a), math.cos(a), 0))

    def flood(s, p, d):
        """A work light at p, shining toward d."""
        p, d = np.asarray(p, float), unit(d); s.turn('dark', p - d * .03, p, [(0, 0), (.02, 0), (.034, .03), (.034, .042), (.028, .042)], 16); s.turn('warm', p + d * .006, p + d, [(.028, 0), (0, .002)], 16)

    def flush(s, turn=0., pitch=0., at=(0., 0.)):
        """Into the scene: tipped nose up by pitch, moved to `at` (x, z), then turned."""
        c, z = math.cos(turn), math.sin(turn); cp, sp = math.cos(pitch), math.sin(pitch)
        for m in s.V:
            V, F = np.concatenate(s.V[m]), np.concatenate(s.F[m]); V = np.stack([V[:, 0] * cp - V[:, 2] * sp + at[0], V[:, 1], V[:, 0] * sp + V[:, 2] * cp + at[1]], -1); V = np.stack([V[:, 0] * c - V[:, 1] * z, V[:, 0] * z + V[:, 1] * c, V[:, 2]], -1); K.mesh(m, V, F, s.m[m], soft=False)


def leg4(q, hip, knee, foot, side, w=.075):
    """One tall leg: a thigh box, a knee drum, a shin with a ram behind it."""
    hip, knee, foot = (np.asarray(v, float) for v in (hip, knee, foot)); ax = unit(side); ank = foot + [0, 0, .15]
    q.drum('dark', hip, ax, w * 1.45, w * 1.35, m2='steel'); q.lim('paint', hip, knee, w * .95, w * 1.15, w * .8, w * .95, side=ax, over=.02); q.drum('hull', knee, ax, w * 1.35, w * 1.25, m2='team'); q.lim('paint', knee, ank, w * .85, w * 1.05, w * .6, w * .7, side=ax)
    m = knee + (ank - knee) * .42; q.lim('hull', knee + (ank - knee) * .2, knee + (ank - knee) * .72, w * .95, w * 1.18, w * .8, w * .95, side=ax); q.drum('dark', ank, ax, w * .72, w * .75, m2='steel')
    n = unit(np.cross(ax, ank - knee)); n = n if n[2] > 0 or n.dot(foot - hip) < 0 else -n; q.ram(hip + (knee - hip) * .28 - n * w * 1.6, m - n * w * 1.5, .024)
    q.hose(hip + ax * w * 1.5, (hip + knee) / 2 + ax * w * 2.4, knee + ax * w * 1.4); q.hose(knee + ax * w * 1.3, m + ax * w * 2.0, ank + ax * w * .9); q.pad(foot)


def gantry():
    q = Bot('a'); Z = 1.30
    for s in (-1, 1):                                          # the two girders, boxed, with their webs showing
        y = s * .33; q.lim('paint', (-.84, y, Z), (.80, y, Z), .062, .105); q.box('paint2', -.86, .82, y - .078, y + .078, Z + .098, Z + .122); q.box('paint2', -.86, .82, y - .078, y + .078, Z - .122, Z - .098)
        for x in np.arange(-.74, .75, .148):
            for e in (-1, 1): q.box('paint2', x - .009, x + .009, y + e * .062 - .012, y + e * .062 + .012, Z - .1, Z + .1)
        q.box('steel', -.82, .78, y - .014, y + .014, Z + .122, Z + .142); q.stripes(.80, .835, y - .08, y + .08, Z - .125, Z + .125, 1, 4)
        q.box('team', -.45, .38, y + s * .0745 - .006, y + s * .0745 + .006, Z - .045, Z + .05)
        yy = y + s * .135; q.box('dark', -.80, .56, min(y + s * .08, yy + s * .05), max(y + s * .08, yy + s * .05), Z + .085, Z + .098); q.rail([(-.80, yy + s * .045, Z + .098), (.56, yy + s * .045, Z + .098)], .09)
        for hx, kx, fx in ((.60, .80, 1.02), (-.62, -.84, -1.02)): leg4(q, (hx, s * .43, Z - .02), (kx, s * .78, .82), (fx, s * .86, 0), (0, s, .0) if False else unit(np.cross((kx - hx, s * .35, -.5), (0, 0, 1)))*(1 if (kx-hx)*s<0 else -1), .078)
    for x in (-.76, -.38, .66): q.lim('paint2', (x, -.33, Z), (x, .33, Z), .07, .08, side=(1, 0, 0))
    for x0, x1 in ((-.70, -.44),): q.rod('steel', (x0, -.27, Z), (x1, .27, Z), .014); q.rod('steel', (x0, .27, Z), (x1, -.27, Z), .014)
    # the trolley: a turret where the hoist ran
    q.box('hull', -.30, .40, -.36, .36, Z + .142, Z + .21); q.lathe('dark', .04, 0, [(0, Z + .2), (.30, Z + .2), (.30, Z + .245), (0, Z + .245)], 40); q.lathe('steel', .04, 0, [(.315, Z + .205), (.33, Z + .21), (.33, Z + .225), (.31, Z + .23)], 40)
    for x, y in ((-.24, .33), (-.24, -.33), (.34, .33), (.34, -.33)): q.drum('steel', (x, y, Z + .165), (0, 1, 0), .042, .03)
    z = Z + .245
    hull = lambda m, rows: q.add(m, *K_hull(rows)); hull('paint', [(z, -.36, .30, .235), (z + .10, -.40, .34, .265), (z + .24, -.36, .22, .235), (z + .275, -.32, .14, .20)]); hull('hull', [(z + .03, .20, .40, .15), (z + .12, .22, .44, .16), (z + .22, .20, .34, .13)])
    q.cannon((-.10, 0, z + .135), (1.62, 0, z + .135), .062)
    for s in (-1, 1): q.box('team', -.30, .05, *sorted((s * .262, s * .275)), z + .085, z + .125); q.stripes(-.33, -.12, *sorted((s * .20, s * .236)), z + .20, z + .23, 0, 5); q.flood((.27, s * .20, z + .25), (1, 0, -.25))
    q.vent(-.30, -.10, -.13, .13, z + .275); q.cyl('dark', .03, .09, .062, z + .27, z + .30, 20); q.cyl('steel', .03, .09, .045, z + .30, z + .308, 20); q.rod('dark', (-.28, -.15, z + .27), (-.33, -.16, z + .66), .006); q.ball('red', (-.33, -.16, z + .66), .014)
    # the cab, hung in front under the left girder
    q.lim('hull', (.44, .33, Z - .12), (.44, .33, Z - .20), .05, .05); hull('paint', [(Z - .44, .33, .55, .13, .20, .46), (Z - .34, .30, .60, .13, .19, .47), (Z - .19, .30, .56, .13, .20, .46)]); q.lim('glass', (.592, .23, Z - .315), (.592, .43, Z - .315), .045, .012, side=(.15, 0, 1), cut=0); q.box('glow', .598, .606, .22, .44, Z - .285, Z - .272); q.box('glass', .38, .52, .468, .474, Z - .36, Z - .27); q.flood((.60, .40, Z - .41), (1, 0, -.4))
    # the box of Plate, slung on the old hoist's cables
    b0, b1, zb = -.36, .30, .60
    q.box('hull', b0, b1, -.225, .225, zb, zb + .035); q.sheets(b0 + .06, b1 - .06, -.19, .19, zb + .045, 13)
    for x in (b0 + .015, b1 - .015):
        for y in (-.21, .21): q.box('paint', x - .02, x + .02, y - .02, y + .02, zb, zb + .39); q.rod('steel', (x, y, zb + .39), (x * .8, y * 1.0, Z - .1), .008)
        q.box('paint', x - .015, x + .015, -.21, .21, zb + .355, zb + .39)
    for y in (-.21, .21): q.box('paint', b0, b1, y - .015, y + .015, zb + .355, zb + .39); q.stripes(b0 + .04, b1 - .04, y - .004 - .012, y + .004 + .012, zb + .005, zb + .03, 0, 9)
    # the engine house and its counterweight behind
    hull('hull', [(Z - .22, -1.10, -.66, .27), (Z - .10, -1.16, -.62, .30), (Z + .16, -1.14, -.62, .30), (Z + .24, -1.05, -.64, .25)]); q.vent(-1.02, -.70, -.20, .02, Z + .24, 7); q.box('paint2', -1.19, -1.14, -.24, .24, Z - .16, Z + .10); q.stripes(-1.20, -1.188, -.24, .24, Z - .17, Z - .11, 1, 7)
    for y in (.09, .18): q.turn('dark', (-.84, y, Z + .2), (-.86, y, Z + 1), [(.036, 0), (.036, .26), (.044, .27), (.044, .30), (.03, .30), (.03, .2)], 18)
    q.box('glow', -1.196, -1.19, -.20, -.12, Z - .02, Z + .03); q.box('red', -1.196, -1.19, .12, .20, Z - .02, Z + .03)
    return q


def K_hull(rows, cut=.28):
    V = []
    for z, a, b, w, *lr in rows:
        lo, hi = lr or (-w, w); k = cut * min(b - a, hi - lo); V += [(a + k, lo, z), (b - k, lo, z), (b, lo + k, z), (b, hi - k, z), (b - k, hi, z), (a + k, hi, z), (a, hi - k, z), (a, lo + k, z)]
    F = [t for r in range(len(rows) - 1) for i in range(8) for a, b, c, d in [(r * 8 + i, r * 8 + (i + 1) % 8, r * 8 + 8 + (i + 1) % 8, r * 8 + 8 + i)] for t in ((a, b, c), (a, c, d))]; n = len(V) - 8
    return V, F + [(n, n + i, n + i + 1) for i in range(1, 7)] + [(0, i + 1, i) for i in range(1, 7)]


def column(q, x, s, y, z, step, w=.12, col='paint', top=.0):
    """A thick, straight armored leg under a hull: hip drum, thigh and shin in plates, a big round foot. step: how far its foot is forward."""
    ax = np.array((0, s, 0.)); hip, knee, ank = np.array((x, s * y, z)), np.array((x + step * .35 + .05, s * (y + .015), z * .53)), np.array((x + step, s * (y + .02), .17))
    q.drum('dark', hip, ax, w * 1.5, w * .9, m2='steel'); q.lim('hull', hip, knee, w * .72, w * .95, w * .66, w * .85, side=ax)
    t = knee - hip; q.lim(col, hip + t * .10 + ax * .02, hip + t * .80 + ax * .02, w * .90, w * 1.22, w * .80, w * 1.0, side=ax); q.lim(col, hip + t * .16 + ax * w * .9, hip + t * .7 + ax * w * .85, w * .16, w * .8, w * .14, w * .62, side=ax)
    q.drum('hull', knee, ax, w * 1.08, w * 1.02, m2='team'); t = ank - knee; q.lim('hull', knee, ank, w * .62, w * .8, w * .5, w * .62, side=ax); q.lim(col, knee + t * .24 + ax * .015, knee + t * .90 + ax * .015, w * .86, w * 1.05, w * .98, w * 1.18, side=ax)
    for k in (.36, .74): c = knee + t * k + ax * (w * (.86 + .12 * k) + .018); q.lim('steel', c - (w * .7, 0, 0), c + (w * .7, 0, 0), .006, .012, side=ax)
    q.ram(hip + (-w * 1.35, -s * .02, -.10), knee + t * .30 + (-w * 1.15, -s * .02, 0), .026); q.hose(hip + (w * 1.2, 0, -.04), (hip + knee) / 2 + (w * 2.1, 0, 0), knee + (w * .9, 0, .02), r=.013)
    q.drum('dark', ank, ax, w * .72, w * .85, m2='steel'); fx, fy = ank[:2]; r = w * 1.75
    q.lathe('dark', fx, fy, [(0, 0), (r, 0), (r * 1.03, .02), (r * .98, .055), (r * .74, .085), (r * .5, .16), (0, .16)], 14); q.lathe('haz', fx, fy, [(r * 1.032, .021), (r * 1.04, .024), (r * 1.0, .050), (r * .985, .051)], 14)
    for k in range(4): a = k * TAU / 4 + TAU / 8; q.lim('steel', (fx + r * .8 * math.cos(a), fy + r * .8 * math.sin(a), .07), (fx + r * 1.2 * math.cos(a), fy + r * 1.2 * math.sin(a), .025), r * .24, .028, r * .18, .016, side=(-math.sin(a), math.cos(a), 0))


def sidegun(q, x, y, z, s, r=.02):
    """A ball turret on the flank: two light barrels."""
    q.drum('hull', (x, y, z), (0, s, 0), .10, .035, m2='steel'); q.ball('dark', (x + .01, y + s * .05, z), .075, 18)
    for e in (-1, 1): a = np.array((x + .04, y + s * .075, z + e * .024)); q.turn('gun', a, a + (1, s * .16, -.10), [(r, 0), (r, .20), (r * .75, .21), (r * .75, .38), (r * 1.15, .385), (r * 1.15, .43), (r * .5, .43), (r * .5, .40)], 14)


def rivets(q, P, r=.0075):
    for p, d in P: p = np.asarray(p, float); q.turn('steel', p, p + d, [(0, .006), (r, .004), (r, 0)], 7)


def ironclad():
    """A warship's hull on four legs: prow, bridge, deck turret, gun ports down the sides."""
    q = Bot('b'); hull = lambda m, rows: q.add(m, *K_hull(rows)); Z = 1.12
    for s in (-1, 1):
        for x, st in ((.50, .13 * s), (-.58, -.13 * s)): column(q, x, s, .40, Z + .02, st, .115)
    q.box('hull', -.86, .74, -.30, .30, Z - .12, Z + .06)
    def ship(m, z0, z1, w0, w1, nose0, nose1, x0=-1.02, back=.10):   # a hull in plan: square stern, flat sides, a pointed prow
        R = []
        for z, w, n in ((z0, w0, nose0), (z1, w1, nose1)): R += [(x0, -w + back, z), (x0 + back, -w, z), (.52, -w, z), (.86, -w * .62, z), (n, -w * .10, z), (n, w * .10, z), (.86, w * .62, z), (.52, w, z), (x0 + back, w, z), (x0, w - back, z)]
        F = [t for i in range(10) for a, b, c, d in [(i, (i + 1) % 10, 10 + (i + 1) % 10, 10 + i)] for t in ((a, b, c), (a, c, d))] + [(10, 10 + i, 11 + i) for i in range(1, 9)] + [(0, i + 1, i) for i in range(1, 9)]; q.add(m, R, F)
    ship('hull', Z - .02, Z + .12, .30, .43, .92, 1.08); ship('paint', Z + .12, Z + .36, .43, .47, 1.08, 1.20); ship('paint2', Z + .36, Z + .375, .478, .478, 1.21, 1.21); ship('paint', Z + .375, Z + .50, .455, .37, 1.17, 1.00)
    q.lim('hull', (1.03, 0, Z - .02), (1.235, 0, Z + .40), .022, .05)                      # the ram down its prow
    for s in (-1, 1):
        for x in np.arange(-.90, .50, .155):
            q.lim('paint2', (x, s * .436, Z + .125), (x, s * .474, Z + .355), .012, .010, side=(1, 0, 0)); rivets(q, [((x + .075, s * (.434 + .04 * k), Z + .14 + .2 * k), (0, s, 0)) for k in (0, 1)])
        q.box('team', -.74, -.22, *sorted((s * .462, s * .474)), Z + .19, Z + .285); q.box('team', .28, .50, *sorted((s * .462, s * .474)), Z + .19, Z + .285)
        sidegun(q, .10, s * .455, Z + .21, s); sidegun(q, -.84, s * .45, Z + .21, s, .017)
        q.lim('glow', (.93, s * .245, Z + .30), (1.12, s * .085, Z + .325), .010, .004, side=(0, 0, 1), cut=0); q.flood((1.02, s * .185, Z + .19), (1, s * .3, -.35)); q.rail([(-.92, s * .36, Z + .50), (-.52, s * .36, Z + .50)], .07)
    # its bridge, forward on the deck
    hull('paint', [(Z + .50, .40, .80, .23), (Z + .60, .38, .82, .24), (Z + .72, .40, .72, .20)]); hull('hull', [(Z + .72, .40, .72, .20), (Z + .745, .41, .70, .19)])
    q.lim('black', (.80, -.17, Z + .645), (.80, .17, Z + .645), .034, .025, side=(-.35, 0, 1), cut=0); q.box('glow', .808, .826, -.16, .16, Z + .640, Z + .655)
    for s in (-1, 1): q.lim('black', (.48, s * .226, Z + .655), (.70, s * .222, Z + .655), .026, .012, side=(0, -s * .3, 1), cut=0)
    q.rod('dark', (.46, .10, Z + .74), (.44, .10, Z + 1.10), .008); q.ball('red', (.44, .10, Z + 1.10), .015); q.lim('steel', (.44, .02, Z + .96), (.44, .18, Z + .96), .02, .006, side=(0, 0, 1)); q.drum('dark', (.56, -.10, Z + .77), (0, 0, 1), .045, .025); q.lim('steel', (.56, -.19, Z + .81), (.56, -.01, Z + .81), .035, .008, side=(.2, 0, 1))
    # the deck turret and the heavy gun, firing over the bridge
    q.lathe('dark', -.12, 0, [(0, Z + .49), (.31, Z + .49), (.31, Z + .56), (.27, Z + .58), (.27, Z + .74), (0, Z + .74)], 40); q.lathe('steel', -.12, 0, [(.318, Z + .51), (.33, Z + .515), (.33, Z + .535), (.316, Z + .54)], 40); z = Z + .74
    hull('paint', [(z, -.50, .14, .25), (z + .10, -.54, .20, .28), (z + .22, -.48, .10, .24), (z + .25, -.44, .04, .21)]); hull('hull', [(z + .03, .10, .28, .15), (z + .11, .12, .31, .16), (z + .20, .08, .22, .13)]); q.cannon((-.18, 0, z + .115), (1.42, 0, z + .115), .066); q.vent(-.40, -.16, -.15, .05, z + .25, 6); q.cyl('dark', -.06, .11, .058, z + .24, z + .275, 20)
    for s in (-1, 1): q.box('team', -.44, -.06, *sorted((s * .270, s * .284)), z + .075, z + .125); q.stripes(-.40, -.20, *sorted((s * .215, s * .235)), z + .205, z + .222, 0, 6)
    # Plate stacked on the after deck, funnels, the stern door
    q.sheets(-.93, -.62, -.24, .24, Z + .51, 8)
    for y in (-.31, .31): q.turn('dark', (-.70, y, Z + .44), (-.73, y, Z + 2), [(.04, 0), (.04, .33), (.05, .34), (.05, .38), (.034, .38), (.034, .25)], 18)
    q.box('hull', -1.045, -1.015, -.22, .22, Z + .02, Z + .33); q.stripes(-1.055, -1.043, -.22, .22, Z + .02, Z + .06, 1, 9); q.box('red', -1.05, -1.04, .27, .33, Z + .2, Z + .24); q.box('red', -1.05, -1.04, -.33, -.27, Z + .2, Z + .24)
    return q


def bullnose():
    """Wide in the shoulders, low at the back: a sloped shield of a face, two heavy guns on the shoulders."""
    q = Bot('c'); hull = lambda m, rows: q.add(m, *K_hull(rows)); Z = 1.02
    for s in (-1, 1): column(q, .42, s, .58, Z + .16, -.12 * s, .145); column(q, -.72, s, .40, Z - .06, .12 * s, .115)
    q.lim('hull', (.42, -.52, Z + .16), (.42, .52, Z + .16), .15, .15, side=(1, 0, 0)); q.lim('hull', (-.72, -.36, Z - .04), (-.72, .36, Z - .04), .13, .12, side=(1, 0, 0))
    # the body: a wedge, highest over the shoulders, sloping away behind
    def wedge(m, P, w): V = [(x, y * f, z) for y in (-1, 1) for x, z, f in [(x, z, f * w) for x, z, f in P]]; n = len(P); q.add(m, V, [t for i in range(n) for a, b, c, d in [(i, (i + 1) % n, n + (i + 1) % n, n + i)] for t in ((a, b, c), (a, c, d))] + [(0, i + 1, i) for i in range(1, n - 1)] + [(n, n + i, n + i + 1) for i in range(1, n - 1)])
    wedge('hull', [(-1.02, Z - .10, .8), (.62, Z - .08, .9), (.74, Z + .10, 1), (.55, Z + .46, .9), (-1.05, Z + .16, .8)], .36)
    wedge('paint', [(-1.06, Z + .02, .78), (.62, Z + .08, 1.05), (.66, Z + .30, 1.08), (.46, Z + .56, .86), (.0, Z + .54, .84), (-.98, Z + .28, .62), (-1.08, Z + .16, .74)], .42)
    # the face: three sloped plates over one long slit
    wedge('paint2', [(.60, Z - .20, .72), (.80, Z - .14, .86), (.96, Z + .13, 1), (.66, Z + .17, 1)], .46); wedge('paint', [(.66, Z + .215, 1), (.955, Z + .20, 1), (.72, Z + .52, .72), (.50, Z + .56, .72)], .46); q.box('black', .60, .90, -.43, .43, Z + .165, Z + .217); q.box('glow', .895, .908, -.34, .34, Z + .182, Z + .20)
    for s in (-1, 1): q.lim('hull', (.80, s * .30, Z - .12), (.965, s * .34, Z + .13), .03, .018); q.lim('team', (.93, s * .37, Z + .25), (.75, s * .29, Z + .50), .045, .012, side=(0, 1, 0), cut=0); q.flood((.93, s * .24, Z + .02), (1, 0, -.3)); q.flood((.93, s * .15, Z + .02), (1, 0, -.3))
    q.stripes(.955, .966, -.20, .20, Z + .085, Z + .125, 1, 9)
    for s in (-1, 1):                                          # shoulder guns, in armored housings
        q.lim('hull', (.28, s * .36, Z + .38), (.28, s * .62, Z + .46), .12, .10, side=(1, 0, 0)); q.drum('dark', (.28, s * .62, Z + .48), (0, 1, 0), .15, .13, m2='steel')
        hull('paint', [(Z + .34, -.14, .52, 0, *sorted((s * .47, s * .79))), (Z + .46, -.20, .60, 0, *sorted((s * .45, s * .81))), (Z + .60, -.16, .50, 0, *sorted((s * .47, s * .79))), (Z + .64, -.10, .38, 0, *sorted((s * .51, s * .75)))]); q.cannon((-.06, s * .63, Z + .475), (1.34, s * .63, Z + .475), .056)
        q.box('team', -.02, .42, *sorted((s * .803, s * .815)), Z + .43, Z + .50); q.box('team', .0, .30, *sorted((s * .58, s * .68)), Z + .636, Z + .646); q.stripes(-.206, -.196, *sorted((s * .50, s * .76)), Z + .44, Z + .49, 1, 6)
        sidegun(q, -.36, s * .35, Z + .12, s); q.hose((-.18, s * .60, Z + .42), (-.40, s * .52, Z + .36), (-.46, s * .30, Z + .34), r=.018)
        for k in range(5): e = q.R.uniform(-.008, .008); y = s * (.375 + k * .014); q.lim('plate', (-.90, y, Z + .09 + e), (-.52, y, Z + .11 + e), .10, .0055, side=(0, 0, 1), cut=.0)
        for x in (-.82, -.60): q.box('team', x - .013, x + .013, *sorted((s * .35, s * .452)), Z - .03, Z + .222)
    # its back: engine, funnels, a mast and a light flak-like gun ring
    q.lim('hull', (-.10, 0, Z + .545), (-.60, 0, Z + .42), .20, .035); 
    for k in range(6): x = -.16 - k * .075; q.lim('steel', (x, -.16, Z + .565 - k * .0195), (x, .16, Z + .565 - k * .0195), .012, .012, side=(1, 0, 0))
    q.lathe('dark', .20, 0, [(0, Z + .54), (.17, Z + .54), (.17, Z + .60), (.13, Z + .63), (0, Z + .63)], 30); hull('paint2', [(Z + .62, .06, .32, .10), (Z + .70, .05, .34, .11), (Z + .75, .10, .28, .08)])
    for y in (-.03, .03): q.turn('gun', (.30, y, Z + .69), (1.3, y, Z + .69), [(.018, 0), (.018, .10), (.012, .11), (.012, .30), (.018, .305), (.018, .34), (0, .34)], 12)
    for y in (-.16, .16): q.turn('dark', (-.70, y, Z + .32), (-.80, y, Z + 1.2), [(.045, 0), (.045, .24), (.056, .25), (.056, .29), (.038, .29), (.038, .18)], 18)
    q.rod('dark', (-.02, -.22, Z + .54), (-.06, -.22, Z + .98), .007); q.ball('red', (-.06, -.22, Z + .98), .015)
    q.box('glow', -1.092, -1.08, -.22, -.12, Z + .07, Z + .11); q.box('red', -1.092, -1.08, .12, .22, Z + .07, Z + .11)
    return q


def stubleg(q, x, s, y, z, dx, st, w=.13):
    """A short, heavy leg out from the hull's side: a hip drum, a thigh out and a little up, a thick shin straight down, a broad foot."""
    hip = np.array((x, s * y, z)); knee = np.array((x + dx * .6 + st * .5, s * (y + .27), z + .06)); ank = np.array((x + dx + st, s * (y + .36), .13)); ax = unit(np.cross(ank - hip, (0, 0, 1))); out = np.array((0, s, 0.))
    q.drum('dark', hip, ax, w * 1.15, w * 1.0, m2='steel'); q.lim('hull', hip, knee, w * .78, w * .74, w * .72, w * .72, side=ax)
    t = knee - hip; up = np.array((0, 0, .035)); q.lim('paint', hip + t * .22 + up, knee - t * .06 + up, w * .98, w * .74, w * .92, w * .72, side=ax)
    q.drum('hull', knee, ax, w * 1.0, w * 1.05, m2='team'); t = ank - knee; q.lim('hull', knee, ank, w * .66, w * .62, w * .56, w * .54, side=ax); q.lim('paint', knee + t * .22 + out * .03, knee + t * .92 + out * .03, w * .92, w * .68, w * 1.06, w * .84, side=ax)
    for k in (.45, .75): c = knee + t * k + out * (.03 + w * (.70 + .14 * k)); q.lim('steel', c - ax * w * .66, c + ax * w * .66, .012, .006, side=(0, 0, 1))
    q.ram(hip + (0, s * .03, -w * 1.05), knee + t * .42 - out * w * .75, .026); q.hose(hip + ax * w * .8 + up * 2, (hip + knee) / 2 + ax * w * 1.3 + up * 4, knee + ax * w * .8, r=.013)
    fx, fy = ank[:2]; r = w * 1.42; q.lathe('dark', fx, fy, [(0, 0), (r, 0), (r * 1.03, .018), (r * .98, .05), (r * .76, .078), (r * .5, .13), (0, .13)], 12); q.lathe('haz', fx, fy, [(r * 1.032, .019), (r * 1.04, .022), (r * 1.0, .046), (r * .985, .047)], 12)
    for a in (-.8, 0, .8): a += math.atan2(s, 0); q.lim('steel', (fx + r * .8 * math.cos(a), fy + r * .8 * math.sin(a), .06), (fx + r * 1.24 * math.cos(a), fy + r * 1.24 * math.sin(a), .022), r * .22, .026, r * .17, .015, side=(-math.sin(a), math.cos(a), 0))


def low(twin=False):
    """The Ironclad brought down low: a long, broad hull in two halves on six short legs, the deck turret in the middle.
    twin: a broader, lower turret with two guns, one down each side of the bridge."""
    q = Bot('f' if twin else 'd'); hull = lambda m, rows: q.add(m, *K_hull(rows)); Z = .42
    for s in (-1, 1):
        for x, dx, st in ((.72, .13, .05 * s), (-.06, .0, -.07 * s), (-.84, -.13, .05 * s)): stubleg(q, x, s, .47, Z + .10, dx, st)
    def ship(m, z0, z1, w0, w1, nose0, nose1, x0, x1, back=.10):
        R = []
        for z, w, n in ((z0, w0, nose0), (z1, w1, nose1)): R += [(x0, -w + back, z), (x0 + back, -w, z), (x1, -w, z), (x1 + .34, -w * .60, z), (n, -w * .14, z), (n, w * .14, z), (x1 + .34, w * .60, z), (x1, w, z), (x0 + back, w, z), (x0, w - back, z)]
        F = [t for i in range(10) for a, b, c, d in [(i, (i + 1) % 10, 10 + (i + 1) % 10, 10 + i)] for t in ((a, b, c), (a, c, d))] + [(10, 10 + i, 11 + i) for i in range(1, 9)] + [(0, i + 1, i) for i in range(1, 9)]; q.add(m, R, F)
    # the fore half, with the prow
    ship('hull', Z - .13, Z + .02, .36, .47, 1.12, 1.30, -.02, .74); ship('paint', Z + .02, Z + .24, .47, .51, 1.30, 1.40, -.02, .74); ship('paint2', Z + .24, Z + .255, .518, .518, 1.41, 1.41, -.025, .74); ship('paint', Z + .255, Z + .38, .495, .38, 1.37, 1.14, -.02, .72); q.lim('hull', (1.24, 0, Z - .12), (1.435, 0, Z + .27), .026, .05)
    # the bellows, and the after half
    for k in range(4): x = -.05 - k * .042; hull('rubber', [(Z - .09, x - .036, x, .40), (Z + .10, x - .036, x, .46), (Z + .32, x - .036, x, .40)])
    hull('hull', [(Z - .13, -1.18, -.20, .36), (Z + .02, -1.26, -.18, .47)]); hull('paint', [(Z + .02, -1.26, -.18, .47), (Z + .24, -1.28, -.18, .51)]); hull('paint2', [(Z + .24, -1.29, -.175, .518), (Z + .255, -1.29, -.175, .518)]); hull('paint', [(Z + .255, -1.26, -.18, .495), (Z + .38, -1.16, -.20, .39)])
    for s in (-1, 1):
        for x in (.12, .30, .48, .66, -.30, -.48, -.66, -1.02, -1.16): q.lim('paint2', (x, s * .476, Z + .03), (x, s * .514, Z + .235), .013, .010, side=(1, 0, 0)); rivets(q, [((x + .09, s * (.474 + .04 * k), Z + .045 + .18 * k), (0, s, 0)) for k in (0, 1)])
        q.box('team', .14, .56, *sorted((s * .500, s * .514)), Z + .13, Z + .21); q.box('team', -.76, -.34, *sorted((s * .500, s * .514)), Z + .13, Z + .21)
        q.lim('team', (.20, s * .455, Z + .325), (.62, s * .455, Z + .325), .02, .012, side=(0, -s * .7, .7), cut=0)
        q.lim('glow', (1.12, s * .275, Z + .17), (1.31, s * .115, Z + .19), .011, .004, side=(0, 0, 1), cut=0); q.flood((1.20, s * .225, Z + .06), (1, s * .3, -.3)); q.flood((1.27, s * .165, Z + .06), (1, s * .3, -.3))
        # side guns in blisters, two a side
        for x in (.34, -1.02): hull('hull', [(Z + .255, x - .13, x + .13, 0, *sorted((s * .36, s * .52))), (Z + .33, x - .15, x + .15, 0, *sorted((s * .34, s * .55))), (Z + .42, x - .10, x + .10, 0, *sorted((s * .34, s * .50)))]); a = np.array((x + .10, s * .47, Z + .335)); [q.turn('gun', a + (0, e * .026, 0), a + (1, e * .026 + s * .12, 0), [(.02, 0), (.02, .16), (.015, .17), (.015, .32), (.022, .325), (.022, .37), (.009, .37), (.009, .33)], 14) for e in (-1, 1)]
        q.rail([(-1.10, s * .35, Z + .38), (-.72, s * .35, Z + .38)], .065)
    # a low bridge near the prow
    hull('paint', [(Z + 0.305, .62, 1.00, .24), (Z + 0.395, .60, 1.03, .25), (Z + 0.485, .62, .92, .20)]); hull('hull', [(Z + 0.485, .62, .92, .20), (Z + 0.505, .63, .90, .19)]); q.lim('black', (.995, -.18, Z + 0.43), (.995, .18, Z + 0.43), .032, .025, side=(-.55, 0, 1), cut=0); q.box('glow', 1.005, 1.024, -.165, .165, Z + 0.42, Z + 0.434)
    for s in (-1, 1): q.lim('black', (.70, s * .232, Z + 0.435), (.91, s * .226, Z + 0.435), .024, .012, side=(0, -s * .5, 1), cut=0)
    q.rod('dark', (.68, .13, Z + 0.495), (.64, .14, Z + 0.895), .007); q.ball('red', (.64, .14, Z + 0.895), .015); q.drum('dark', (.76, -.09, Z + 0.535), (0, 0, 1), .04, .03); q.lim('steel', (.76, -.18, Z + 0.58), (.76, 0, Z + 0.58), .032, .008, side=(.2, 0, 1))
    if twin:
        q.lathe('dark', -.20, 0, [(0, Z + .36), (.40, Z + .36), (.40, Z + .42), (0, Z + .42)], 48); q.lathe('steel', -.20, 0, [(.41, Z + .375), (.424, Z + .38), (.424, Z + .40), (.408, Z + .405)], 48); z = Z + .42
        hull('paint', [(z, -.70, .20, .42), (z + .09, -.78, .27, .47), (z + .20, -.70, .10, .40), (z + .235, -.64, .02, .35)]); hull('hull', [(z + .235, -.56, -.12, .20), (z + .275, -.52, -.16, .17)]); q.vent(-.48, -.20, -.12, .12, z + .275, 7)
        for s in (-1, 1):
            q.lim('hull', (.10, s * .315, z + .095), (.36, s * .315, z + .095), .105, .085); q.cannon((-.12, s * .315, z + .095), (1.40, s * .315, z + .095), .058); q.box('team', -.60, -.10, *sorted((s * .458, s * .476)), z + .068, z + .115); q.cyl('dark', -.02, s * .24, .05, z + .215, z + .25, 20)
        hull('hull', [(z + .02, -.90, -.74, .26), (z + .09, -.92, -.74, .28), (z + .17, -.86, -.70, .24)])
    else:
        q.lathe('dark', -.16, 0, [(0, Z + .36), (.36, Z + .36), (.36, Z + .43), (.31, Z + .45), (.31, Z + .49), (0, Z + .49)], 44); q.lathe('steel', -.16, 0, [(.368, Z + .38), (.382, Z + .385), (.382, Z + .405), (.366, Z + .41)], 44); z = Z + .49
        hull('paint', [(z, -.58, .16, .28), (z + .10, -.64, .24, .32), (z + .22, -.56, .12, .27), (z + .25, -.52, .05, .24)]); hull('hull', [(z + .02, .12, .32, .17), (z + .11, .14, .36, .18), (z + .21, .10, .26, .15)]); q.cannon((-.20, 0, z + .115), (1.62, 0, z + .115), .078); q.vent(-.48, -.20, -.18, .06, z + .25, 7); q.cyl('dark', -.09, .13, .066, z + .24, z + .278, 22); q.cyl('steel', -.09, .13, .046, z + .278, z + .286, 22)
        hull('hull', [(z + .03, -.80, -.58, .20), (z + .10, -.82, -.58, .22), (z + .18, -.76, -.58, .19)])
        for s in (-1, 1): q.box('team', -.50, -.08, *sorted((s * .308, s * .324)), z + .075, z + .125); q.stripes(-.46, -.22, *sorted((s * .245, s * .266)), z + .205, z + .222, 0, 6)
    # Plate on the after deck, funnels, the stern door
    q.sheets(-1.12, -.86, -.27, .27, Z + .385, 7)
    for y in (-.40, .40): q.turn('dark', (-.60, y, Z + .30), (-.64, y, Z + 2), [(.045, 0), (.045, .32), (.056, .33), (.056, .37), (.038, .37), (.038, .25)], 18)
    q.box('hull', -1.30, -1.265, -.26, .26, Z - .06, Z + .22); q.stripes(-1.31, -1.298, -.26, .26, Z - .06, Z - .02, 1, 9); q.box('red', -1.295, -1.28, .32, .39, Z + .1, Z + .14); q.box('red', -1.295, -1.28, -.39, -.32, Z + .1, Z + .14)
    return q


def boxleg(q, x, s, y, z, dx, st, w=.13, up=0.):
    """A squared leg: flat plates, sharp corners, a long rectangular foot. st: how far it steps ahead; up: its foot off the ground."""
    hip = np.array((x, s * y, z)); knee = np.array((x + dx * .5 + st * .5, s * (y + .29), z + .05)); ank = np.array((x + dx * .8 + st, s * (y + .35), .13 + up)); ax = np.array((1., 0, 0)); out = np.array((0, s, 0.))
    q.lim('hull', hip, knee, w * .8, w * .72, side=ax, cut=.08); q.lim('paint', hip + (knee - hip) * .3 + (0, 0, .035), knee + (0, 0, .035), w * 1.02, w * .72, side=ax, cut=.08); q.drum('hull', knee, ax, w * .92, w * 1.12, m2='team')
    t = ank - knee; q.lim('hull', knee, ank, w * .7, w * .6, side=ax, cut=.08); q.lim('paint', knee + t * .10 + out * .055, knee + t * .95 + out * .055, w * 1.12, w * .56, w * 1.2, w * .66, side=ax, cut=.06); q.lim('paint2', knee + t * .30 + out * (.055 + w * .62), knee + t * .78 + out * (.055 + w * .68), w * .72, .012, side=ax, cut=0)
    for e in (-1, 1): rivets(q, [(knee + t * k + out * (.055 + w * (.58 + .1 * k)) + ax * e * w * .95, out) for k in (.24, .55, .86)])
    q.ram(hip + (0, s * .03, -w), knee + t * .45 - out * w * .75, .026); fx, fy = ank[:2]
    q.add('hull', *K_hull([(up, fx - .19, fx + .19, 0, *sorted((fy - s * .11, fy + s * .15))), (.055 + up, fx - .19, fx + .19, 0, *sorted((fy - s * .11, fy + s * .15))), (.12 + up, fx - .12, fx + .12, 0, *sorted((fy - s * .08, fy + s * .09)))], .10))
    for e in (-1, 0, 1): q.box('steel', fx + e * .125 - .038, fx + e * .125 + .038, *sorted((fy + s * .14, fy + s * .205)), up, .05 + up)


def tank(part='all', gait=None, Z=.42):
    """Squared off: a slab-sided tank's hull and a flat wedge of a turret on six square legs, all of it dark: the Juggernaut (the owner's pick, Dec 30
    2026). part: 'all', 'hull' (no turret) or 'turret'; gait(leg 0..2 from the front, side): (how far it steps ahead, its foot off the ground); Z: how
    high the hull rides."""
    q = Bot('e'); box = lambda m, rows, cut=.07: q.add(m, *K_hull(rows, cut))
    def wedge(m, P, y0, y1): V = [(x, y, z) for y in (y0, y1) for x, z in P]; n = len(P); q.add(m, V, [t for i in range(n) for a, b, c, d in [(i, (i + 1) % n, n + (i + 1) % n, n + i)] for t in ((a, b, c), (a, c, d))] + [(0, i + 1, i) for i in range(1, n - 1)] + [(n, n + i, n + i + 1) for i in range(1, n - 1)])
    for s in (-1, 1):
        for k, (x, dx, st) in enumerate(((.70, .10, .05 * s), (-.10, .0, -.07 * s), (-.90, -.10, .05 * s))): st, up = gait(k, s) if gait else (st, 0.); boxleg(q, x, s, .43, Z + .03, dx, st, up=up)
    wedge('hull', [(-1.26, Z + .02), (-1.12, Z - .14), (.98, Z - .14), (1.26, Z + .05), (1.10, Z + .16), (-1.28, Z + .16)], -.40, .40)
    wedge('paint', [(-1.30, Z + .14), (1.15, Z + .13), (1.30, Z + .07), (1.335, Z + .10), (.84, Z + .345), (-1.24, Z + .345), (-1.32, Z + .26)], -.42, .42)
    for s in (-1, 1):                                          # the guards down its sides, hung with armor bricks
        wedge('paint', [(-1.28, Z + .185), (.96, Z + .185), (1.16, Z + .20), (.88, Z + .345), (-1.22, Z + .345), (-1.30, Z + .28)], *sorted((s * .415, s * .60)))
        for k in range(11):
            x = -1.18 + k * .185; m = 'team' if k in (2, 3, 7, 8) else 'paint2'; q.box(m, x, x + .165, *sorted((s * .598, s * .630)), Z + .195, Z + .315); rivets(q, [((x + e, s * .630, Z + .255), (0, s, 0)) for e in (.025, .14)], .006)
        q.lim('glow', (1.232, s * .37, Z + .172), (1.232, s * .19, Z + .172), .010, .006, side=(-.8, 0, .5), cut=0)
        for y in (.27, .34): q.flood((1.285, s * y, Z + .055), (1, 0, -.2))
        for x in (.60, -1.06): box('hull', [(Z + .34, x - .13, x + .13, 0, *sorted((s * .43, s * .60))), (Z + .43, x - .13, x + .11, 0, *sorted((s * .43, s * .60)))]); a = np.array((x + .10, s * .515, Z + .385)); [q.turn('gun', a + (0, e * .028, 0), a + (1, e * .028 + s * .05, 0), [(.02, 0), (.02, .14), (.014, .15), (.014, .32), (.02, .325), (.02, .37), (.009, .37), (.009, .33)], 12) for e in (-1, 1)]
        box('hull', [(Z + .16, -1.40, -1.26, 0, *sorted((s * .24, s * .40))), (Z + .30, -1.40, -1.26, 0, *sorted((s * .24, s * .40)))]); q.box('black', -1.408, -1.398, *sorted((s * .26, s * .38)), Z + .19, Z + .27); q.box('red', -1.325, -1.31, *sorted((s * .47, s * .54)), Z + .23, Z + .265)
        q.lim('steel', (1.29, s * .14, Z + .02), (1.36, s * .14, Z + .02), .03, .035)
    q.box('black', .93, 1.02, -.17, .17, Z + .27, Z + .318); q.lim('glow', (1.026, -.15, Z + .30), (1.026, .15, Z + .30), .009, .006, side=(0, 0, 1), cut=0)
    for y in (-.22, 0, .22): q.lim('paint2', (1.19, y - .095, Z + .195), (1.19, y + .095, Z + .195), .055, .012, side=(-.87, 0, .43), cut=0)
    q.sheets(-1.20, -.99, -.30, .30, Z + .35, 6)
    if part == 'hull': q.lathe('dark', -.20, 0, [(0, Z + .34), (.40, Z + .34), (.40, Z + .40), (0, Z + .40)], 48); return q
    if part == 'turret': q.V, q.F, q.C = {}, {}, {}
    # the turret: a flat wedge, cheeks standing off it, a square sleeve on the gun
    q.lathe('dark', -.20, 0, [(0, Z + .34), (.40, Z + .34), (.40, Z + .40), (0, Z + .40)], 48); z = Z + .40
    wedge('paint', [(-.74, z), (.16, z), (.36, z + .085), (.02, z + .235), (-.76, z + .235), (-.84, z + .12)], -.36, .36)
    for s in (-1, 1): wedge('paint2', [(-.42, z + .02), (.22, z + .02), (.50, z + .09), (.12, z + .215), (-.42, z + .215)], *sorted((s * .20, s * .47))); q.box('team', -.36, .02, *sorted((s * .468, s * .480)), z + .085, z + .145); wedge('paint', [(-.80, z + .03), (-.46, z + .03), (-.46, z + .19), (-.80, z + .19)], *sorted((s * .355, s * .43)))
    for s in (-1, 1): [q.turn('dark', (-.52 + k * .075, s * .44, z + .16), (-.40 + k * .075, s * .56, z + .25), [(.026, 0), (.026, .085), (.019, .085), (.019, .04)], 10) for k in range(4)]
    box('hull', [(z + .03, .16, .46, .175), (z + .20, .16, .42, .175)]); q.cannon((-.14, 0, z + .115), (1.66, 0, z + .115), .070, False); q.lim('gun', (.44, 0, z + .115), (.86, 0, z + .115), .098, .098, cut=.12); q.lim('hull', (1.40, 0, z + .115), (1.66, 0, z + .115), .125, .098, cut=.10); [q.box('black', x, x + .045, -.128, .128, z + .075, z + .155) for x in (1.45, 1.54)]; q.turn('steel', (1.655, 0, z + .115), (2, 0, z + .115), [(.074, 0), (.074, .018), (.058, .022), (.058, .008)], 28); q.turn('black', (1.655, 0, z + .115), (2, 0, z + .115), [(.058, 0), (.058, .010), (0, .010)], 28)
    box('hull', [(z + .235, -.34, -.10, 0, .05, .27), (z + .285, -.34, -.12, 0, .05, .27)]); q.box('glow', -.12, -.108, .09, .23, z + .25, z + .266); q.turn('gun', (-.20, .16, z + .32), (1, .16, z + .32), [(.022, 0), (.022, .15), (.012, .16), (.012, .36), (0, .36)], 12); q.box('dark', -.24, -.14, .135, .185, z + .28, z + .345); q.vent(-.66, -.40, -.26, -.04, z + .235, 6); q.box('hull', -.30, -.10, -.27, -.10, z + .235, z + .262)
    q.rod('dark', (-.70, .28, z + .23), (-.76, .30, z + .72), .006); q.ball('red', (-.76, .30, z + .72), .013)
    for k in range(4): q.box('steel', -.98, -.84, -.30 + k * .195, -.285 + k * .195, z + .05, z + .062)
    q.box('steel', -.985, -.97, -.30, .30, z + .04, z + .075)
    return q


def cliff(turn, h, run):
    """A cliff rising toward +x: its foot at x 0, its lip at (run, h), broken into ledges; turned like the robot on it."""
    R = np.random.default_rng(5); n, m = 150, 260; u = np.concatenate([np.linspace(-14, 0, 24)[:-1], np.linspace(0, 1, 100), np.linspace(1, 15, n - 98)[1:]])[:n]; v = np.linspace(-9, 9, m); U, Y = np.meshgrid(u, v, indexing='ij')
    def noise(k, seed): r = np.random.default_rng(seed); return sum(np.sin(Y * k * r.uniform(.6, 1.6) + U * k * r.uniform(-1, 1) + r.uniform(0, 6.3)) for _ in range(5)) / 5
    f = np.clip(U, 0, 1); e = np.sin(f * math.pi) ** .5; X = np.where(U < 0, U, np.where(U > 1, run + (U - 1), f * run)); Z = f * h; col = np.floor(Y * 2.6 + noise(1.6, 3) * 1.4); step = np.modf(f * 6 + noise(1.1, 4) * .5 + 9)[0]
    jut = ((np.sin(col * 12.99) * 437.5) % 1 - .5) * .20 + (step - .5) * .10 + noise(7, 6) * .025; X = X - jut * e + noise(.9, 7) * .16 * (U >= 0); Z = Z + noise(6, 8) * .012 + jut * e * .15
    c, s = math.cos(turn), math.sin(turn); V = np.stack([X * c - Y * s, X * s + Y * c, Z], -1).reshape(-1, 3); F = K.quads(n, m); rock = (U[:-1, :-1] >= -.01) & (U[1:, :-1] <= 1.0); rock = rock.ravel()
    if K.np.cross(V[F[0, 1]] - V[F[0, 0]], V[F[0, 2]] - V[F[0, 0]])[2] < 0: F = F[:, ::-1]
    K.mesh('rock', V, F[rock], skin('rock', '#7a4e33', .92, dust=('#a8794f', .5), tone=.35), soft=False); K.mesh('soil', V, F[~rock], skin('soil', '#94694a', .95, dust=('#a87c58', .5), tone=.2), soft=True)
    for _ in range(70): x, y, r = R.uniform(-1.1, -.02), R.uniform(-3, 3), R.uniform(.015, .06); p = np.array((x * c - y * s, x * s + y * c, r * .5)); q = R.normal(size=(14, 3)); q = p + q / np.linalg.norm(q, axis=1)[:, None] * r; import scipy.spatial as sp; h3 = sp.ConvexHull(q); K.mesh('stone', q, [t if np.dot(np.cross(q[t[1]] - q[t[0]], q[t[2]] - q[t[0]]), q[t].mean(0) - p) > 0 else t[::-1] for t in h3.simplices], skin('stone', '#7a4e33', .92, dust=('#a8794f', .5)), soft=False)


def shot(name, out, quick):
    look, view = name.split('-'); K.clean(); q = dict(a=gantry, b=ironclad, c=bullnose, d=low, e=tank, f=lambda: low(True))[look]()
    hero = view == 'hero'
    if view == 'climb':
        T.LEAN = math.radians(24); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); w, h, run = math.radians(28), 1.75, .95; cliff(w, h, run); q.flush(w, math.atan2(h, run), (run * .62 - .06, h * .62 + .03)); T.light(False); o = 1
        T.snap(600 if quick else 1200, 400 if quick else 800, 5.3, (.52, 1.32), 16 if quick else 24, o, .5).save(f'{out}/{name}.png'); print(name, flush=True); return
    T.LEAN = math.radians((21 if look in 'def' else 17) if hero else 89.99); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN)
    q.flush(math.radians(-52) if hero else 0.); T.light(False)
    g = K.mesh('ground', [[-60, -60, 0], [60, -60, 0], [60, 60, 0], [-60, 60, 0]], [[0, 1, 2, 3]], skin('ground', '#8a6a4c', .95, dust=('#7a5a40', .5), tone=.2), soft=False); g.is_shadow_catcher = True
    if hero and look in 'def': W, H, wide, at = 1200, 800, 3.3, (.10, .48)
    elif hero: W, H, wide, at = 960, 900, 3.1, (.06, .98)
    else: W, H, wide, at = 768, 768, 3.6, (.12, 0)
    o = 1; T.snap(W // (2 if quick else 1), H // (2 if quick else 1), wide, at, 16 if quick else 24, o, .5).save(f'{out}/{name}.png'); print(name, flush=True)


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for a in sys.argv[2:]:
        if a != 'quick': shot(a, sys.argv[1], 'quick' in sys.argv)
