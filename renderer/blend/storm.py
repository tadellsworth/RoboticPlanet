"""Stormhold (planned): its decks and its sea in the three looks shown on the plan page. python storm.py scene.json out.png

A scene: { v: a|b|c, reg: [x, y, w, h], ppt, decks: [{ k: home|low|raised|old|bridge, r: [x, y, w, h], rail, wall, lamps, rod, tilt }], spots, wave, spray }. Tiles, x right, game y down; decks' tops at 0 (low) or RISE (raised, set so that they lie on the game's grid)."""
import sys, os, math, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage
import bpy
from mathutils import Matrix
import town as T
from town import skin, lamp, K
from works import Work, common
T.LEAN = math.radians(57); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); SL, CL = T.SL, T.CL
SEA, RISE = -1.45, .9
LOOKS = dict(
    a=dict(deck='#7b8284', deck2='#6a7173', top='#969890', edge='#5a6265', leg='#8a8c86', leg2='#6d706c', band='#d29a2c', sea=(.018, .040, .052), crest=(.075, .135, .150), foam=(.55, .60, .62), sun=1.15, hue=(.86, .94, 1.), fill=.55, sky=(.30, .36, .42), lamp='#ffb45e', lp=26, dust=('#59605f', .4), glow='amber'),
    b=dict(deck='#343d44', deck2='#2a3238', top='#4a545c', edge='#232a30', leg='#3b444b', leg2='#2b3238', band='#3fd0ea', sea=(.003, .010, .020), crest=(.012, .050, .075), foam=(.30, .40, .48), sun=.62, hue=(.66, .80, 1.), fill=.25, sky=(.13, .18, .28), lamp='#7fe4ff', lp=34, dust=('#28323a', .4), glow='cyan'),
    c=dict(deck='#84705c', deck2='#735f4d', top='#9a5a3c', edge='#6d3524', leg='#a34a2c', leg2='#7d3a26', band='#e0b43c', sea=(.012, .055, .044), crest=(.075, .230, .175), foam=(.62, .66, .58), sun=2.1, hue=(1., .90, .70), fill=.55, sky=(.34, .37, .33), lamp='#ffa347', lp=20, dust=('#5b4a3a', .45), glow='amber'))
DUST = ('#6f6552', .5)


def mats(L):
    s = Work(3); common(s, 'a'); d = L['dust']; wet = dict(spec=.7, dust=d, grime=.8)
    s.m |= dict(deck=skin('deck', L['deck'], .26, .3, seams=(1., 1.), edge=.5, tone=.22, **wet), deck2=skin('deck2', L['deck2'], .36, .25, seams=(.5, 1.), tone=.24, **wet), top=skin('top', L['top'], .28, .15, seams=(1., 1.), tone=.18, **wet), topin=skin('topin', L['deck'], .28, .25, seams=(.5, .5), tone=.2, **wet),
                edge=skin('edge', L['edge'], .5, .35, seams=(.5, 9.), edge=.8, streak=.8, dust=d), leg=skin('leg', L['leg'], .55, .15, edge=.5, streak=.9, dust=d), leg2=skin('leg2', L['leg2'], .5, .35, edge=.8, streak=.9), band=skin('band', L['band'], .45, edge=.6, dust=d),
                old=skin('old', '#5d4a3c', .7, .2, seams=(.5, .5), tone=.45, dust=('#7a4a2e', .8), spec=.5), old2=skin('old2', '#4a4a44', .7, .2, seams=(1., 1.), tone=.4, dust=('#6d4329', .75), spec=.5), olde=skin('olde', '#5a3524', .8, .2, tone=.4, streak=.9), hole=skin('hole', '#07090a', 1.),
                wallc=skin('wallc', '#9a9c96' if L is LOOKS['a'] else L['top'], .6, seams=(1., 9.), edge=.5, streak=.9, dust=d), lampy=lamp('lampy2', L['lamp'], 9.), red=lamp('red2', '#ff3a22', 9.), tyre=skin('tyre', '#17191a', .85), glowe=lamp('glowe', L['lamp'], 3.),
                ore=lamp('ore', '#ff8a3a', 5.), crystal=lamp('crystal', '#4fe6ff', 6.), stone=lamp('stonel', '#e8e4d8', 3.4), oil=lamp('oil', '#c07bff', 4.))
    return s


