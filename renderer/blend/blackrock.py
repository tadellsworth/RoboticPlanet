"""Blackrock's own pieces for the game (js/blackrock-ui.js): the glowing mushroom groves, the Listening Post and the Blast Door.

    python blackrock.py <outDir> <name> ... [quick]     render these (PNG)
    python blackrock.py <outDir> all                     every one
    python blackrock.py <outDir> install                 write the WebP into ../../art/blackrock

One unit is one tile, x east, y north, z up; the buildings' 57 degrees, the ground kept square. Names: truck@T (the Warhead Hauler from straight above, facing east, no shadow), grove-1..4, post@T, door-ew@T-f0..3 and
door-ns@T-f0..3 (across a tunnel that runs east-west, or north-south; f0 shut, f3 open)."""
import math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import stevedore as W, town as T, kit as K  # noqa: E402
skin, lamp, unit, TAU = W.skin, W.lamp, W.unit, W.TAU
TEAMS = ('#38d4ff', '#ff5a6e')
SIZE = dict(truck=(384, 3.0, (0, 0)), grove=(384, 1.9, (0, .30)), post=(384, 2.0, (0, .36)), door=(384, 2.0, (0, .30)))  # pixels, tiles across, the picture's middle


class Lot(W.Bot):
    def __init__(s, team=0):
        super().__init__('e'); c = TEAMS[team]; d = ('#77777a', .3)
        s.m.update(team=lamp('team', c, 2.2), glow=lamp('glow', c, 6), steel2=skin('steel2', '#8d9296', .5, .6, dust=d, edge=.8, tone=.25, streak=.6), slab=skin('slab', '#6e7175', .85, dust=d, edge=.6, tone=.25),
                   leaf=skin('leaf', '#4b5157', .5, .6, dust=d, edge=.9, tone=.25, streak=.7), dish=skin('dish', '#b7bcc0', .45, .35, edge=.6, tone=.15))


# ------------------------------------------------------------------------------------------------- mushrooms
def shroom(q, at, h, r, lean, k):
    """One mushroom: a stem h tall from `at`, leaning, under a cap r across, its rim and spots alight."""
    a = np.array((*at, 0.)); b = a + (lean[0], lean[1], h); t = unit(b - a + (0, 0, h * .4)); R = q.R
    P = [a, a + (lean[0] * .15, lean[1] * .15, h * .45), b]
    for i in range(12):
        u, v = i / 12, (i + 1) / 12; f = lambda u: (1 - u) ** 2 * P[0] + 2 * u * (1 - u) * P[1] + u * u * P[2]; w = lambda u: r * (.20 - .09 * u)
        c, d = f(u), f(v); q.turn('stem', c, d, [(w(u), 0), (w(v), np.linalg.norm(d - c) + .002)], 14)
    q.turn('stem', a - (0, 0, .01), a + (0, 0, 1), [(r * .34, 0), (r * .26, r * .12), (r * .19, r * .3)], 14)
    H = r * (.62 if k % 2 else .46); c = b - t * H * .15
    prof = [(r * .10, -.02 * r), (r * .55, -.06 * r), (r * .93, -.10 * r)]; q.turn('gill', c, c + t, prof, 40)
    q.turn('rim', c, c + t, [(r * .93, -.10 * r), (r * 1.0, -.07 * r), (r * 1.0, .0)], 40)
    A = np.linspace(0, math.pi / 2, 12); q.turn('cap%d' % (k % 3), c, c + t, [(r * math.cos(x), H * math.sin(x)) for x in A], 40)
    u = unit(np.cross(t, (1., .2, 0))); v = np.cross(t, u)
    for i in range(int(6 + r * 40)):
        x = math.asin(R.uniform(.15, .97)); an = i * 2.4 + R.uniform(-.4, .4); n = unit((u * math.cos(an) + v * math.sin(an)) * math.cos(x) / r + t * math.sin(x) / H); p = c + (u * math.cos(an) + v * math.sin(an)) * r * math.cos(x) + t * H * math.sin(x)
        e = r * R.uniform(.035, .10); q.turn('spot', p - n * e * .3, p + n, [(e, 0), (e * .8, e * .45), (0, e * .6)], 9)


