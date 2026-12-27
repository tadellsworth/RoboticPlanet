"""Orbital platforms' backdrop: Ithaca I seen from the Accord station decks (js/orbital.js; ART_GUIDE.md, Batch 39).

The true planet, ray-traced in numpy over Ithaca I's finer ground (tools/atlas/finer.py; ART_GUIDE.md, "Ithaca I's finer
ground"): its coasts, rivers, snow ranges and regions where the atlas has them. The soft light the atlas paints into its
ground is divided out and each hour lights the heights anew, with cast shadows; then the air, a little weather, the towns
after dark and the Ring.

  python3 tools/atlas/finer.py GROUND                                 first, once (needs tools/atlas/make.py land)
  python3 renderer/post/orbital_sky.py GROUND art/orbital             all four hours, 3200 x 2000 (about 15 minutes, 2.2 GB)
  python3 renderer/post/orbital_sky.py GROUND DIR 1600 day dusk       smaller, or only some hours (day dusk night morning)
  python3 renderer/post/orbital_sky.py GROUND DIR skin                only the ground without its light, again (after a change to it)
  python3 renderer/post/orbital_sky.py GROUND DIR cloud               only the drifting cloud tile, orb-cloud.webp

GROUND also keeps the ground without its light (skin-*.npy, made the first time). DIR gets orb-<hour>.webp and
orbital-art.js, the list the game loads: the size, the limb's circle (fractions of the width) for the stars, and "view", which
tools/planet-check.py reads. Fixed seeds: the same command makes the same pictures.
"""
import json
import math
import os
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'atlas'))

# The view: the camera over lon, lat at h planet radii, heading (degrees east of north), pitch (below the horizontal) and the field of
# view across. sun: Corvane at each hour, [degrees right of straight ahead, degrees up] at the camera's foot. ring: the Ring's axis.
VIEW = dict(lon=-82, lat=-10, heading=14, h=0.38, pitch=61.8, fov=78,
            sun=dict(day=[-60, 38], dusk=[-80, -8], night=[-30, -74], morning=[80, -8]), ring=[157, 62])
HOURS = tuple(VIEW['sun'])
STEEP = 1.25            # how steep a height of 1 over a degree looks (tools/atlas/paint.py's own number)

# What each hour's light is (linear light): sun and sky on the ground, the air's own glow, cloud, the Ring, the towns, and the last step to
# the screen. dark: what the night side still shows of its ground (the Ring's light);
# steep: how steep its heights look, and shade how dark their shadows (a low sun makes too much of both).
LIGHT = dict(
    day=dict(sun=0.245, sky=0.031, air=0.185, cloud=0.228, ring=0.20, town=0.0, dark=0.0, steep=1.0, shade=.8, space=1.0),
    dusk=dict(sun=0.155, sky=0.032, air=0.22, cloud=0.15, ring=0.19, town=0.20, dark=1.0, steep=.45, shade=.5, space=.7),
    night=dict(sun=0.20, sky=0.020, air=0.24, cloud=0.20, ring=0.16, town=0.20, dark=1.1, steep=1.0, shade=.5, space=.5),
    morning=dict(sun=0.42, sky=0.050, air=0.30, cloud=0.26, ring=0.19, town=0.20, dark=1.0, steep=.48, shade=.5, space=.7))
AIR = np.array([0.16, 0.36, 0.80])                      # the blue of the air (the menu planet's and the globe's halo)
THIN = np.array([0.0045, 0.0105, 0.0240])               # how much of each color one straight-down thickness of air takes
RED = np.array([0.020, 0.052, 0.115])                   # ... and what a low sun loses on its long way in
TOWN = np.array([1.0, 0.62, 0.28])
CORAL = np.array([0.77, 0.635, 0.545]), np.array([0.98, 0.785, 0.615])      # the Ring, its inner and outer edge (coral cream: LORE.md, the atlas)
BANDS = ((1.40, .035, .18), (1.47, .05, .32), (1.56, .035, .22), (1.635, .05, .55), (1.70, .04, .42), (1.81, .035, .75), (1.865, .02, .5), (1.93, .05, .26), (2.02, .03, .09))


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def say(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


# ---- the ground without its light ------------------------------------------------------------------------------------------------------

def slopes(h, dl, cl):
    """How steeply the heights h rise east and north (heights a degree)."""
    p = np.pad(h, 1, 'edge')
    return (p[1:-1, 2:] - p[1:-1, :-2]) / 2 / (dl * cl[:, None]), (p[:-2, 1:-1] - p[2:, 1:-1]) / 2 / dl


def hash2(i, j, s):
    n = (i * 374761393 + j * 668265263 + s * 974634917) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n & 0xFFFF).astype(np.float32) / 65535, ((n >> 16) & 0xFFFF).astype(np.float32) / 65535