class Deck(Work):
    """One thing on the sea: its parts, then put down whole (or tilted)."""
    def __init__(s, base, seed):
        super().__init__(seed); s.m = base.m; s.pts = []
    def put(s, at=(0, 0), tilt=None):
        for m in s.V:
            V, F = np.concatenate(s.V[m]), np.concatenate(s.F[m]); C = np.concatenate(s.C[m]) if m in s.C else None
            if tilt: V = lean(V, *tilt)
            o = K.mesh(m, V, F, s.m[m], col=C, soft=False); o.matrix_world = Matrix.Diagonal((1, 1 / SL, 1, 1))


def lean(V, cx, cy, ax, ay, dz):
    V = V - [cx, cy, 0]; a, b = math.radians(ax), math.radians(ay)
    Rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Ry = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    return V @ (Ry @ Rx).T + [cx, cy, dz]


def point(x, y, z, col, power, r=.05):
    l = bpy.data.lights.new('p', 'POINT'); l.energy, l.color, l.shadow_soft_size = power, tuple(K.lin(col)), r; o = bpy.data.objects.new('p', l); o.location = (x, y / SL, z); bpy.context.scene.collection.objects.link(o)


def rail(s, x0, y0, x1, y1, z, m='band', h=.17):
    n = max(1, round(math.hypot(x1 - x0, y1 - y0) / .5)); P = [(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) for k in range(n + 1)]
    for x, y in P: s.rod('leg2', (x, y, z), (x, y, z + h), .014, 6)
    for q in (h, h * .55): s.rod(m, (x0, y0, z + q), (x1, y1, z + q), .013, 6)


def leg(s, x, y, z1, r, kind):
    m = {'old': 'olde'}.get(kind, 'leg'); s.cyl(m, x, y, r, SEA - 1.2, z1, 20)
    for z in (SEA + .22, z1 - .12): s.cyl('leg2' if kind != 'old' else 'olde', x, y, r * 1.22, z, z + .07, 20)
    if kind != 'old': s.cyl('band', x, y, r * 1.03, z1 - .32, z1 - .2, 20)


