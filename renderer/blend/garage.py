"""The Bomb Truck Garage (Blackrock's name for the Nuclear Silo), three looks; a, the Bunker, is the game's (the owner, Jan 1 2027).

    python garage.py <out> <a|b|c>-<hero|game>[-t1] ... [quick]
    python garage.py <out> set [quick]      the game's six: a-game-f<0|1|2>-t<0|1>, its shutter down, half up, and up with the truck in the door
    python garage.py <out> install          ...into art/blackrock as garage@<team>-f<0|1|2>.webp

a: Bunker (a sloped concrete shelter, its shutter up), b: Open Bay (a pit under a gantry crane, seen from above), c: Vault (a round armored door in black rock).
One unit is one tile, x east, y north, z up; the door faces south. The truck in it is the game's own (bombtruck.py, look a)."""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stevedore as W, town as T, kit as K, blackrock as BR, bombtruck as B
skin, lamp, unit, TAU = W.skin, W.lamp, W.unit, W.TAU


def hull(q, m, rows, cut=.02): q.add(m, *W.K_hull([(*r[:3], 0, *r[3:]) for r in rows], cut))


def prism(q, m, P, x0, x1):
    """Outline P of (y, z), from x0 to x1."""
    n = len(P); V = [(x, y, z) for x in (x0, x1) for y, z in P]; c = len(V); my, mz = np.mean(P, 0); V += [(x0, my, mz), (x1, my, mz)]
    F = [t for i in range(n) for a, b in [(i, (i + 1) % n)] for t in ((a, n + b, b), (a, n + a, n + b))] + [(c, i, (i + 1) % n) for i in range(n)] + [(c + 1, n + (i + 1) % n, n + i) for i in range(n)]; q.add(m, V, F)


def put_truck(q, team, at, k=.33, z=.02):
    t = B.truck('a'); c = BR.TEAMS[team]
    for s in (-1, 1): t.box('team', .50, 1.10, *sorted((s * .345, s * .385)), 1.098, 1.112); t.box('team', -1.27, .35, *sorted((s * .418, s * .440)), .968, .980)
    t.m['team'] = lamp('tteam', c, 2.2); t.m['glow'] = lamp('tglow', c, 5)
    for m in list(t.V):
        q.m['t_' + m] = t.m[m]
        for V, F in zip(t.V[m], t.F[m]): V = np.asarray(V, float); q.add('t_' + m, np.stack([V[:, 1] * k + at[0], -V[:, 0] * k + at[1], V[:, 2] * k + z], -1), F)


def base(q, team):
    q.box('slab', -.485, .485, -.485, .485, 0, .03)
    q.stripes(-.20, .20, -.485, -.455, .028, .033, 0, 9)
    for s in (-1, 1): q.box('haz', *sorted((s * .185, s * .195)), -.45, -.20, .029, .032)


def sign(q, c, n, r):
    """The radiation sign at c on a face that looks toward n."""
    n = unit(n); u = unit(np.cross((0, 0, 1.) if abs(n[2]) < .95 else (0, 1., 0), n)); B.Lot.trefoil(q, c, u, np.cross(n, u), r)