def gullies(x, y, dx, dy, seed):
    """Spurs and gullies running down a slope: how high (-1..1), and that height's own slope. x, y in gully lengths; dx, dy points along
    the slope's contour and is as long as the slope is steep."""
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = (x - ix).astype(np.float32), (y - iy).astype(np.float32)
    ix, iy = ix.astype(np.int64), iy.astype(np.int64)
    a = b = c = t = 0
    for i in range(-1, 3):
        for j in range(-1, 3):
            u, v = hash2(ix + i, iy + j, seed)
            px, py = fx - i - u + .5, fy - j - v + .5
            w = np.exp(-2 * (px * px + py * py))
            m = 2 * np.pi * (px * dx + py * dy)
            s = -np.sin(m) * w
            a, b, c, t = a + np.cos(m) * w, b + s * dx, c + s * dy, t + w
    return a / t, b / t, c / t


def skin(G, n):
    """Layer n of the finer ground without the light the atlas paints into it, for each hour to light again: skin-n-alb (its colors), -gx and -gy
    (how steeply it rises east and north) and -h. The rivers that wore the heights leave wide flat faces with straight edges on the
    ranges' steepest sides; here those are rounded, their edges bent a little, and gullies run down them. No hill is added or moved."""
    import planet as PL
    import view as V
    q = json.load(open(os.path.join(G, 'ground.json')))[n]
    dl, H, W = q['dl'], q['H'], q['W']
    lat, lon = q['lat0'] - (np.arange(H) + .5) * dl, q['lon0'] + (np.arange(W) + .5) * dl
    cl = np.cos(np.radians(lat)).astype(np.float32)
    blur = lambda a, deg: nd.gaussian_filter(a, deg / dl)
    h = np.load(os.path.join(G, n + '-height.npy')).astype(np.float32)
    inn = nd.distance_transform_edt(np.load(os.path.join(G, n + '-land.npy')) > 127).astype(np.float32) * dl      # (degrees in from the shore)
    # the atlas's light (tools/atlas/paint.py: light() from the upper left, 42 degrees up, then grade()), divided out of its picture
    gx, gy = slopes(nd.gaussian_filter(h, .4), dl, cl)
    e, k = math.radians(42), STEEP
    lit = np.maximum((math.cos(e) * .7071 * k * (gx - gy) + math.sin(e)) / np.sqrt(1 + (gx * gx + gy * gy) * k * k), 0)
    lit = 1 + (np.maximum(.30 + .714 * lit / .669, .26) ** 1.12 - 1) * ss(.03, .22, inn)
    c = np.load(os.path.join(G, n + '-color.npy')).astype(np.float32) / 255 / lit[..., None]
    del lit, gx, gy
    # where the ranges stand steep, away from the shore
    low = blur(h, .30)
    a, b = slopes(blur(h, .10), dl, cl)
    steep = blur(ss(.30, .75, np.sqrt(a * a + b * b)) * ss(.05, .35, inn) * ss(.05, .20, low), .05)
    # (in dark folds the painting has few colors left: there they come from the ground round them)
    mean = lambda a: a @ np.array([.3, .59, .11], np.float32)
    soft = np.stack([blur(c[..., i], .10) for i in range(3)], -1)
    c += (soft * (mean(c) / np.maximum(mean(soft), .02))[..., None] - c) * (.8 * steep)[..., None]
    del soft, a, b
    p = V.vec(*np.meshgrid(lon, lat))
    P = [PL.f4(p[..., i]) for i in range(3)]
    del p
    def noise(f, seed):
        o = np.empty_like(h)
        PL.L.noise(o.size, *P, f, 4, .55, 2.03, seed, 0, o)
        return o
    bend = ss(.18, .50, low) * ss(.20, .80, inn) * .30 / dl
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    x += noise(70, 11) * bend
    y += noise(70, 12) * bend
    del P, bend, low
    bent = lambda a: nd.map_coordinates(a, [y, x], order=1, mode='nearest')
    r, h, steep = bent(blur(h, .040)), bent(h), bent(steep)
    for i in range(3):
        c[..., i] = bent(c[..., i])
    del x, y
    a, b = slopes(blur(r, .06), dl, cl)
    s = np.sqrt(a * a + b * b) + 1e-4
    f = np.minimum(s, 1.3) / s * 1.15
    dx, dy, e = -b * f, a * f, np.zeros_like(h)
    X, Y = np.meshgrid(lon, np.degrees(np.arctanh(np.sin(np.radians(lat)))))     # (Mercator: a gully is as wide as it is long everywhere)
    amp, fr = 1., 1 / .55
    for o in range(6):
        if 1 / fr < 2.8 * dl:
            break
        for j in range(0, H, 256):
            z = slice(j, j + 256)
            u, v, w = gullies(X[z] * fr, Y[z] * fr, dx[z], dy[z], 31 + o)
            e[z] += u * amp
            dx[z] -= w * .55
            dy[z] += v * .55
        fr, amp = fr * 2, amp * .54
        say('skin', n, 'gullies', o + 1)
    del dx, dy, X, Y, a, b
    h += (r + e * .060 * np.clip(s, 0, 1.2) - h) * steep
    del r, e, s
    gx, gy = slopes(h + .4 * (h - blur(h, .045)), dl, cl)       # (the finest folds a little stronger: they show through all that air)
    k = .35 + .65 * ss(.02, .25, inn)                      # (the atlas draws every coast as a step up: no cliff round the whole continent)
    c *= (1 - .16 * np.clip((blur(h, .12) - h) / .10, -.3, 1))[..., None]
    for m, v in (('alb', (np.clip(c, 0, 1.25) / 1.25 * 65535).astype(np.uint16)), ('gx', (gx * k).astype(np.float16)), ('gy', (gy * k).astype(np.float16)), ('h', h.astype(np.float16))):
        np.save(os.path.join(G, 'skin-%s-%s.npy' % (n, m)), v)
    say('skin', n, 'done')