def deck(base, d, i, L, pw):
    k, (x, gy, w, h) = d['k'], d['r']; s = Deck(base, 11 + d.get('i', i)); z = RISE if k == 'raised' else 0.; up = z * CL; y1, y0 = -gy - up, -gy - h - up; x0, x1 = x, x + w; e = .04; x0, x1, y0, y1 = x0 + e, x1 - e, y0 + e, y1 - e; R = s.rnd
    if k == 'bridge':
        long = w >= h; W = h if long else w; s.box('deck2', x0, x1, y0, y1, -.09, 0); 
        for a in ((y0, y0 + .06), (y1 - .06, y1)) if long else ((x0, x0 + .06), (x1 - .06, x1)):
            b = (x0, x1, *a) if long else (*a, y0, y1); s.box('edge', *b, -.24, .02)
        for q in np.arange(1., (w if long else h) - .4, 2.):
            for f in (.2, .8): leg(s, *((x0 + q, y0 + f * (y1 - y0)) if long else (x0 + f * (x1 - x0), y0 + q)), -.05, .07, k)
        (rail(s, x0, y0, x1, y0, 0), rail(s, x0, y1, x1, y1, 0)) if long else (rail(s, x0, y0, x0, y1, 0), rail(s, x1, y0, x1, y1, 0))
    else:
        t = {'home': .42, 'low': .20, 'raised': .30, 'old': .30}[k]; cut = {'home': 1.1, 'old': .5}.get(k, .16); mm = {'home': 'top', 'low': 'deck', 'raised': 'top', 'old': 'old2'}[k]; em = 'olde' if k == 'old' else 'edge'
        st, only = d.get('stage', 9), d.get('only')
        if st < 9 and st > 1:  # (going up: its frame, then some of its plates)
            for a in np.linspace(x0 + .05, x1 - .05, 5): s.box('edge', a - .05, a + .05, y0, y1, z - t, z - .04)
            for b in np.linspace(y0 + .05, y1 - .05, 5): s.box('edge', x0, x1, b - .05, b + .05, z - t, z - .04)
            for n in range(16):
                if st == 3 and (n * 7 + 3) % 16 < 9: a, b = x0 + (n % 4) * (x1 - x0) / 4, y0 + (n // 4) * (y1 - y0) / 4; s.slab(mm, a + .03, a + (x1 - x0) / 4 - .03, b + .03, b + (y1 - y0) / 4 - .03, z - .05, z, .04, .01)
        if st == 9 and not only: s.slab(em, x0, x1, y0, y1, z - t, z - .03, cut, .0); s.slab(mm, x0 + .02, x1 - .02, y0 + .02, y1 - .02, z - .06, z, cut, .02)
        # what lies on it: a paved middle, a painted line round, plates
        if only or st < 9: pass
        elif k == 'home':
            s.slab('topin', x0 + 1.2, x1 - 1.2, y0 + 1.2, y1 - 1.2, z - .01, z + .012, 1., .01); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            for q0, q1 in ((x0 + .35, x0 + .43), (x1 - .43, x1 - .35)): s.box('band', q0, q1, y0 + 1.3, y1 - 1.3, z, z + .006)
            for q0, q1 in ((y0 + .35, y0 + .43), (y1 - .43, y1 - .35)): s.box('band', x0 + 1.3, x1 - 1.3, q0, q1, z, z + .006)
            s.slab('edge', x0 - .12, x1 + .12, y0 - .12, y1 + .12, z - .3, z - .16, cut, .03)
        elif k == 'raised':
            for q0, q1 in ((x0 + .14, x0 + .19), (x1 - .19, x1 - .14)): s.box('band', q0, q1, y0 + .16, y1 - .16, z, z + .005)
        elif k == 'low':
            for a in np.arange(x0 + .5, x1, 1.): s.box('tyre', a - .16, a + .16, y0 - .05, y0 + .01, -.2, -.03)
        else:
            for _ in range(int(w * h / 5)): a, b = R(x0 + .7, x1 - 1.), R(y0 + .7, y1 - 1.); s.box('old', a, a + R(.3, 1.2), b, b + R(.3, 1.), z, z + .012)
            for _ in range(int(w * h / 13)):
                a, b, q = R(x0 + .8, x1 - 1.2), R(y0 + .8, y1 - 1.2), R(.25, .5); s.prism('hole', [(a + q * math.cos(v) * R(.7, 1.2), b + q * math.sin(v) * R(.7, 1.2)) for v in np.linspace(0, 6.283, 9)[:-1]], z, z + .014)
            for _ in range(int(w * h / 4)): a, b = R(x0 + .4, x1 - .4), R(y0 + .4, y1 - .4); v = R(0, 6.28); l = R(.1, .4); s.beam(s.pick('olde', 'iron2', 'steel'), (a, b, z + .04), (a + l * math.cos(v), b + l * math.sin(v), z + R(.05, .16)), .05, .05, .05)
        # legs, braces
        n = max(2, round(w / (5.2 if k == 'home' else 2.9)) + 1); r = {'home': .42, 'low': .13, 'raised': .21, 'old': .24}[k]; X = np.linspace(x0 + r * 1.4 + (.5 if k == 'home' else .12), x1 - r * 1.4 - (.5 if k == 'home' else .12), n); rows = (y0 + r * 1.5, y1 - r * 1.5)
        gone = d.get('gone', [])
        for j, b in enumerate(rows):
            for q, a in enumerate(X):
                if [q, j] in gone or only: continue
                leg(s, a, b, z - t, r, k); s.pts.append((a, b, r))
        if k in ('raised', 'home', 'old') and not only:
            bm = 'olde' if k == 'old' else 'leg2'
            for a, b in zip(X[:-1], X[1:]): s.rod(bm, (a, rows[0], z - t - .1), (b, rows[0], SEA + .2), .035, 8); s.rod(bm, (b, rows[0], z - t - .1), (a, rows[0], SEA + .2), .035, 8); s.rod(bm, (a, rows[0], SEA + .35), (b, rows[0], SEA + .35), .035, 8)
        if not only and st > 1: s.box('edge' if k != 'old' else 'olde', x0 + .1, x1 - .1, y0 + .1, y0 + .2, z - t - .12, z - t)
        # rails on its open sides, sea walls, lamps
        side = dict(n=(x0 + cut, y1 - .05, x1 - cut, y1 - .05), s=(x0 + cut, y0 + .05, x1 - cut, y0 + .05), w=(x0 + .05, y0 + cut, x0 + .05, y1 - cut), e=(x1 - .05, y0 + cut, x1 - .05, y1 - cut))
        for q in d.get('rail', 'nesw' if k == 'home' else ''): rail(s, *side[q], z)
        for q in d.get('wall', ''):
            a, b, c, e_ = side[q]; hz = .62; o = {'n': (0, 1), 's': (0, -1), 'e': (1, 0), 'w': (-1, 0)}[q]; ln = max(abs(c - a), abs(e_ - b)); N = round(ln)
            for v in range(N):
                f0, f1 = v / N, (v + 1) / N - .02; p = lambda f, out, zz: (a + (c - a) * f + o[0] * out, b + (e_ - b) * f + o[1] * out, zz)
                A = [p(f0, .10, z - .1), p(f1, .10, z - .1), p(f1, .16, z + hz), p(f0, .16, z + hz)]; B = [p(f0, -.22, z - .1), p(f1, -.22, z - .1), p(f1, .02, z + hz), p(f0, .02, z + hz)]
                s.add('wallc', A + B, [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [3, 2, 6], [3, 6, 7], [0, 4, 5], [0, 5, 1], [0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2]]); s.add('band', [p(f0, .0, z + hz + .004), p(f1, .0, z + hz + .004), p(f1, .06, z + hz + .004), p(f0, .06, z + hz + .004)], [[0, 1, 2], [0, 2, 3]])
        for px, py in d.get('lamps', []):
            a, b = x + px, -gy - py - up; s.rod('leg2', (a, b, z), (a, b, z + .55), .018, 8); s.rod('leg2', (a, b, z + .55), (a + .12, b, z + .57), .014, 6); s.box('lampy', a + .06, a + .18, b - .035, b + .035, z + .545, z + .56)
            if not d.get('dark'): point(a + .12, b, z + .5, L['lamp'], L['lp'] * pw)
        for px, py in d.get('red', []):
            a, b = x + px, -gy - py - up; s.ball('red', (a, b, z + .08), .05, 10); point(a, b, z + .2, '#ff3a22', 10 * pw)
        for px, py, hh in d.get('rod', []):
            a, b = x + px, -gy - py - up; s.slab('edge', a - .28, a + .28, b - .28, b + .28, z, z + .12, .08, .02)
            for v in range(4): q = (1, 1, -1, -1)[v], (1, -1, 1, -1)[v]; s.rod('steel', (a + .2 * q[0], b + .2 * q[1], z + .1), (a + .04 * q[0], b + .04 * q[1], z + hh * .8), .022, 6)
            for v in np.linspace(.15, .8, 7): c = .2 - .16 * v / .8; [s.rod('steel', (a + c * q0, b + c * q1, z + hh * v), (a + c * r0, b + c * r1, z + hh * v), .012, 6) for q0, q1, r0, r1 in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1))]
            s.rod('steel', (a, b, z + hh * .78), (a, b, z + hh), .02, 8)
            for v in (.62, .7, .78): s.cyl('orange', a, b, .13 - .05 * (v - .62) / .16, z + hh * v, z + hh * v + .05, 18)
            s.ball('lampy', (a, b, z + hh), .06, 12); point(a, b, z + hh + .05, L['lamp'], 14 * pw)
        for px, py in d.get('crane', []):
            a, b = x + px, -gy - py - up; s.cyl('olde', a, b, .3, z, z + .2, 20); s.beam('olde', (a, b, z + .1), (a, b + .01, z + 1.5), .2, .16, .2); s.beam('band', (a - .4, b, z + 1.45), (a + 2.1, b - .3, z + .9), .14, .08, .16, .08); s.rod('steel', (a + 2., b - .3, z + .92), (a + 2., b - .3, z + .2), .012); s.box('olde', a + 1.8, a + 2.2, b - .5, b - .1, z, z + .25)
        for px, py, c in d.get('crate', []):
            a, b = x + px, -gy - py - up; s.box(c, a - .26, a + .26, b - .17, b + .17, z, z + .3); s.box('steel', a - .27, a + .27, b - .18, b + .18, z + .13, z + .16)
        for px, py in d.get('tray', []):
            a, b = x + px, -gy - py - up; s.slab('edge', a - .47, a + .47, b - .44, b + .44, z, z + .11, .06, .015); s.box('soil2', a - .41, a + .41, b - .38, b + .38, z + .10, z + .115)
            for _ in range(110): q = R(.012, .04); s.ball('soil2', (a + R(-.38, .38), b + R(-.35, .35), z + .115), q, 8)
            for v in (-.2, .2): s.rod('steel', (a - .46, b + v, z + .115), (a + .46, b + v, z + .115), .009, 6)
        if d.get('grow'):
            a0, b0, gw, gh = d['grow']
            for r_ in range(gh):
                for c in range(gw):
                    a, b = x + a0 + c, -gy - b0 - r_ - up; s.slab('edge', a - .46, a + .46, b - .42, b + .42, z, z + .13, .05, .01); s.box('soil2', a - .4, a + .4, b - .36, b + .36, z + .12, z + .14)
                    for row in np.linspace(-.27, .27, 4): [s.leaves((a + q, b + row, z + .2), (.07, .05, .09), 26, .05, s.pick('#6f9a3a', '#7fa845', '#5d8a34')) for q in np.linspace(-.33, .33, 6)]
    if d.get('broken'):
        for a, b, r in s.pts: s.ball('stone2', (a, b, SEA), .01)
    tl = d.get('tilt'); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; s.put(tilt=(cx, cy, *tl) if tl else None); return s.pts