def bunker(q, team, up=2):
    base(q, team); w = .40
    P = [(-.20, .03), (-.20, .34), (-.12, .43), (.34, .43), (.46, .26), (.46, .03)]
    for s in (-1, 1): prism(q, 'conc', P, *sorted((s * .21, s * .47)))     # the thick side walls, and the roof between them
    prism(q, 'conc', [(-.20, .33), (-.12, .43), (.34, .43), (.46, .26), (.46, .03), (.40, .03), (.40, .24), (.30, .33)], -.21, .21)
    for s in (-1, 1):
        prism(q, 'conc2', [(-.33, .03), (-.20, .33), (-.20, .03)], *sorted((s * .25, s * .31))); q.box('team', *sorted((s * .30, s * .42)), -.207, -.199, .26, .285)
        q.box('dark', *sorted((s * .33, s * .41)), -.212, -.199, .08, .20); q.box('warm', *sorted((s * .345, s * .395)), -.216, -.205, .17, .185)
        for y in (-.02, .20): hull(q, 'conc2', [(.03, *sorted((s * .45, s * .487)), y - .035, y + .035), (.36, *sorted((s * .45, s * .475)), y - .025, y + .025)], .008)
    # the shutter, rolled up in its housing, and its frame
    q.box('leaf', -.215, .215, -.245, -.19, .315, .395); q.stripes(-.21, .21, -.250, -.243, .318, .340, 0, 9); q.rod('steel', (-.215, -.216, .405), (.215, -.216, .405), .016, 14)
    for s in (-1, 1): q.box('steel2', *sorted((s * .195, s * .225)), -.235, -.19, .03, .32)
    for x in (-.10, .10): q.flood((x, -.262, .385), (0, -.5, -1))
    # the roof: a loading hatch, vents, an exhaust, the sign
    q.box('dark', -.155, .155, -.06, .18, .43, .445); [q.box('leaf', *sorted((s * .006, s * .145)), -.05, .17, .445, .462) for s in (-1, 1)]; [q.box('steel', *sorted((s * .03, s * .12)), y - .006, y + .006, .462, .470) for s in (-1, 1) for y in (-.02, .14)]
    sign(q, (0, .06, .466), (0, 0, 1), .062)
    q.vent(-.42, -.24, -.04, .10, .43, 6); q.vent(.24, .42, .08, .22, .43, 6)
    for x, y in ((.30, -.03), (.38, -.03)): q.lathe('dark', x, y, [(0, .43), (.028, .43), (.028, .53), (.020, .535), (.020, .50), (0, .50)], 18)
    q.lathe('dark', -.33, .22, [(0, .43), (.07, .43), (.07, .455), (.055, .465), (0, .465)], 26); q.lathe('steel', -.33, .22, [(.045, .466), (.045, .472), (0, .472)], 26)
    for s in (-1, 1): q.box('team', *sorted((s * .20, s * .215)), -.10, .33, .430, .437); q.lathe('dark', s * .44, -.10, [(0, .42), (.018, .42), (.018, .445), (0, .45)], 12); q.lathe('warm', s * .44, -.10, [(0, .449), (.014, .449), (.010, .47), (0, .475)], 12)
    if up == 2: put_truck(q, team, (0, .03))
    else:                                                                   # the shutter: slats down to the ground, or half way
        lo = .03 if up == 0 else .18; n = 12 if up == 0 else 6; d = (.325 - lo) / n
        for i in range(n): q.box('leaf', -.20, .20, -.232 - .004 * (i % 2), -.222, lo + i * d, lo + (i + .86) * d)
        q.stripes(-.195, .195, -.240, -.233, lo + .004, lo + .026, 0, 9)


def bay(q, team):
    base(q, team)
    q.box('dark', -.185, .185, -.455, .43, .030, .036); [q.box('steel2', *sorted((s * .165, s * .190)), -.45, .43, .03, .042) for s in (-1, 1)]
    hull(q, 'conc', [(.03, -.45, .45, .36, .47), (.30, -.45, .45, .38, .46)], .01)                                          # the back wall
    q.box('leaf', -.36, .36, .350, .372, .07, .26); [q.box('steel2', x - .006, x + .006, .344, .374, .07, .26) for x in np.linspace(-.33, .33, 8)]; q.box('team', -.36, .36, .345, .352, .268, .284)
    hull(q, 'conc', [(.03, -.47, -.27, .02, .38), (.24, -.47, -.28, .03, .38)], .012); q.vent(-.44, -.31, .12, .32, .24, 6); q.box('team', -.285, -.276, .06, .34, .19, .205)   # a control room
    q.box('glass', -.455, -.30, .010, .026, .12, .20); q.box('warm', -.44, -.315, .013, .024, .13, .19); q.lathe('steel', -.37, .07, [(0, .24), (.03, .24), (.03, .26), (.006, .27), (.006, .40), (0, .40)], 14); q.ball('red', (-.37, .07, .405), .010, 10)
    # spare canisters along the east side, each with its green lamp
    for y in (.02, .17, .32): hull(q, 'can', [(.03, .30, .45, y - .06, y + .06), (.15, .30, .45, y - .06, y + .06), (.19, .335, .415, y - .055, y + .055)], .012); q.box('dark', .295, .455, y - .012, y + .012, .03, .155); q.box('grn', .36, .39, y - .012, y + .012, .19, .197)
    sign(q, (.375, -.13, .034), (0, 0, 1), .072); sign(q, (-.345, -.16, .034), (0, 0, 1), .072)
    # the crane: two legs a side on rails, a girder across, its trolley with a canister on the hook
    for s in (-1, 1):
        q.box('steel', *sorted((s * .225, s * .245)), -.40, .36, .03, .045)
        for y in (-.06, .08): q.lim('haz', (s * .235, y, .05), (s * .235, .01 + (y - .01) * .35, .47), .018, .018)
        q.box('dark', *sorted((s * .205, s * .265)), -.10, .12, .045, .075)
    for y in (-.035, .055): q.box('haz', -.275, .275, y - .014, y + .014, .46, .505)
    for x in np.linspace(-.24, .24, 9): q.box('dark', x - .005, x + .005, -.03, .05, .475, .490)
    q.box('leaf', -.07, .07, -.06, .08, .505, .55); q.drum('dark', (0, .01, .565), (1, 0, 0), .026, .05, 18); q.box('team', -.07, .07, -.064, -.058, .515, .535)
    for s in (-1, 1): q.flood((s * .20, -.055, .452), (s * -.3, -.3, -1)); q.lathe('warm', s * .262, .01, [(0, .505), (.016, .505), (.012, .53), (0, .535)], 12)
    put_truck(q, team, (0, -.02))