def ground(G, hour=None, sun=None):
    """tools/atlas/view.py's Ground with the skins in it: also reads 'alb' (0..1.25), 'gx', 'gy' and 'cast' (what of the hour's sun gets past the ranges)."""
    import planet as PL
    import view as V
    g = V.Ground(G)
    names = {v['dl']: k for k, v in json.load(open(os.path.join(G, 'ground.json'))).items()}
    g.layers = [a for a in g.layers if names[a[0]] in LAYERS]
    flat = np.zeros((2, 4), np.float32)
    g.globe.update(alb=(g.globe['color'].astype(np.float32) / 255 / 1.25 * 65535).astype(np.uint16), gx=flat, gy=flat, cast=flat + 255)
    for dl, q, a in g.layers:
        n = names[dl]
        for m in ('alb', 'gx', 'gy'):
            a[m] = np.load(os.path.join(G, 'skin-%s-%s.npy' % (n, m)), mmap_mode='r')
        # shadows, from the sun as it stands over the middle of the ground it lights
        h = np.load(os.path.join(G, 'skin-%s-h.npy' % n)).astype(np.float32)
        lon, lat = SUNLIT[hour]
        up = V.vec(lon, lat)
        east = np.array([-math.sin(math.radians(lon)), math.cos(math.radians(lon)), 0.])
        x, y, z = sun @ east, sun @ np.cross(up, east), sun @ up
        w = math.hypot(x, y)
        t = max(z, .10) / w
        cl = np.maximum(np.cos(np.radians(q['lat0'] - (np.arange(q['H']) + .5) * dl)), .05).astype(np.float32)
        o = np.empty_like(h)
        PL.L.shadow(q['W'], q['H'], PL.f4(h * STEEP / dl), 0, int(1.6 / dl), cl, x / w, y / w, t, 2 * t, o)
        a['cast'] = (np.clip(o, 0, 1) * 255).astype(np.uint8)
    return g


LAYERS = ('orbit', 'near')
SUNLIT = dict(day=(-88, 2), dusk=(-98, 3), night=(-88, 2), morning=(-62, 0))      # (where each hour's sun falls: its shadows are cast from there)


# ---- weather ---------------------------------------------------------------------------------------------------------------------------

# Where weather stands (longitude, latitude, how far it reaches in degrees, how thick): over open sea and over the insides of the continents, never
# on a coast, a range or a river that says where you are. storm: arms wound round an eye; heads: fair-weather heads in flocks; veil: thin high streaks.
WEATHER = dict(
    storm=[(-76.9, -4.6, 3.0, 1, .95)],                                       # (longitude, latitude, reach, which way it winds, how thick)
    heads=[(-82.5, 12.5, 4.2, .56), (-77, 14, 3.0, .5), (-64.5, 1.0, 3.4, .5), (-61, -5, 2.4, .5), (-97.5, -5.5, 3.2, .36), (-55, 6, 4, .6), (-73, 11, 2.4, .4), (-66, -9, 3, .45)],
    veil=[(-99, -6, 6, .8), (-91, -9, 5, .7), (-56, 10, 5, .8), (-86, 15, 5, .5)])