def grove(n):
    q = Lot(); q.R = np.random.default_rng(40 + n); R = q.R
    G = '#49ffc0'
    q.m.update(stem=K.stuff('stem', '#c9d8cf', .6, vary=.3, grain=30, glow=(G, .10)), gill=lamp('gill', G, 3.), rim=lamp('rim', '#6dffd0', 5.), spot=lamp('spot', '#c4ffe9', 7.),
               soil=skin('soil', '#3a3b3e', .95, tone=.35), thread=lamp('thread', G, 1.6),
               **{f'cap{i}': K.stuff(f'cap{i}', c, .32, vary=.35, grain=16, glow=(g, .42), spec=.6) for i, (c, g) in enumerate((('#0f6d5c', '#1ee0a8'), ('#115a66', '#1ccfd0'), ('#1a7a52', '#39ef9c')))})
    big = [((-.05, .02), .52, .27), ((.24, -.16), .34, .19), ((-.30, -.14), .30, .17), ((.20, .24), .40, .18), ((-.26, .24), .26, .14)] if n != 3 else [((.02, .08), .62, .22), ((-.24, -.08), .46, .18), ((.26, -.04), .42, .17), ((.05, -.24), .28, .14)]
    ang = (n * 1.31) % TAU; c, s = math.cos(ang), math.sin(ang)
    for k, ((x, y), h, r) in enumerate(big):
        x, y = x * c - y * s, x * s + y * c; f = R.uniform(.88, 1.12); shroom(q, (x, y), h * f, r * f, (x * .35, y * .35), k + n)
    for k in range(13):
        a = R.uniform(0, TAU); d = R.uniform(.22, .46); r = R.uniform(.03, .065); shroom(q, (d * math.cos(a), d * math.sin(a)), r * R.uniform(1.6, 2.6), r, (R.uniform(-.02, .02), R.uniform(-.02, .02)), k)
    for k in range(9):   # threads over the floor
        a = k * TAU / 9 + R.uniform(-.3, .3); p = np.array((.10 * math.cos(a), .10 * math.sin(a), .004))
        for i in range(7): a += R.uniform(-.5, .5); w = p + (.065 * math.cos(a), .065 * math.sin(a), 0); q.rod('thread', p, w, .0055 * (1 - i / 9), 5); p = w
    for k in range(16): a = R.uniform(0, TAU); d = R.uniform(.05, .45); r = R.uniform(.02, .05); q.turn('soil', (d * math.cos(a), d * math.sin(a), -.01), (d * math.cos(a), d * math.sin(a), 1), [(r, 0), (r * .8, r * .5), (r * .3, r * .7), (0, r * .72)], 7)
    return q