# ------------------------------------------------------------------------------------------------- the sea
LOOP = None  # (0..1: how far through its loop the sea is: 3.6 s of sea, and no ripple goes by more than twice in it, so each picture is much like the one before)


def field(n, size, wind, seed, lo, hi, turn=3):
    """A square of wind sea that repeats: its height and the way its points are drawn to the crests, both 1 in size."""
    R = np.random.default_rng(seed); k = np.fft.fftfreq(n, size / n) * 2 * math.pi; kx, ky = np.meshgrid(k, k); q = np.hypot(kx, ky); q[0, 0] = 1
    c = np.clip((kx * wind[0] + ky * wind[1]) / q, 0, 1) ** turn + .04; lam = 2 * math.pi / q; P = np.exp(-(lam / hi) ** 2) * (1 - np.exp(-(lam / lo) ** 2)) * c / q ** 3.4
    H = np.sqrt(P) * (R.normal(size=(n, n)) + 1j * R.normal(size=(n, n))); H[0, 0] = 0; h = np.fft.ifft2(H).real; g = 1 / h.std()
    if LOOP is not None: H = H * np.exp(-2j * math.pi * LOOP * np.minimum(2, np.round(np.sqrt(9.8 * q * .55) * 3.6 / (2 * math.pi)))); H = H * 1.; h = np.fft.ifft2(H).real
    return h * g, np.fft.ifft2(1j * kx / q * H).real * g, np.fft.ifft2(1j * ky / q * H).real * g