def weather(cam, sun, W, H, hour=None):
    """The weather on the picture's own px: how much cloud covers each spot, how brightly the sun lights its heads, how much a thin veil
    covers, and how much sunlight gets past it all to the ground."""
    import planet as PL
    import view as V
    y, x = np.mgrid[0:H, 0:W]
    lon, lat, face = cam.ground((x + .5) / W, (y + .5) / H)
    on = ~np.isnan(face)
    lon, lat = np.nan_to_num(lon), np.nan_to_num(lat)
    p = V.vec(lon, lat).astype(np.float32)
    P = [np.ascontiguousarray(p[..., i]) for i in range(3)]
    def noise(f, o, seed, mode=0, gain=.55, at=None):
        q = np.empty_like(P[0])
        PL.L.noise(q.size, *(at or P), f, o, gain, 2.03, seed, mode, q)
        return q
    w = [noise(12, 5, 900 + i, gain=.6) for i in range(3)]
    at = [PL.f4(P[i] + .035 * w[i]) for i in range(3)]
    def reach(kind, at):
        m = np.zeros_like(P[0])
        for lo, la, r, k in WEATHER[kind]:
            c = V.vec(lo, la)
            m = np.maximum(m, k * np.exp(-1.2 * sum((at[i] - c[i]) ** 2 for i in range(3)) * (57.3 / r) ** 2))
        return m
    big, mid = noise(22, 6, 910, at=at, gain=.6), noise(80, 6, 915, at=at, gain=.66)
    a2 = [PL.f4(P[i] + .008 * w[i]) for i in range(3)]
    lump, fine = noise(130, 6, 920, 2, .62, a2), noise(560, 4, 925, 2, .6, a2)          # (round heads with creases between them)
    high, veil = np.zeros_like(big), np.zeros_like(big)
    # storms: arms wound round an eye, thick at the heart and drawn out into streaks
    for lo, la, r, turn, k in WEATHER['storm']:
        c = V.vec(lo, la)
        e = np.cross([0, 0, 1.], c); e /= np.linalg.norm(e); n = np.cross(c, e)
        q = [P[i] + .010 * w[i] for i in range(3)]
        u, v = sum(q[i] * e[i] for i in range(3)) * 57.3 / r, sum(q[i] * n[i] for i in range(3)) * 57.3 / r
        d = np.sqrt(u * u + v * v) + 1e-3
        a = np.arctan2(v, u) + turn * 2.9 * np.log(d + .10)
        s = np.empty_like(P[0])                             # (noise that follows the arms: long round the eye, short across)
        PL.L.noise(s.size, PL.f4(np.cos(a) * .7), PL.f4(np.sin(a) * .7), PL.f4(np.log(d + .10) * 1.9), 1.7, 7, .66, 2.03, 940, 0, s)
        arm = .5 + .5 * np.cos(2 * a + 1.1 * s)
        body = np.exp(-(d * 1.45) ** 2) * .55 + np.exp(-(d * .95) ** 2.4) * (.62 * arm ** 1.6 - .16) + .62 * s * np.exp(-d * d * .8) + .30 * mid * np.exp(-d * d * .6) - .17 - .9 * np.exp(-(d / .055) ** 2)
        high = np.maximum(high, k * (1 - np.exp(-np.maximum(body, 0) / .30)) * (.36 + 1.3 * lump + .8 * fine))
        veil = np.maximum(veil, k * ss(-.22, .20, body) * np.exp(-(d / 1.3) ** 4) * .9)
    # fair-weather heads in loose flocks, thicker and taller toward the middle of each; the smallest stand alone round it
    field = reach('heads', at) + .60 * big + .45 * mid - .22
    head = np.clip((1.15 * lump + .55 * fine - .46 + .55 * field) / .30, 0, 1) * ss(-.02, .14, field)
    high = np.maximum(high, head * (.42 + .45 * ss(.05, .55, field)))
    # high streaks, drawn out by the wind
    st = [PL.f4(P[0] * .30 + .025 * w[0]), PL.f4(P[1] * .30 + .025 * w[1]), PL.f4((P[2] + .25 * P[1]) * 2.6 + .025 * w[2])]
    veil = np.maximum(veil, reach('veil', at) * ss(-.05, .45, noise(16, 7, 930, at=st, gain=.66) + .25 * mid))
    high, veil = np.clip(high, 0, 1.2) * on, np.clip(veil, 0, 1) * on
    # its light: each head bright toward the sun and dark behind, the tall ones' shade over the low
    s3, o3 = sun.astype(np.float32), cam.o.astype(np.float32)
    mu = p @ s3
    along = s3 - p * mu[..., None]
    along /= np.maximum(np.linalg.norm(along, axis=-1, keepdims=True), 1e-4)
    def toward(t, im):
        """im as it is t planet radii nearer the sun."""
        q = p + along * t - o3
        d = q @ cam.f.astype(np.float32)
        return nd.map_coordinates(im, [(.5 - (q @ cam.upc.astype(np.float32)) / d / cam.ty * .5) * H - .5, ((q @ cam.right.astype(np.float32)) / d / cam.tx * .5 + .5) * W - .5], order=1, mode='nearest', output=np.float32)
    k = 2048 / W
    rise = (toward(-.0006 * k, high) - toward(.0006 * k, high)) * 1.5 + (toward(-.0020, high) - toward(.0020, high)) * .8
    shade = np.zeros_like(high)
    for t in (.0016, .0034, .0060):
        shade = np.maximum(shade, toward(t, high) - high - t * 60)
    puff = np.clip(.84 + 1.2 * rise, .34, 1.45) * (1 - .45 * ss(0, .5, shade)) * (.70 + .42 * ss(.1, 1, high))
    cover = ss(.0, .42, high) * .93
    sun_in = (1 - .55 * ss(.03, .5, np.maximum(toward(.0024, high), .8 * toward(.0044, high)))) * (1 - .12 * toward(.0030, veil))
    say(hour, 'weather: covers %.0f%% of the planet, a third or more of a spot\'s light' % (100 * (np.maximum(cover, .4 * veil)[on] > .33).mean()))
    return cover, puff, veil, sun_in