# ------------------------------------------------------------------------------------------------- the Listening Post
def post(team):
    q = Lot(team)
    q.lathe('slab', 0, 0, [(0, 0), (.44, 0), (.44, .045), (.41, .065), (0, .065)], 8); q.stripes(-.20, .20, -.425, -.37, .064, .068, 0, 8)
    q.box('leaf', -.36, -.10, -.02, .26, .065, .30); q.box('dark', -.34, -.12, -.026, -.02, .10, .26); q.vent(-.33, -.13, .04, .22, .30, 4); [q.box('glow', -.31 + i * .06, -.28 + i * .06, -.032, -.026, .20, .23) for i in range(3)]
    q.box('team', -.365, -.095, -.026, -.020, .272, .292)
    # the mast, and four horns listening out
    q.lathe('dark', .12, .06, [(0, .065), (.12, .065), (.12, .09), (.07, .12), (.045, .14), (.045, .52), (0, .52)], 18); q.lathe('steel', .12, .06, [(.052, .26), (.052, .30)], 18)
    for k in range(3): a = k * TAU / 3 + .5; q.rod('steel', (.12, .06, .40), (.12 + .24 * math.cos(a), .06 + .24 * math.sin(a), .065), .010, 8); q.box('dark', .12 + .24 * math.cos(a) - .03, .12 + .24 * math.cos(a) + .03, .06 + .24 * math.sin(a) - .03, .06 + .24 * math.sin(a) + .03, .064, .085)
    top = np.array((.12, .06, .56)); q.ball('dark', top, .062, 18)
    for k in range(4):
        a = -math.pi / 4 + k * TAU / 4; d = unit((math.cos(a), math.sin(a), .10)); q.turn('dish', top + d * .03, top + d, [(.022, 0), (.030, .06), (.052, .12), (.095, .18), (.150, .215), (.156, .222), (.148, .220), (.09, .175), (.045, .115), (.02, .06)], 34)
        q.turn('team', top + d * .03, top + d, [(.153, .210), (.162, .214), (.162, .226), (.153, .228)], 34); q.turn('warm', top + d * .09, top + d, [(0, 0), (.018, .0), (.014, .03), (0, .036)], 12)
    q.rod('steel', top, top + (0, 0, .26), .008, 8); q.ball('red', top + (0, 0, .27), .020, 12)
    # a probe driven into the floor, and its cable
    q.rod('steel', (.33, -.22, 0), (.33, -.22, .20), .020, 14); q.lathe('dark', .33, -.22, [(0, .20), (.045, .20), (.045, .25), (0, .27)], 16); q.lathe('glow', .33, -.22, [(.047, .215), (.047, .230)], 16)
    q.hose((.33, -.22, .24), (.10, -.34, .03), (-.10, -.24, .02), (-.22, -.03, .14), r=.012); return q


# ------------------------------------------------------------------------------------------------- the Blast Door
def door(team, ns, op):
    """Across a tunnel that runs north-south (ns) or east-west; op: 0 shut to 1 open (its halves slid into the walls)."""
    q = Lot(team); add = q.add
    if not ns:   # built across x, then turned a quarter
        def turned(m, V, F, col=None): V = np.array(V, float); add(m, np.stack([V[:, 1], -V[:, 0], V[:, 2]], -1), F, col)
        q.add = turned
    q.box('slab', -.52, .52, -.17, .17, 0, .02); q.stripes(-.40, .40, -.17, -.12, .018, .022, 0, 12); q.stripes(-.40, .40, .12, .17, .018, .022, 0, 12); q.box('dark', -.42, .42, -.03, .03, .018, .024)
    for s in (-1, 1):   # the posts
        q.blk = lambda m, rows, cut=.1: q.add(m, *W.K_hull([(*r[:3], 0, *r[3:]) for r in rows], cut))
        q.blk('slab', [(0, *sorted((s * .36, s * .54)), -.17, .17), (.56, *sorted((s * .38, s * .54)), -.15, .15), (.66, *sorted((s * .42, s * .54)), -.12, .12)], .03)
        for y in (-1, 1): q.box('steel2', *sorted((s * .37, s * .41)), *sorted((y * .13, y * .175)), .02, .60); q.box('team', *sorted((s * .43, s * .50)), *sorted((y * .158, y * .180)), .10, .46)
        q.lathe('dark', s * .46, 0, [(0, .66), (.05, .66), (.05, .69), (0, .70)], 16); q.lathe('warm', s * .46, 0, [(0, .69), (.032, .69), (.026, .73), (0, .74)], 16)
    q.box('steel2', -.54, .54, -.075, .075, .60, .70); q.box('dark', -.40, .40, -.082, .082, .625, .665); [q.box('red' if op < .5 else 'glow', x - .02, x + .02, -.088, .088, .632, .658) for x in (-.24, 0, .24)]
    x0 = .40 * op
    for s in (-1, 1):   # the two halves: thick, ribbed, toothed where they meet
        a, b = s * (x0 + .002), s * .40
        if abs(b - a) < .05: continue
        q.box('leaf', *sorted((a, b)), -.055, .055, .024, .60)
        for y in (-1, 1):
            for z in (.10, .27, .44): q.box('steel2', *sorted((a, b)), *sorted((y * .055, y * .078)), z, z + .055)
            q.box('haz', *sorted((a, a + s * .035)), *sorted((y * .055, y * .083)), .03, .59)
            for z in (.06, .22, .39, .54):
                if abs(b - a) > .2: q.turn('dark', (a + s * .10, y * .055, z), (a + s * .10, y, z), [(0, 0), (.014, 0), (.014, .012), (0, .016)], 8)
    if op < .1:   # the lock over the seam
        for y in (-1, 1): q.turn('dark', (0, y * .078, .325), (0, y, .325), [(0, 0), (.105, 0), (.105, .018), (.085, .028), (0, .028)], 30); q.turn('steel2', (0, y * .100, .325), (0, y, .325), [(0, 0), (.060, 0), (.050, .018), (0, .022)], 24); q.turn('team', (0, y * .100, .325), (0, y, .325), [(.072, 0), (.082, 0), (.082, .010), (.072, .010)], 30)
    q.add = add; return q


