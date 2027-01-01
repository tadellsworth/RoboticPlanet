"""The mining lamp for Blackrock's darkness, three looks to choose from (for the owner, Jan 1 2027).

    python minelamp.py <out> <a|b|c>-<hero|game>[-t1][-<light color>] ... [quick]

a: Miner's Lantern (an iron crook with one big brass and glass lantern), b: Work Light (a yellow tripod, two caged floods and a beacon),
c: Pit Prop (two mine timbers and a beam, a string of caged bulbs under it). One unit is one tile, x east, y north, z up."""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stevedore as W, town as T, kit as K, blackrock as BR
skin, lamp, unit, TAU = W.skin, W.lamp, W.unit, W.TAU
# the lamp's glass and the light it throws
LIGHT = dict(orange=('#ff8a2c', (1, .36, .085)), amber=('#ffc02e', (1, .60, .12)), warm=('#ffdcae', (1, .76, .48)), cold=('#cfe6ff', (.66, .84, 1)), red=('#ff2a1c', (1, .07, .04)), green=('#7dff6a', (.34, 1, .26)))


def foot(q, r=.13):
    q.lathe('steel2', 0, 0, [(0, 0), (r, 0), (r, .022), (r * .86, .034), (0, .034)], 8)
    for k in range(4): a = k * TAU / 4 + TAU / 8; q.lathe('dark', r * .70 * math.cos(a), r * .70 * math.sin(a), [(0, .034), (.014, .034), (.014, .048), (0, .050)], 6)


def caged(q, c, r=.042, h=.10, up=None):
    """A bulb in a wire cage hanging from c."""
    x, y, z = c; q.lathe('dark', x, y, [(0, z - .030), (r * .9, z - .030), (r * .75, z), (0, z + .012)], 16); q.lathe('hot', x, y, [(0, z - .03 - h * .82), (r * .42, z - .03 - h * .70), (r * .60, z - .03 - h * .42), (r * .36, z - .03), (0, z - .03)], 16)
    for k in range(6):
        a = k * TAU / 6; d = np.array((math.cos(a), math.sin(a), 0)); P = [np.array(c) + d * r * f + (0, 0, -.03 - h * g) for f, g in ((.85, 0), (1.05, .45), (.75, .85), (0, 1.02))]
        for u, v in zip(P[:-1], P[1:]): q.rod('dark', u, v, .0042, 6)
    t = np.linspace(0, TAU, 19); q.path('dark', [np.array((x + r * 1.05 * math.cos(k), y + r * 1.05 * math.sin(k), z - .03 - h * .45)) for k in t], .0042, 6)


def lantern(q):
    """a"""
    foot(q); q.lathe('iron', 0, 0, [(0, .03), (.034, .03), (.030, .10), (.021, .14), (.019, .78), (0, .78)], 14)
    for z in (.20, .52): q.lathe('brass', 0, 0, [(.019, z), (.029, z + .004), (.029, z + .022), (.019, z + .026)], 16)
    q.box('team', -.016, .016, -.028, -.018, .32, .40)
    P = [np.array((.15 - .15 * math.cos(a), 0, .78 + .15 * math.sin(a))) for a in np.linspace(0, math.pi * .97, 13)]; q.path('iron', P, .017, 12); q.rod('iron', (.02, 0, .60), (.13, 0, .86), .010, 8)
    x, z = .295, .74; q.path('brass', [(x, 0, z + .035), (x - .03, 0, z + .015), (x - .03, 0, z - .01), (x, 0, z - .03)], .007, 8); q.path('brass', [(x, 0, z + .035), (x + .03, 0, z + .015), (x + .03, 0, z - .01), (x, 0, z - .03)], .007, 8)
    f = lambda m, prof: q.lathe(m, x, 0, [(r * 1.25, z - .03 - (1 - h) * .36) for r, h in prof], 28)
    f('brass', [(0, 1), (.018, 1), (.026, .95), (.050, .90), (.060, .84), (.060, .80), (0, .80)][::-1])                                  # its hood
    f('dark', [(0, .58), (.046, .58), (.044, .80), (0, .80)])                                                                             # the gauze chimney
    for h in (.63, .69, .75): f('brass', [(.0455, h), (.0485, h + .005), (.0485, h + .012), (.0455, h + .017)])
    f('brass', [(0, .53), (.066, .53), (.066, .58), (0, .59)]); f('brass', [(0, 0), (.052, 0), (.066, .03), (.066, .17), (.058, .20), (0, .20)])
    f('amber', [(.046, .20), (.050, .36), (.046, .53)]); f('hot', [(0, .20), (.020, .22), (.026, .33), (.012, .46), (0, .50)])
    for k in range(5): a = k * TAU / 5 + .3; q.rod('brass', (x + .077 * math.cos(a), .077 * math.sin(a), z - .03 - .80 * .36), (x + .077 * math.cos(a), .077 * math.sin(a), z - .03 - .44 * .36), .0065, 8)
    return [(x + .12 * math.cos(a), .12 * math.sin(a), z - .24) for a in (.8, 2.4, 3.9, 5.5)]