# ---- the picture -----------------------------------------------------------------------------------------------------------------------

def ring(r):
    """The Ring at r planet radii from the middle: how thick (0..1) and its color. Its nine bands, and fine ringlets in them."""
    t = sum(d * np.exp(-((r - a) / w) ** 2) for a, w, d in BANDS) * .7
    g = np.interp(r, RINGLETS[0], RINGLETS[1])
    k = np.clip((r - 1.35) / .75, 0, 1)[..., None]
    return 1 - np.exp(-t * g / .35 * ((r > 1.36) & (r < 2.1))), (CORAL[0] * (1 - k) + CORAL[1] * k) * (.86 + .14 * g)[..., None]


def ringlets():
    rng = np.random.default_rng(77)
    x = np.linspace(1.3, 2.2, 1800)
    y = sum(a * nd.gaussian_filter1d(rng.standard_normal(1800), s, mode='nearest') * math.sqrt(2 * s) for s, a in ((3, .16), (7, .22), (16, .24), (40, .2)))
    return x, np.clip(1 + y, .25, 1.9)


RINGLETS = ringlets()


def paint(G, hour, W, SS=2):
    """One hour's picture, W across."""
    import planet as PL
    import view as V
    v, Q = VIEW, LIGHT[hour]
    H = W * 5 // 8
    cam = V.Orbit(v['lon'], v['lat'], v['heading'], v['h'], v['pitch'], v['fov'])
    az, el = map(math.radians, v['sun'][hour])
    sun = math.cos(el) * (math.cos(az) * cam.ahead + math.sin(az) * cam.right) + math.sin(el) * cam.up
    axis = V.vec(*v['ring'])
    glim = .5 * cam.up + .6 * cam.right + .6 * cam.ahead                      # (from where the Ring lights the night side)
    glim /= np.linalg.norm(glim)
    g = ground(G, hour, sun)
    say(hour, 'the ground and its shadows are in')

    cover, puff, veil, under = weather(cam, sun, W, H, hour)
    up = lambda a, X, Y: nd.map_coordinates(a, [Y * H - .5, X * W - .5], order=1, mode='nearest', output=np.float32)
    out = np.empty((H, W, 3), np.uint8)
    dither = np.random.default_rng(5)
    for j in range(0, H, 80):
        J = min(H, j + 80)
        y, x = np.mgrid[j * SS:J * SS, 0:W * SS]
        X, Y = (x + .5) / SS / W, (y + .5) / SS / H
        lon, lat, face = cam.ground(X, Y)
        on = ~np.isnan(face)
        lon, lat, face = np.nan_to_num(lon), np.nan_to_num(lat), np.nan_to_num(face)
        d = cam.rays(X, Y)
        col = np.zeros(X.shape + (3,))
        if on.any():
            P = V.vec(lon, lat)
            dist = np.linalg.norm(P - cam.o, axis=-1)
            need = W * SS / (2 * cam.tx) / dist * math.pi / 180
            mu = P @ sun
            r = lambda m: g.read(m, lon, lat, need)
            alb = np.clip(r('alb') * 255 / 65535 * 1.25, 0, 1.25) ** 2.2
            gx, gy = r('gx') * 255 * STEEP * Q['steep'], r('gy') * 255 * STEEP * Q['steep']
            land = r('land')
            lo = np.radians(lon)
            E = np.stack([-np.sin(lo), np.cos(lo), 0 * lo], -1)
            N = np.cross(P, E)
            slope = lambda s: np.maximum((-gx * (E @ s) - gy * (N @ s) + P @ s) / np.sqrt(1 + gx * gx + gy * gy), 0)
            am = np.minimum(1 / np.maximum(mu, .04), 14)[..., None] - 1
            low = np.exp(-RED * am) * ss(-.05, .07, mu)[..., None]             # (the sun, reddened on its way in)
            sky = ss(-.20, .26, mu)[..., None] * (np.array([.80, .91, 1.05]) if hour == 'day' else np.array([1.05, .90, .95]))
            lit = slope(sun) * (1 - Q['shade'] * (1 - r('cast'))) * up(under, X, Y)
            back = alb * (Q['sun'] * lit[..., None] * low + Q['sky'] * sky)
            # the sun on the water: a broad soft sheen
            hv = sun - d
            hv /= np.linalg.norm(hv, axis=-1, keepdims=True)
            c = np.clip((P * hv).sum(-1), 0, 1)
            back += ((.020 * c ** 60 + .05 * c ** 700) * (1 - land) * Q['sun'] * lit)[..., None] * low * np.array([1, .95, .85])
            if Q['dark']:                                                     # the night side: the Ring's light, and the towns
                away = ss(.10, -.12, mu)
                rl = slope(glim) * .8 + .35
                back += alb * (Q['dark'] * rl * away)[..., None] * np.array([.0065, .0085, .0150])
                # (streets: the towns' lights gathered along a web of roads, brightest at the heart, and none on the water)
                at = [np.ascontiguousarray(P[..., i], np.float32) for i in range(3)]
                web = np.empty_like(at[0])
                web2 = np.empty_like(web)
                PL.L.noise(web.size, *at, 260, 2, .5, 2.03, 960, 1, web)
                PL.L.noise(web.size, *at, 900, 2, .5, 2.03, 965, 1, web2)
                n = r('night')
                n = 1.25 * n ** 1.8 * (.30 + .9 * ss(.62, .92, web) + .9 * ss(.60, .90, web2)) * ss(.2, .8, land)
                back += (n * ss(.03, -.10, mu) * Q['town'])[..., None] * TOWN * (1 - .75 * up(cover, X, Y))[..., None]
            # cloud
            cv, vl = up(cover, X, Y)[..., None], up(veil, X, Y)[..., None] * .34
            white = Q['cloud'] * low * (np.clip(mu, 0, 1) ** .7)[..., None]
            back = back * (1 - vl) + (white * .80 + Q['sky'] * sky) * np.array([.40, .90, 1.32]) * vl
            lump = up(puff, X, Y)[..., None]                                  # (its heads show in the sky's light and the Ring's too, or a storm in the dark is a flat gray cutout)
            tint = white * lump + (Q['sky'] * .9 * sky + np.array([.0011, .0018, .0038]) * Q['dark']) * (.22 + .85 * lump ** 1.6)
            back = back * (1 - cv) + tint * cv
            # the air between
            am = np.minimum(1 / np.maximum(face, .03), 24)[..., None] * 1.0
            thin = np.exp(-THIN * am)
            glow = AIR * Q['air'] * (1 - np.exp(-THIN * (am - .9))) * (ss(-.16, .35, mu) + .02 * Q['dark'])[..., None]
            col = np.where(on[..., None], back * thin + glow, 0)
        # past the limb: a black sky, the air's edge, the Ring
        b = d @ cam.o
        near = np.sqrt(np.maximum(cam.o @ cam.o - b * b, 0))
        tip = cam.o + d * (-b)[..., None]
        m = (tip / np.linalg.norm(tip, axis=-1, keepdims=True)) @ sun
        a = np.clip(near - 1, 0, 1)
        lit = ss(-.22, .30, m) + .06 * Q['dark']
        edge = (np.exp(-a / .0030) * .62 + np.exp(-a / .0105) * .20)[..., None] * AIR * np.array([1.0, .98, .95]) + (np.exp(-a / .0016) * .16)[..., None]
        edge = edge * (lit * Q['air'])[..., None]
        space = np.array([.0009, .0014, .0038]) * Q['space'] * (1.15 - .5 * (1 - Y))[..., None]
        t = -(cam.o @ axis) / (d @ axis)
        q = cam.o + d * t[..., None]
        k, rc = ring(np.linalg.norm(q, axis=-1))
        b = q @ sun
        dark = np.where(b < 0, 1 - ss(.94, 1.06, np.sqrt(np.maximum((q * q).sum(-1) - b * b, 0))), 0)
        k = k * (t > 0) * .92
        space = space * (1 - k)[..., None] + rc * (k * Q['ring'] * (1 - .86 * dark))[..., None] + edge
        q = np.where(on[..., None], col, space).reshape(J - j, SS, W, SS, 3).mean((1, 3))
        q = np.clip(q, 0, 1) ** (1 / 2.2) * 255
        out[j:J] = np.clip(q + dither.random(q.shape[:2])[..., None], 0, 255).astype(np.uint8)
        if j % 400 == 0:
            say(hour, 'row', j, 'of', H)
    from PIL import ImageFilter
    return Image.fromarray(out).filter(ImageFilter.UnsharpMask(.8 * W / 3200, 55, 0)), cam


