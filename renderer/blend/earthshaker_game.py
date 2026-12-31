"""The Earthshaker's art for the game (earthshaker.py): the machine straight from above, facing +x, and its Core Works as the other buildings are seen.

    python earthshaker_game.py jobs [what ...]             the pictures to make, one a line
    python earthshaker_game.py render <outDir> <job> ...   makes them (skips what's there); THREADS=1 and four at once
    python earthshaker_game.py install <outDir> <game>/art art/bots, art/buildings and art/tod/<time>/... (WebP)

A job is <picture>[@<team>][-f<frame>]:<day|morning|evening|night>:
  earthshaker-walk@T-f0..7   one full step (WIDE tiles across, the machine's middle AT behind the picture's)
  earthshaker-slam@T-f0..2   the fists going up, up, and down on the ground
  earthshaker-wreck          fallen, its lamps and core dead
  earthshaker-core           a Harrow's core on the ground (CWIDE tiles across)
  coreworks@T, coreworks-lit@T   its yard, empty and with a core in the cradle (BWIDE tiles across)"""
import math
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
TEAMS = ('#38d4ff', '#ff5a6e')
TIMES = ('day', 'morning', 'evening', 'night')
PX, WIDE, AT, STEP = 640, 4.8, .12, .24
CPX, CWIDE, BPX, BWIDE = 192, 1.7, 512, 2.6
QUALITY = 82


def jobs(only=()):
    J = [f'earthshaker-walk@{t}-f{f}' for t in (0, 1) for f in range(8)] + [f'earthshaker-slam@{t}-f{f}' for t in (0, 1) for f in range(3)] + ['earthshaker-wreck', 'earthshaker-core'] + [f'coreworks{w}@{t}' for w in ('', '-lit') for t in (0, 1)]
    return [f'{j}:{t}' for t in TIMES for j in J if not only or any(w in j + ':' + t for w in only)]


def gait(p):
    """It walks on its knuckles: each hind foot steps with the fist across from it. A foot goes back STEP to -STEP on the ground, then ahead in the air."""
    def f(k, s):
        q = (p + (0 if (k == 0) == (s > 0) else .5)) % 1
        if q < .5: return STEP * (1 - 4 * q), 0.
        u = (q - .5) * 2; return STEP * (-1 + 2 * (u * u * (3 - 2 * u))), .16 * math.sin(u * math.pi)
    return f


def light(T, tod):
    import numpy as np
    if tod == 'day': return T.light(False)
    from mathutils import Vector
    def sun(d, e, c, a):
        L = T.bpy.data.lights.new('sun', 'SUN'); L.energy, L.color, L.angle = e, c, a; o = T.bpy.data.objects.new('sun', L); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); T.bpy.context.scene.collection.objects.link(o)
    if tod == 'morning': sun((-1.3, .8, 1.1), 2.6, (1, .84, .66), .03); sun((.5, -1, .7), 1.3, (.86, .92, 1), .9); T.K._world(dict(sun=(-1, .85, 1.75)), np.array([.42, .47, .60]))
    elif tod == 'night': sun((-.8, .95, 2.), 1.15, (.6, .72, 1), .05); sun((-.4, -1., .8), .35, (.6, .75, 1.), 1.); T.K._world(dict(sun=(-1, .85, 1.75)), np.array([.10, .125, .21]))
    else: sun((1.4, .5, .85), 2.6, (1, .62, .36), .03); sun((-.5, -1, .7), .9, (.78, .74, 1), .9); T.K._world(dict(sun=(-1, .85, 1.75)), np.array([.36, .31, .46]))


def render(out, names):
    import re
    import time
    import stevedore as W
    import earthshaker as E
    T, K = W.T, W.K
    for name in names:
        os.makedirs(out, exist_ok=True); to = f'{out}/{name.replace(":", "=")}.png'
        if os.path.exists(to): continue
        t0 = time.time(); what, _, team, _, fr, tod = re.fullmatch(r'([a-z]+(?:-[a-z]+)?)(@(\d))?(-f(\d))?:(\w+)', name).groups(); fr = int(fr or 0); W.TEAM = TEAMS[int(team or 0)]; bld = what.startswith('coreworks')
        K.clean(); T.LEAN = math.radians(57 if bld else 89.99); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); px, wide, at = PX, WIDE, (AT, 0)
        if what == 'earthshaker-walk': q = E.titan(gait(fr / 8))
        elif what == 'earthshaker-slam': q = E.titan(slam=(.5, 1., 2.)[fr])
        elif what == 'earthshaker-core': q = E.core(); px, wide, at = CPX, CWIDE, (0, 0)
        elif bld: q = E.works(what.endswith('lit')); px, wide, at = BPX, BWIDE, (0, .30)
        else:
            char = lambda m, c, r=.9: T.skin(m, c, r, .2, dust=('#0c0a09', .75), edge=.5, tone=.5, streak=.8)
            q = E.titan(lambda k, s: ((.30 if s > 0 else -.12) * (1 if k else -1), 0)); q.m.update(paint=char('paint', '#2b2a28'), paint2=char('paint2', '#1b1917'), hull=char('hull', '#2f2b27'), team=char('team', '#2a2724'), bone=char('bone', '#4a4843'), haz=char('haz', '#4a3a18'), **{k: char(k, '#0d0d0d') for k in ('glow', 'warm', 'red', 'eye', 'core', 'vein')})
        if bld:  # (the ground kept square, as town.py's buildings: what lies y back is drawn y up)
            for m in q.V: q.V[m] = [v * (1, 1 / T.SL, 1) for v in q.V[m]]
        q.flush(); light(T, tod); im = T.snap(px, px, wide, at, 24, 1, .55 if tod != 'night' else .85); im.save(to + '.part', 'PNG'); os.replace(to + '.part', to); print(name, round(time.time() - t0), 's', flush=True)


def install(out, art):
    from PIL import Image
    n = 0
    for j in jobs():
        p, tod = j.split(':'); d = 'buildings' if p.startswith('coreworks') else 'bots'; to = os.path.join(art, d if tod == 'day' else f'tod/{tod}/{d}', p + '.webp'); im = Image.open(f'{out}/{p}={tod}.png'); im.save(to, quality=QUALITY, method=6, alpha_quality=90); n += os.path.getsize(to)
    print(len(jobs()), 'pictures', n // 1024, 'KB')


if __name__ == '__main__':
    sys.path.insert(0, HERE); a = sys.argv[1:]
    if a[0] == 'jobs': print('\n'.join(jobs(a[1:])))
    elif a[0] == 'render': render(a[1], a[2:])
    else: install(a[1], a[2])
