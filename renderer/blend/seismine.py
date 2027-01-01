"""Blackrock's Seismic Charge: a mine sunk in the cave floor that brings an enemy dig down (the owner, Jan 1 2027).

    python seismine.py <out> <hero|game>[-t1] ... [quick]
    python seismine.py <out> install                 ...into art/blackrock as charge@<team>.webp

A steel drum in a collar of cracked floor, three probes driven into the rock round it, wired to it. One unit is one tile, x east, y north, z up."""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stevedore as W, town as T, kit as K, blackrock as BR
skin, lamp, unit, TAU = W.skin, W.lamp, W.unit, W.TAU


def charge(q):
    from scipy.spatial import ConvexHull
    R = np.random.default_rng(23)
    # the broken floor it was sunk into: slabs heaved up round the hole, and crumbs
    def rock(m, x, y, z, r, flat=1.):
        V = [np.array((x, y, z)) + unit(R.normal(size=3)) * (r, r, r * flat) * R.uniform(.72, 1.1) for _ in range(14)]; h = ConvexHull(V); c = np.mean(V, 0)
        q.add(m, V, [(f if np.dot(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]), V[f[0]] - c) > 0 else f[::-1]) for f in h.simplices])
    for k in range(15): a = k * TAU / 15 + R.uniform(-.12, .12); d = R.uniform(.335, .375); rock('rock' if k % 5 else 'quartz', d * math.cos(a), d * math.sin(a), .008, R.uniform(.05, .085), .62)
    for k in range(34): a = R.uniform(0, TAU); d = R.uniform(.36, .50); rock('rock' if k % 6 else 'quartz', d * math.cos(a), d * math.sin(a), .004, R.uniform(.010, .030), .8)
    # the collar, striped, and the drum
    q.lathe('dark', 0, 0, [(0, .0), (.325, .0), (.325, .050), (.300, .066), (.235, .066), (.235, .02), (0, .02)], 48)
    n = 20
    for k in range(n):
        a0, a1 = k * TAU / n, (k + .5) * TAU / n; P = [(r * math.cos(a), r * math.sin(a), z) for z in (.060, .0705) for r, a in ((.245, a0), (.300, a0), (.300, (a0 + a1) / 2), (.300, a1), (.245, a1), (.245, (a0 + a1) / 2))]
        q.add('haz', [np.array(p) for p in P], [[6, 7, 8], [6, 8, 11], [8, 9, 11], [9, 10, 11]] + [[i, (i + 1) % 6, 6 + (i + 1) % 6] for i in range(6)] + [[i, 6 + (i + 1) % 6, 6 + i] for i in range(6)])
    q.lathe('steel2', 0, 0, [(0, .02), (.222, .02), (.222, .120), (.206, .142), (.150, .152), (0, .152)], 48)
    q.lathe('team', 0, 0, [(.2225, .082), (.2275, .084), (.2275, .104), (.2225, .106)], 48)
    for k in range(8): a = k * TAU / 8 + .2; x, y = .180 * math.cos(a), .180 * math.sin(a); q.lathe('dark', x, y, [(0, .140), (.017, .140), (.017, .158), (.011, .164), (0, .164)], 6)
    q.lathe('leaf', 0, 0, [(0, .150), (.128, .150), (.120, .176), (.085, .186), (0, .186)], 36)
    for k in range(4): a = k * TAU / 4 + TAU / 8; d = np.array((math.cos(a), math.sin(a), 0)); q.rod('steel', d * .120 + (0, 0, .172), d * .060 + (0, 0, .192), .010, 8)
    # its arming light, caged
    q.lathe('dark', 0, 0, [(0, .184), (.052, .184), (.048, .202), (0, .204)], 24); q.lathe('arm', 0, 0, [(0, .200), (.034, .200), (.034, .226), (.022, .246), (0, .252)], 24)
    for k in range(4):
        a = k * TAU / 4; d = np.array((math.cos(a), math.sin(a), 0)); P = [d * .046 + (0, 0, .200), d * .047 + (0, 0, .236), d * .026 + (0, 0, .264), np.array((0, 0, .270))]
        for u, v in zip(P[:-1], P[1:]): q.rod('dark', u, v, .0055, 6)
    # the probes, and their wires
    for k in range(3):
        a = k * TAU / 3 + math.pi / 2 + .5; d = np.array((math.cos(a), math.sin(a), 0)); p = d * .435
        q.rod('steel', p - (0, 0, .02), p + d * .03 + (0, 0, .19), .015, 12); e = p + d * .03 + (0, 0, .19); q.turn('dark', e, e + unit(d * .03 + (0, 0, .19)), [(.028, -.012), (.028, .030), (.018, .040), (0, .042)], 14); q.turn('glow', e, e + unit(d * .03 + (0, 0, .19)), [(.029, .004), (.031, .006), (.031, .014), (.029, .016)], 14)
        q.hose(tuple(e + (0, 0, .02)), tuple(d * .36 + (-d[1] * .05, d[0] * .05, .075)), tuple(d * .28 + (-d[1] * .05, d[0] * .05, .085)), tuple(d * .215 + (0, 0, .115)), r=.010)
    return [(0, 0, .34)]


def shot(name, out, quick):
    import bpy
    K.clean(); hero = name.startswith('hero'); q = BR.Lot(1 if 't1' in name else 0); d = ('#4a4b50', .3)
    q.m.update(rock=skin('rock', '#2c2e33', .85, edge=.9, tone=.5), quartz=skin('quartz', '#c9ced2', .45, edge=.5, tone=.2), arm=lamp('arm', '#ff2a1c', 5)); q.m['team'] = lamp('team', BR.TEAMS[1 if 't1' in name else 0], 1.3)
    L = charge(q); T.LEAN = math.radians(30 if hero else 57); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); q.flush(math.radians(20) if hero else 0.); T.light(hero)
    for b in bpy.data.objects:
        if b.type == 'LIGHT': b.data.energy *= .75
    for p in L: e = bpy.data.lights.new('glow', 'POINT'); e.energy, e.color, e.shadow_soft_size = 2.2, (1, .07, .04), .04; b = bpy.data.objects.new('glow', e); b.location = p; bpy.context.scene.collection.objects.link(b)
    g = K.mesh('ground', [[-60, -60, 0], [60, -60, 0], [60, 60, 0], [-60, 60, 0]], [[0, 1, 2, 3]], skin('ground', '#55565b', .95, tone=.35), soft=False); g.is_shadow_catcher = not hero
    w, h, wide, at = (1000, 720, 1.35, (0, .10)) if hero else (256, 256, 1.3, (0, .10))
    T.snap(w, h, wide, at, 12 if quick else 24, 1, .7).save(f'{out}/{name}.png'); print(name, flush=True)


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    if sys.argv[2] == 'install':
        from PIL import Image
        D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../art/blackrock')
        for t in (0, 1): Image.open(f'{sys.argv[1]}/game{"-t1" if t else ""}.png').convert('RGBA').save(f'{D}/charge@{t}.webp', quality=88, method=6)
    else:
        for n in sys.argv[2:]:
            if n != 'quick': shot(n, sys.argv[1], 'quick' in sys.argv)