def limb(cam):
    """The limb's circle in the picture (fractions of its width; top: of its height), for the stars to be clipped to."""
    pts = []
    for sx in np.linspace(.05, .95, 41):
        a, b = 0., 1.
        if np.isnan(float(cam.ground(sx, 1.)[2])):
            continue
        for _ in range(30):
            c = (a + b) / 2
            if np.isnan(float(cam.ground(sx, c)[2])):
                a = c
            else:
                b = c
        pts.append((sx, b / cam.aspect))
    p = np.array(pts)
    s = np.linalg.lstsq(np.c_[2 * p, np.ones(len(p))], (p ** 2).sum(1), rcond=None)[0]
    return dict(cx=round(float(s[0]), 5), cy=round(float(s[1]), 5), r=round(math.sqrt(s[2] + s[0] ** 2 + s[1] ** 2), 5), top=round(float(p[:, 1].min() * cam.aspect), 4))


# ---- shared with tools/ringsky/ringsky.py (its clouds and towns), and the drifting cloud tile ------------------------------------------------

def hash3(ix, iy, iz, seed):
    n = (ix * 374761393 + iy * 668265263 + iz * 1274126177 + seed * 974634917) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n & 0xFFFFFF).astype(np.float32) / float(0xFFFFFF)


def vnoise3(x, y, z, seed):
    xi, yi, zi = np.floor(x), np.floor(y), np.floor(z)
    fx, fy, fz = x - xi, y - yi, z - zi
    xi, yi, zi = xi.astype(np.int64), yi.astype(np.int64), zi.astype(np.int64)
    s = lambda t: t * t * (3 - 2 * t)
    u, v, w = s(fx), s(fy), s(fz)
    def h(a, b, c):
        return hash3(xi + a, yi + b, zi + c, seed)
    l0 = (h(0, 0, 0) * (1 - u) + h(1, 0, 0) * u) * (1 - v) + (h(0, 1, 0) * (1 - u) + h(1, 1, 0) * u) * v
    l1 = (h(0, 0, 1) * (1 - u) + h(1, 0, 1) * u) * (1 - v) + (h(0, 1, 1) * (1 - u) + h(1, 1, 1) * u) * v
    return l0 * (1 - w) + l1 * w