def vault(q, team):
    base(q, team); R = np.random.default_rng(7)
    # black rock built over it, white quartz in its seams
    P = [(math.cos(a), math.sin(a)) for a in np.linspace(0, TAU, 26)[:-1]]
    def mound(m, z0, z1, r0, r1, sx=1., cy=.14):
        V = []; n = len(P)
        for z, r in ((z0, r0), (z1, r1)): V += [(x * r * sx, np.clip(cy + y * r * .80, -.17, .485), z + (R.uniform(-.02, .02) if z == z1 else 0)) for x, y in P]
        V += [(0, cy, z1 + .015)]; q.add(m, V, [t for i in range(n) for a, b in [(i, (i + 1) % n)] for t in ((a, b, n + b), (a, n + b, n + a))] + [(2 * n, n + i, n + (i + 1) % n) for i in range(n)])
    mound('rock', .02, .24, .49, .44); mound('rock', .22, .36, .43, .34); mound('rock', .34, .43, .32, .20)
    for k in range(46):
        a = R.uniform(-.25, math.pi + .25); d = R.uniform(.26, .46); x, y = d * math.cos(a), .13 + d * math.sin(a) * .74; r = R.uniform(.03, .075); z = max(.02, .40 - d * .75)
        if y < -.10: continue
        V = [np.array((x, y, z)) + unit(R.normal(size=3)) * r * R.uniform(.75, 1.1) for _ in range(16)]
        from scipy.spatial import ConvexHull
        H = ConvexHull(V); c = np.mean(V, 0); F = [(f if np.dot(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]), V[f[0]] - c) > 0 else f[::-1]) for f in H.simplices]; q.add('quartz' if k % 9 == 0 else 'rock', V, F)
    # the portal: a thick round steel frame, a deep mouth, the round door swung aside
    c = np.array((0, -.17, .215)); q.turn('conc', c + (0, .10, 0), c - (0, 1, 0), [(.20, .0), (.285, .0), (.285, .13), (.27, .15), (.20, .15)], 48); q.turn('steel2', c + (0, .05, 0), c - (0, 1, 0), [(.19, 0), (.235, 0), (.235, .125), (.222, .14), (.19, .14)], 48)
    q.turn('team', c, c - (0, 1, 0), [(.240, .088), (.256, .090), (.256, .097), (.240, .099)], 48)
    for k in range(16): a = k * TAU / 16; p = c + np.array((math.cos(a), 0, math.sin(a))) * .270; q.turn('dark', p - (0, .05, 0), p - (0, 1, 0), [(0, 0), (.011, 0), (.011, .008), (0, .010)], 8)
    h = np.array((.265, -.235, .215)); d = unit((.50, -.86, 0)); m = h + d * .20; n = np.array((d[1], -d[0], 0)) * 1.    # the door, open toward the east
    q.turn('leaf', m - n * .035, m + n, [(0, 0), (.19, 0), (.20, .01), (.20, .06), (.185, .072), (0, .072)], 44); q.turn('steel2', m + n * .037, m + n, [(.10, 0), (.16, 0), (.16, .014), (.10, .014)], 40); q.turn('haz', m + n * .037, m + n, [(.172, 0), (.186, 0), (.186, .006), (.172, .006)], 44)
    q.turn('steel', m - n * .036, m - n, [(0, 0), (.06, 0), (.05, .02), (0, .024)], 26)
    for k in range(8):
        a = k * TAU / 8; e = d * math.cos(a) + np.array((0, 0, 1.)) * math.sin(a); q.rod('steel', m + e * .15, m + e * .215, .011, 10)
    for z in (.12, .31): q.rod('dark', (.262, -.20, z), h + d * .05 + (0, 0, z - .215), .016, 12)
    for s in (-1, 1): q.flood((s * .11, -.235, .455), (0, -.6, -1)); q.rod('dark', (s * .11, -.18, .44), (s * .11, -.235, .462), .008, 8)
    sign(q, (-.345, -.30, .034), (0, 0, 1), .07)
    hull(q, 'leaf', [(.03, -.46, -.31, -.16, -.06), (.17, -.46, -.31, -.15, -.06)], .01); q.box('grn', -.44, -.40, -.164, -.155, .12, .14); q.box('team', -.38, -.33, -.164, -.155, .12, .14)
    q.lathe('dark', -.12, .16, [(0, .40), (.05, .40), (.05, .47), (.04, .48), (0, .48)], 22); q.vent(.04, .19, .08, .20, .435, 5)
    put_truck(q, team, (0, -.03))