def work(q):
    """b"""
    top = np.array((0, 0, .60))
    for k in range(3):
        a = k * TAU / 3 - math.pi / 2; e = np.array((.23 * math.cos(a), .23 * math.sin(a), .02)); q.rod('haz', top, e, .017, 10); q.lathe('dark', e[0], e[1], [(0, 0), (.036, 0), (.030, .022), (0, .026)], 12); m = top * .45 + e * .55; q.rod('steel', m, (0, 0, .30), .009, 8)
    q.lathe('dark', 0, 0, [(0, .55), (.038, .55), (.042, .62), (.026, .65), (0, .65)], 16); q.lathe('steel', 0, 0, [(0, .28), (.022, .28), (.022, .32), (0, .32)], 12); q.lathe('steel', 0, 0, [(0, .30), (.014, .30), (.014, .86), (0, .86)], 14)
    q.box('haz', -.22, .22, -.016, .016, .80, .832)
    for s in (-1, 1):
        c = np.array((s * .135, -.01, .87)); d = unit((s * .28, -1, -.42)); u = unit(np.cross(d, (0, 0, 1))); v = np.cross(u, d)
        def block(m, a0, a1, w, h):
            V = [c + d * a + u * i * w + v * j * h for a in (a0, a1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; q.add(m, V, [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]])
        block('dark', -.05, .035, .088, .066); block('hot', .035, .042, .074, .052); [block('steel2', -.066 - .012 * k, -.058 - .012 * k, .07 - .008 * k, .05 - .006 * k) for k in range(3)]
        for t in (-.6, 0, .6): q.rod('dark', c + d * .052 + u * t * .075 - v * .060, c + d * .052 + u * t * .075 + v * .060, .0045, 6)
        for t in (-.5, .5): q.rod('dark', c + d * .052 + v * t * .055 - u * .082, c + d * .052 + v * t * .055 + u * .082, .0045, 6)
    q.lathe('dark', 0, 0, [(0, .85), (.030, .85), (.030, .872), (0, .876)], 16); q.lathe('hot', 0, 0, [(0, .872), (.023, .872), (.023, .915), (.012, .935), (0, .938)], 16)
    q.lathe('steel2', .0, -.02, [(0, .02), (.060, .02), (.060, .14), (.048, .155), (0, .155)], 20); q.box('team', -.03, .03, -.088, -.076, .06, .11); q.path('dark', [(.02, -.02, .15), (.045, 0, .24), (.018, 0, .36), (.022, 0, .62), (.016, 0, .80)], .007, 8)
    return [(-.20, -.26, .74), (.20, -.26, .74)]


def prop(q):
    """c"""
    R = np.random.default_rng(4)
    def log(m, a, b, r, n=9):
        a, b = np.array(a, float), np.array(b, float); t = unit(b - a); u = unit(np.cross(t, (0, 1., 0) if abs(t[1]) < .9 else (1., 0, 0))); w = np.cross(t, u); k = 7; V = []
        for i in range(k): g = R.uniform(.93, 1.06, n); V += [a + (b - a) * i / (k - 1) + (u * math.cos(j * TAU / n) + w * math.sin(j * TAU / n)) * r * g[j] for j in range(n)]
        V += [a, b]; F = [f for i in range(k - 1) for j in range(n) for l in [(j + 1) % n] for f in ((i * n + j, i * n + l, i * n + n + l), (i * n + j, i * n + n + l, i * n + n + j))]; e = (k - 1) * n
        q.add(m, V, F + [(k * n, (j + 1) % n, j) for j in range(n)] + [(k * n + 1, e + j, e + (j + 1) % n) for j in range(n)])
    for s in (-1, 1):
        log('wood', (s * .33, 0, .0), (s * .285, 0, .74), .050); log('wood2', (s * .295, 0, .50), (s * .13, 0, .75), .028, 8)
        for z in (.10, .60): q.lathe('iron', s * (.33 - .045 * z / .74), 0, [(.050, z), (.059, z), (.059, z + .035), (.050, z + .035)], 18)
        q.box('iron', *sorted((s * .235, s * .335)), -.062, .062, .70, .715); q.box('slab', *sorted((s * .26, s * .40)), -.07, .07, 0, .025); q.box('team', *sorted((s * .297, s * .333)), -.058, -.048, .34, .40)
    log('wood', (-.43, 0, .79), (.43, 0, .79), .055)
    X = (-.21, 0, .21); W_ = [(-.40, -.06, .80)]
    for i, x in enumerate(X): W_ += [(x - .07, -.066, .735), (x, -.068, .752), (x + .05, -.066, .735)]
    q.path('dark', W_ + [(.40, -.06, .80), (.37, -.065, .60), (.385, -.055, .10), (.45, -.05, .02)], .0065, 8)
    for i, x in enumerate(X): z = .70 - .03 * (i == 1); q.rod('dark', (x, -.068, .76), (x, -.068, z), .005, 6); caged(q, (x, -.068, z), .050, .125)
    return [(x, -.13, .60) for x in X]


LOOKS = dict(a=lantern, b=work, c=prop)


def make(look, team, color='orange'):
    q = BR.Lot(team); d = ('#4a4b50', .3)
    q.m.update(iron=skin('iron', '#2b2d31', .55, .6, dust=d, edge=.8, tone=.3), brass=skin('brass', '#b07a2e', .32, .9, dust=d, edge=.8, tone=.3), wood=skin('wood', '#6b4a2c', .85, dust=d, edge=.6, tone=.5, streak=.9), wood2=skin('wood2', '#54391f', .85, dust=d, edge=.6, tone=.5, streak=.9),
               hot=lamp('hot', LIGHT[color][0], 6), amber=lamp('amber', LIGHT[color][0], 5.5), rock=skin('rock', '#25272b', .8, edge=.9, tone=.5), quartz=skin('quartz', '#d6dadd', .4, edge=.5, tone=.2))
    q.m['team'] = lamp('team', BR.TEAMS[team], .9); return q, LOOKS[look](q)


def shot(name, out, quick):
    import bpy
    from scipy.spatial import ConvexHull
    look, view, *o = name.split('-'); K.clean(); color = next((k for k in LIGHT if k in o), 'orange'); q, L = make(look, 1 if 't1' in o else 0, color); hero = view == 'hero'
    T.LEAN = math.radians(30 if hero else 57); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); turn = math.radians(24) if hero else 0.; c, s = math.cos(turn), math.sin(turn)
    q.flush(turn); T.light(hero)
    for b in bpy.data.objects:
        if b.type == 'LIGHT': b.data.energy *= .55 if hero else .5
    for p in L:                                                            # the light it gives
        e = bpy.data.lights.new('glow', 'POINT'); e.energy, e.color, e.shadow_soft_size = (75 if hero else 26) / len(L), LIGHT[color][1], .05; b = bpy.data.objects.new('glow', e); b.location = (p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]); bpy.context.scene.collection.objects.link(b)
    g = K.mesh('ground', [[-60, -60, 0], [60, -60, 0], [60, 60, 0], [-60, 60, 0]], [[0, 1, 2, 3]], skin('ground', '#55565b', .95, tone=.35), soft=False); g.is_shadow_catcher = not hero
    if hero:
        R = np.random.default_rng(11); r = W.Kit() if hasattr(W, 'Kit') else BR.Lot(0); r.m.update(rock=q.m['rock'], quartz=q.m['quartz'])
        for k in range(120):                                               # black rock behind, and a few stones
            far = k < 75; x = R.uniform(-1.9, 1.9) if far else R.uniform(-1.4, 1.4); y = R.uniform(.95, 1.5) + .22 * abs(x) * 0 if far else R.uniform(-.8, .9); a = R.uniform(.18, .42) if far else R.uniform(.015, .055)
            if not far and math.hypot(x, y) < .5: continue
            V = [np.array((x, y, R.uniform(.0, .75) if far else 0)) + unit(R.normal(size=3)) * a * R.uniform(.75, 1.1) for _ in range(1)]; z0 = V[0][2]; V = [np.array((x, y, z0)) + unit(R.normal(size=3)) * a * R.uniform(.75, 1.1) for _ in range(15)]
            h = ConvexHull(V); m = np.mean(V, 0); r.add('quartz' if k % 11 == 0 else 'rock', V, [(f if np.dot(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]), V[f[0]] - m) > 0 else f[::-1]) for f in h.simplices])
        r.flush(0.)
    w, h, wide, at = (1100, 860, 1.75, (0, .36)) if hero else (256, 256, 1.3, (0, .26))
    k = 2 if quick and hero else 1; T.snap(w // k, h // k, wide, at, 12 if quick else 24, 1, .8).save(f'{out}/{name}.png'); print(name, flush=True)


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for n in sys.argv[2:]:
        if n != 'quick': shot(n, sys.argv[1], 'quick' in sys.argv)