def sea(c, L, legs, res):
    x, gy, w, h = c['reg']; m = 2.5; tile = c.get('tile'); X, Y = np.meshgrid(np.arange(x - m, x + w + m, res), np.arange(-gy - h - m, -gy + m + 1.5, res)); n = 1024; size = tile or 40.
    amp, wind = c.get('amp', .17), c.get('wind', (.45, -.9)); H, U, V = field(n, size, wind, c.get('seed', 5), .9, 4.6, 5); H2, U2, V2 = field(n, size, (wind[0] + .25, wind[1]), 9, .16, 1.5, 3)
    at = lambda A: ndimage.map_coordinates(A, [(Y / size * n) % n, (X / size * n) % n], order=1, mode='grid-wrap'); z, u, v = at(H) * amp + at(H2) * amp * .30, at(U) * amp + at(U2) * amp * .30, at(V) * amp + at(V2) * amp * .30; ch = 1.0
    u, v = u * ch, v * ch; f = lambda A, ax: np.gradient(A, res, axis=ax); J = (1 + f(u, 1)) * (1 + f(v, 0)) - f(u, 0) * f(v, 1); q = np.sort(J[::4, ::4].ravel()); foam = K.smooth(q[int(len(q) * .17)], q[int(len(q) * .03)], J) * .95
    small = K.noise(X * 1.5, Y * 1.5, 0, 3, 5) if False else ndimage.zoom(np.random.default_rng(2).normal(size=(max(2, X.shape[0] // 7 + 2), max(2, X.shape[1] // 7 + 2))), 7.2, order=1)[:X.shape[0], :X.shape[1]]
    a_ = math.atan2(wind[1], wind[0]); al, ac = X * math.cos(a_) + Y * math.sin(a_), -X * math.sin(a_) + Y * math.cos(a_)  # along the wind, across it
    rs = np.random.default_rng(4).normal(size=(256, 256)); rs = ndimage.zoom(rs, 1); lay = lambda p, q_, o: ndimage.map_coordinates(rs, [(al / p + o) % 256, (ac / q_ + o) % 256], order=3, mode='grid-wrap')
    if tile: S1, S2 = (field(n, tile, wind, q_, a_1, b_1, 9)[0] for q_, a_1, b_1 in ((31, .5, 2.2), (32, .2, .9))); lay = lambda p, q_, o: at(S1 if p > 2 else S2)
    if tile: rs2 = np.random.default_rng(2).normal(size=(64, 64)); small = ndimage.map_coordinates(rs2, [(Y / tile * 64) % 64, (X / tile * 64) % 64], order=1, mode='grid-wrap')
    streak = K.smooth(.55, 1.7, lay(3.2, .20, 0) + .7 * lay(1.3, .10, 50) + .45 * at(H) - .35); foam = np.maximum(foam, streak * c.get('streak', .42)); trail = ndimage.shift(foam, (0, 0)); foam = np.maximum(foam, ndimage.uniform_filter1d(foam, max(3, int(.5 / res)), axis=0) * .8)
    for gw in c.get('wave', []):  # the giant one: a long crest coming down the picture, its front steep and white
        ax = Y if gw['from'] in 'ns' else X; along = X if gw['from'] in 'ns' else Y; sg = -1 if gw['from'] in 'ne' else 1  # it moves toward sg
        c0 = (-gw['at'] if gw['from'] in 'ns' else gw['at']) + .28 * np.sin(along * (6 * math.pi / tile if tile else .55) + 1) + .16 * np.sin(along * (14 * math.pi / tile if tile else 1.37)); d = (ax - c0) * sg; hh = gw.get('high', 1.7) * (1 + .10 * np.sin(along * (10 * math.pi / tile if tile else .9))); a, b = gw.get('to', (-1e9, 1e9)); hh = hh * K.smooth(a, a + 3, along) * (1 - K.smooth(b - 3, b, along))
        P = np.where(d > 0, np.exp(-(d / .62) ** 2), np.exp(-(d / 2.3) ** 2)); z = z * (1 - .5 * P) + hh * P; ov = .55 * hh * P ** 3
        if gw['from'] in 'ns': v = v + sg * ov
        else: u = u + sg * ov
        n2 = small * .10; foam = np.maximum(foam, K.smooth(.66, .98, P + n2 * .9) * .95); foam = np.maximum(foam, K.smooth(.10, .5, P + n2) * (d > 0) * (.25 + .35 * K.smooth(-.4, .8, small))); foam = np.maximum(foam, K.smooth(-7, -1, d) * (d < 0) * K.smooth(.2, 1.4, small + at(H) * .5) * .75)
    for a0, b0, w0, h0, top in c.get('dry', []):
        k = K.smooth(-.25, .1, X + u - a0) * K.smooth(-.25, .1, a0 + w0 - X - u) * K.smooth(-.25, .1, Y + v + b0 + h0) * K.smooth(-.25, .1, -b0 - Y - v); z = np.where(k > 0, z * (1 - k) + np.minimum(z, top) * k, z); foam = foam * (1 - .8 * k)
    for a, b, r in legs:  # white water at the legs
        d = np.hypot(X - a, (Y - b)); foam = np.maximum(foam, np.clip(1.25 - (d - r) / (.30 + r * .5) + small * .22, 0, 1) * .95); wake = np.hypot((X - a - wind[0] * .5) / .5, (Y - b - wind[1] * .5) / .55); foam = np.maximum(foam, np.clip(1 - wake / (.7 + r) + small * .18, 0, 1) * .8)
    for a, b, r, k in c.get('froth', []): d = np.hypot(X - a, Y + b) / r; foam = np.maximum(foam, np.clip(1.15 - d + small * .25, 0, 1) * k); z = z + .25 * np.exp(-((d - .8) / .25) ** 2) * k
    for a, b, r in c.get('slick', []): d = np.hypot((X - a) / 1.3, Y + b) / r; k = 1 - K.smooth(.7, 1.05, d + small * .06); z *= 1 - .75 * k; foam *= 1 - .92 * k
    foam = np.clip(ndimage.gaussian_filter(foam, .6), 0, 1)[..., None]; t = K.smooth(-.4, 2.6, z / amp)[..., None]; col = np.array(L['sea']) * (1 - t) + np.array(L['crest']) * t
    pts = np.stack([X + u, Y + v, SEA + z], -1); F = K.quads(*X.shape); C = np.concatenate([foam, t, foam * 0], -1)
    M = K.Mat('sea'); p = M.n('BsdfPrincipled'); at_ = M.n('VertexColor', layer_name='Col'); sp = M.n('SeparateColor'); M.l(at_.outputs[0], sp.inputs[0]); nz = M.n('TexNoise'); nz.inputs['Scale'].default_value, nz.inputs['Detail'].default_value, nz.inputs['Roughness'].default_value = 4.2, 10, .74; tc = M.n('NewGeometry'); M.l(tc.outputs['Position'], nz.inputs['Vector'])
    def mth(op, a, b): o = M.n('Math', operation=op); [M.l(v, o.inputs[i]) if hasattr(v, 'links') else setattr(o.inputs[i], 'default_value', v) for i, v in enumerate((a, b))]; return o.outputs[0]
    def rng(v, a, b): o = M.n('MapRange'); o.interpolation_type = 'SMOOTHSTEP'; [setattr(o.inputs[i], 'default_value', q) for i, q in ((1, a), (2, b), (3, 0), (4, 1))]; M.l(v, o.inputs[0]); return o.outputs[0]
    lace = rng(mth('ADD', sp.outputs[0], mth('MULTIPLY', mth('SUBTRACT', nz.outputs[0], .5), 2.6)), .42, .80); lace = mth('MULTIPLY', lace, rng(sp.outputs[0], .02, .2))
    def mx(f, a, b): o = M.n('Mix', data_type='RGBA'); [M.l(v, o.inputs[i]) if hasattr(v, 'links') else setattr(o.inputs[i], 'default_value', (*v, 1)) for i, v in ((0, f), (6, a), (7, b))]; return o.outputs[2]
    M.l(mx(lace, mx(sp.outputs[1], L['sea'], L['crest']), L['foam']), p.inputs['Base Color']); M.l(mth('ADD', mth('MULTIPLY', lace, .55), .13), p.inputs['Roughness']); p.inputs['Specular IOR Level'].default_value = .5
    rp = M.n('TexNoise'); rp.inputs['Scale'].default_value, rp.inputs['Detail'].default_value = 2.6, 6; mp = M.n('Mapping'); mp.inputs['Rotation'].default_value = (0, 0, -math.atan2(wind[1], wind[0])); mp.inputs['Scale'].default_value = (2.6, .9, 1.); M.l(tc.outputs['Position'], mp.inputs['Vector']); M.l(mp.outputs[0], rp.inputs['Vector']); b = M.n('Bump'); b.inputs['Distance'].default_value = c.get('ripple', .05); M.l(rp.outputs[0], b.inputs['Height']); M.l(b.outputs[0], p.inputs['Normal']); M.l(p.outputs[0], M.out.inputs[0])
    o = K.mesh('sea', pts.reshape(-1, 3), F, M.m, col=C.reshape(-1, 3), soft=True); o.matrix_world = Matrix.Diagonal((1, 1 / SL, 1, 1))


def spray(base, c, L):
    s = Deck(base, 77); s.m['drop'] = skin('drop', '#dfe8ea', .5, tone=.05, grime=0, edge=0)
    for x, gy, z0, w, hh, n, ox, oy in c.get('spray', []):
        for _ in range(n * 3):
            t = s.R.random() ** .8; a = s.R.normal(0, w); up = hh * t * math.exp(-(a / w) ** 2 * .35) * s.rnd(.6, 1.); r = s.rnd(.006, .026) * (1.15 - t * .6); s.ball('drop', (x + a + ox * t * s.rnd(.4, 1.), -gy + oy * t * s.rnd(.4, 1.) + s.R.normal(0, .16), z0 + up), r, 5)
    if s.V: s.put()


def buoy(base, q, L, pw):
    kind, x, gy = q; s = Deck(base, 7); y = -gy; r = s.rnd
    s.lathe('tyre', x, y, [(0, SEA - .1), (.34, SEA), (.40, SEA + .12), (.30, SEA + .22), (0, SEA + .22)], 24); s.lathe('band', x, y, [(0, SEA + .2), (.22, SEA + .2), (.16, SEA + .75), (0, SEA + .75)], 20); s.cyl(kind, x, y, .15, SEA + .46, SEA + .60, 20); s.ball(kind, (x, y, SEA + .85), .10, 14)
    col = dict(ore='#ff8a3a', crystal='#4fe6ff', stone='#e8e4d8', oil='#b56cff')[kind]; point(x, y, SEA + 1., col, 26 * pw, .1)
    for a in np.linspace(0, 6.283, 9)[:-1]: s.ball(kind, (x + 1.25 * math.cos(a), y + 1.25 * math.sin(a), SEA + .22), .06, 8)
    s.put()


def main(js, out):
    t0 = time.time(); c = json.load(open(js)) if isinstance(js, str) else js; L = LOOKS[c['v']] | c.get('L', {}); K.clean(); base = mats(L); base.m['soil2'] = skin('soil2', '#2e261c', 1.); base.m['stone2'] = base.m['stonex'] if 'stonex' in base.m else base.m['dark']; pw = c.get('pw', 1.)
    legs = []
    for i, d in enumerate(c['decks']): legs += deck(base, d, i, L, pw)
    for q in c.get('spots', []): buoy(base, q, L, pw)
    if not c.get('nosea'): sea(c, L, legs, c.get('res', .05))
    spray(base, c, L)
    if c.get('hold'):  # (nothing shows below the water)
        o = K.mesh('hold', [[-60, -60, SEA - .04], [60, -60, SEA - .04], [60, 60, SEA - .04], [-60, 60, SEA - .04]], [[0, 1, 2, 3]], base.m['dark'], soft=False); o.is_holdout = True; o.visible_shadow = False
    if c.get('after'): c['after'](bpy, K, base)
    from mathutils import Vector
    def sun(d, e, col, a): l = bpy.data.lights.new('sun', 'SUN'); l.energy, l.color, l.angle = e, col, a; o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    sun((-1., .62, 1.35), L['sun'], L['hue'], .12); sun((-.55, -1., .55), L['fill'], (.8, .9, 1.), .9); K._world(dict(sun=(-1, .85, 1.75)), np.array(L['sky']))
    for x, gy, z, col, p in c.get('glow', []): point(x, -gy, z, col, p, .2)
    x, gy, w, h = c['reg']; px = c['ppt']; T.snap(round(w * px), round(h * px), w, (x + w / 2, -gy - h / 2), c.get('n', 16), c.get('over', 1), .55).save(out); print(os.path.basename(out), round(time.time() - t0, 1), 's', flush=True)


if __name__ == '__main__': main(*sys.argv[1:3])