def fbm3(p, freq, octaves, seed, gain=0.5):
    x, y, z = p[..., 0] * freq, p[..., 1] * freq, p[..., 2] * freq
    tot, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        tot = tot + amp * vnoise3(x, y, z, seed + o * 31)
        norm += amp
        amp *= gain
        x, y, z = x * 2.03 + 17.1, y * 2.03 + 3.7, z * 2.03 + 11.3
    return tot / norm


def heaps(p, fr, seed):
    """Round heads of cloud packed side by side, about 1 / fr across (p: points, x y z last): 1 on top of each, 0 in the creases between them."""
    q = p * fr - 0.5
    c = np.floor(q)
    f, ci, best = q - c, c.astype(np.int64), np.full(p.shape[:-1], 9.0)
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1):
                r = [hash3(ci[..., 0] + a, ci[..., 1] + b, ci[..., 2] + d, seed + k) for k in range(3)]
                best = np.minimum(best, sum((s + 0.7 * (r[k] - 0.5) - f[..., k]) ** 2 for k, s in enumerate((a, b, d))))
    return np.clip(1 - best * 1.45, 0, 1)


def atlas_lights():
    """The atlas's night lights (art/lore/ithaca-map.webp's alpha: 255 none, 254 down to 225 ever brighter, as
    mplAtlas reads it), spread a little so a town is a glow the speckle of streets can sit in."""
    from PIL import ImageFilter
    a = np.asarray(Image.open(os.path.join(ROOT, 'art/lore/ithaca-map.webp')).convert('RGBA'))[..., 3].astype(np.float32)
    lit = np.where((a < 255) & (a >= 200), np.clip((140 + (254 - a) * 4) / 255, 0, 1), 0)
    im = Image.fromarray((lit * 255).astype(np.uint8), 'L').resize((1024, 512), Image.BILINEAR).filter(ImageFilter.GaussianBlur(3))
    m = np.asarray(im, dtype=np.float32) / 255
    return np.clip(m / max(1e-3, m.max()) * 1.6, 0, 1)