LOOKS = dict(a=bunker, b=bay, c=vault)


def make(look, team, up=2):
    q = BR.Lot(team); d = ('#77777a', .3)
    q.m.update(conc=skin('conc', '#7d8083', .9, dust=d, edge=.6, tone=.3, streak=.7, seams=(.24, .16)), conc2=skin('conc2', '#696c70', .9, dust=d, edge=.7, tone=.3), can=skin('can', '#b9bcba', .38, .6, dust=d, edge=.8, tone=.2),
               rock=skin('rock', '#25272b', .8, edge=.9, tone=.5), quartz=skin('quartz', '#d6dadd', .4, edge=.5, tone=.2), grn=lamp('grn', '#9dff3a', 7), yel=skin('yel', '#e8c01e', .6, edge=.4))
    LOOKS[look](q, team, *([up] if look == 'a' else [])); return q


def shot(name, out, quick):
    look, view, *o = name.split('-'); team = 1 if 't1' in o else 0; K.clean(); q = make(look, team, next((int(n[1]) for n in o if n[0] == 'f'), 2)); hero = view == 'hero'
    T.LEAN = math.radians(33 if hero else 57); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); q.flush(math.radians(34) if hero else 0.); T.light(False)
    import bpy
    for b in bpy.data.objects:
        if b.type == 'LIGHT': b.data.energy *= .80 if hero else .62
    g = K.mesh('ground', [[-60, -60, 0], [60, -60, 0], [60, 60, 0], [-60, 60, 0]], [[0, 1, 2, 3]], skin('ground', '#77777a', .95, tone=.2), soft=False); g.is_shadow_catcher = True
    w, h, wide, at = (1100, 860, 1.62, (0, .20)) if hero else (384, 384, 1.6, (0, .14))
    k = 2 if quick and hero else 1; T.snap(w // k, h // k, wide, at, 10 if quick else 40, 1, .5).save(f'{out}/{name}.png'); print(name, flush=True)


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    SET = [f'a-game-f{f}-t{t}' for t in (0, 1) for f in (0, 1, 2)]
    if 'install' in sys.argv:
        from PIL import Image
        D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../art/blackrock')
        for n in SET: Image.open(f'{sys.argv[1]}/{n}.png').convert('RGBA').save(f'{D}/garage@{n[-1]}-f{n[8]}.webp', quality=88, method=6)
    else:
        for n in SET if 'set' in sys.argv else sys.argv[2:]:
            if n != 'quick': shot(n, sys.argv[1], 'quick' in sys.argv)
