"""The Juggernaut's art for the game: look "e" of stevedore.py (tank()), seen from straight above, facing +x.

    python juggernaut_game.py jobs [what ...]           the pictures to make, one a line
    python juggernaut_game.py render <outDir> <job> ...  makes them (skips what's there); THREADS=1 and four at once
    python juggernaut_game.py install <outDir> <game>/art   art/bots/*.webp and art/tod/<time>/bots/*.webp

A job is <picture>[@<team>][-f<frame>]:<day|morning|evening|night>:
  juggernaut-hull@T-f0..7   legs and hull, one full step of all six legs (WIDE tiles of the model across, its middle at the picture's)
  juggernaut-turret@T       the turret alone (TWIDE across, its pivot PIVOT tiles behind the picture's middle)
  juggernaut-up@T-f0..3, juggernaut-down@T-f0..3   the whole robot nose up a cliff, and nose down
  juggernaut-wreck          fallen, its lamps dead"""
import math
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
TEAMS = ('#38d4ff', '#ff5a6e')
TIMES = ('day', 'morning', 'evening', 'night')
PX, WIDE, TPX, TWIDE, PIVOT, STEP = 512, 3.6, 432, 3.0, .55, .19
QUALITY = 80


def jobs(only=()):
    J = [f'juggernaut-hull@{t}-f{f}' for t in (0, 1) for f in range(8)] + [f'juggernaut-turret@{t}' for t in (0, 1)] + [f'juggernaut-{w}@{t}-f{f}' for w in ('up', 'down') for t in (0, 1) for f in range(4)] + ['juggernaut-wreck']
    return [f'{j}:{t}' for t in TIMES for j in J if not only or any(w in j + ':' + t for w in only)]


def gait(p):
    """Three legs down while the other three swing: a foot goes back STEP to -STEP on the ground, then ahead in the air."""
    def f(k, s):
        q = (p + (0 if (k % 2 == 0) == (s > 0) else .5)) % 1
        if q < .5: return STEP * (1 - 4 * q), 0.
        u = (q - .5) * 2; return STEP * (-1 + 2 * (u * u * (3 - 2 * u))), .11 * math.sin(u * math.pi)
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
    import numpy as np
    import stevedore as W
    T, K = W.T, W.K
    for name in names:
        os.makedirs(out, exist_ok=True); to = f'{out}/{name.replace(":", "=")}.png'
        if os.path.exists(to): continue
        t0 = time.time(); what, _, team, _, fr, tod = re.fullmatch(r'juggernaut-(\w+?)(@(\d))?(-f(\d))?:(\w+)', name).groups(); fr = int(fr or 0); W.TEAM = TEAMS[int(team or 0)]
        K.clean(); T.LEAN = math.radians(89.99); T.SL, T.CL = math.sin(T.LEAN), math.cos(T.LEAN); px, wide, at = PX, WIDE, (0, 0)
        if what == 'hull': q = W.tank('hull', gait(fr / 8)); q.flush()
        elif what == 'turret': q = W.tank('turret'); q.flush(at=(.20, 0)); px, wide, at = TPX, TWIDE, (PIVOT, 0)
        elif what in ('up', 'down'):
            a = math.radians(38 if what == 'up' else -38); q = W.tank('all', gait(fr / 4)); q.flush(0., a, (.30 if what == 'up' else -.30, 0))
        else:
            R = np.random.default_rng(4); L = {(k, s): (R.uniform(-.22, .22), 0) for k in range(3) for s in (-1, 1)}
            char = lambda m, c, r=.9: T.skin(m, c, r, .2, dust=('#0c0a09', .75), edge=.5, tone=.5, streak=.8)
            q = W.tank('hull', lambda k, s: L[k, s], Z=.24); q.m.update(paint=char('paint', '#26231f'), paint2=char('paint2', '#1b1917'), hull=char('hull', '#2f2b27'), team=char('team', '#2a2724'), plate=char('plate', '#4a4a48'), glow=char('glow', '#0d0d0d'), warm=char('warm', '#0d0d0d'), red=char('red', '#0d0d0d')); q.flush()
            g = W.tank('turret', Z=.24); g.m = {k + 't' if 0 else k: v for k, v in q.m.items()}; g.flush(math.radians(-31), math.radians(-5), (.02, .02))
        light(T, tod); im = T.snap(px, px, wide, at, 24, 1, .5 if tod != 'night' else .8); im.save(to + '.part', 'PNG'); os.replace(to + '.part', to); print(name, round(time.time() - t0), 's', flush=True)


def install(out, art):
    from PIL import Image
    n = 0
    for j in jobs():
        p, tod = j.split(':'); to = os.path.join(art, 'bots' if tod == 'day' else f'tod/{tod}/bots', p + '.webp'); im = Image.open(f'{out}/{p}={tod}.png'); im.save(to, quality=QUALITY, method=6, alpha_quality=90); n += os.path.getsize(to)
    print(len(jobs()), 'pictures', n // 1024, 'KB')


if __name__ == '__main__':
    sys.path.insert(0, HERE); a = sys.argv[1:]
    if a[0] == 'jobs': print('\n'.join(jobs(a[1:])))
    elif a[0] == 'render': render(a[1], a[2:])
    else: install(a[1], a[2])