def cloud_tile(size, seed=4711):
    """The near deck of cloud that drifts under the decks: tileable, white, its underside shaded, on transparent."""
    def per_noise(per, s):
        lat = np.array([[hash3(np.int64(i % per), np.int64(j % per), np.int64(0), s) for i in range(per + 1)] for j in range(per + 1)], dtype=np.float32)
        x = np.arange(size) / size * per
        xi = np.floor(x).astype(int)
        fx = x - xi
        fx = fx * fx * (3 - 2 * fx)
        X0, Y0 = np.meshgrid(xi, xi)
        FX, FY = np.meshgrid(fx, fx)
        a, b2, c2, d2 = lat[Y0, X0], lat[Y0, X0 + 1], lat[Y0 + 1, X0], lat[Y0 + 1, X0 + 1]
        return (a * (1 - FX) + b2 * FX) * (1 - FY) + (c2 * (1 - FX) + d2 * FX) * FY
    v = np.zeros((size, size), np.float32)
    amp, tot = 1.0, 0.0
    per = 5
    for o in range(6):
        v += amp * per_noise(per, seed + o * 13)
        tot += amp
        amp *= 0.5
        per *= 2
    v /= tot
    a = ss(0.5, 0.68, v)
    # lit from the upper left: lighter where the field rises toward the light
    sh = np.roll(np.roll(v, 3, axis=0), 3, axis=1)
    lightk = np.clip(0.82 + (v - sh) * 6, 0.62, 1.05)
    rgb = np.stack([lightk * 0.97, lightk * 0.98, lightk * 1.0], -1)
    img = np.concatenate([np.clip(rgb, 0, 1), a[..., None] * 0.92], -1)
    return (img * 255 + 0.5).astype(np.uint8)


def main():
    a = sys.argv[1:]
    G, out, rest = a[0], a[1], a[2:]
    W = int(rest.pop(0)) if rest and rest[0].isdigit() else 3200
    os.makedirs(out, exist_ok=True)
    if 'cloud' in rest:
        Image.fromarray(cloud_tile(512), 'RGBA').save(os.path.join(out, 'orb-cloud.webp'), quality=80, method=6)
        return
    for n in LAYERS:
        if 'skin' in rest or not os.path.exists(os.path.join(G, 'skin-%s-h.npy' % n)):
            skin(G, n)
    if 'skin' in rest:
        return
    for hour in [h for h in HOURS if h in rest] or HOURS:
        im, cam = paint(G, hour, W)
        fn = os.path.join(out, 'orb-%s.webp' % hour)
        im.save(fn, quality=QUALITY[hour], method=6)
        say(fn, im.size, os.path.getsize(fn))
    with open(os.path.join(out, 'orbital-art.js'), 'w') as fh:
        fh.write("// Orbital platforms' backdrop (renderer/post/orbital_sky.py writes this file; ART_GUIDE.md, Batch 39): the pictures, the limb and the view they were painted from.\n")
        fh.write('window.ORBITAL_ART = ' + json.dumps(dict(w=W, h=W * 5 // 8, limb=limb(cam), cloud=512, names=['orb-' + h for h in HOURS] + ['orb-cloud'], view=VIEW)) + ';\n')


QUALITY = dict(day=80, dusk=82, night=82, morning=82)

if __name__ == '__main__':
    main()