def bombtruck(team):
    import bombtruck as B
    q = B.truck('a'); c = TEAMS[team]; q.m['team'] = lamp('team', c, 2.2); q.m['glow'] = lamp('glow', c, 5)
    for s in (-1, 1):   # the owner's color where it shows from above
        q.box('team', .50, 1.10, *sorted((s * .345, s * .385)), 1.098, 1.112); q.box('team', -1.27, .35, *sorted((s * .418, s * .440)), .968, .980)
    return q


NAMES = [f'truck@{t}' for t in (0, 1)] + [f'grove-{n}' for n in range(1, 5)] + [f'post@{t}' for t in (0, 1)] + [f'door-{d}@{t}-f{f}' for d in ('ew', 'ns') for t in (0, 1) for f in range(4)]


def make(name, out, quick=False):
    K.clean(); kind = name.split('-')[0].split('@')[0]
    q = bombtruck(int(name[-1])) if kind == 'truck' else grove(int(name[-1])) if kind == 'grove' else post(int(name[-1])) if kind == 'post' else door(int(name.split('@')[1][0]), '-ns' in name, int(name[-1]) / 3)
    T.LEAN = math.radians(89.99 if kind == 'truck' else 57); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); q.flush(0.); T.light(False)
    import bpy
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.data.energy *= .34 if kind == 'grove' else .62   # (it stands in the dark)
    w = bpy.context.scene.world
    if w and w.use_nodes:
        for n in w.node_tree.nodes:
            if n.type == 'BACKGROUND': n.inputs[1].default_value *= .4 if kind == 'grove' else .7
    if kind != 'truck': g = K.mesh('ground', [[-60, -60, 0], [60, -60, 0], [60, 60, 0], [-60, 60, 0]], [[0, 1, 2, 3]], skin('ground', '#77777a', .95, tone=.2), soft=False); g.is_shadow_catcher = True
    px, wide, at = SIZE[kind]; T.snap(px, px, wide, at, 10 if quick else 40, 1, .5).save(f'{out}/{name}.png'); print(name, flush=True)


if __name__ == '__main__':
    out, what = sys.argv[1], [a for a in sys.argv[2:] if a != 'quick']; os.makedirs(out, exist_ok=True)
    if what == ['install']:
        from PIL import Image
        D = os.path.join(HERE, '..', '..', 'art', 'blackrock'); os.makedirs(D, exist_ok=True)
        for n in NAMES: Image.open(f'{out}/{n}.png').convert('RGBA').save(f'{D}/{n}.webp', quality=88, method=6)
    else:
        for n in NAMES if what == ['all'] else what: make(n, out, 'quick' in sys.argv)
