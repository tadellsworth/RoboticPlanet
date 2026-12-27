"""Orbital platforms' backdrop: Ithaca I seen from the Accord station decks (js/orbital.js; ART_GUIDE.md, Batch 39).

The true planet, ray-traced in numpy over Ithaca I's finer ground (tools/atlas/finer.py; ART_GUIDE.md, "Ithaca I's finer
ground"): its coasts, rivers, snow ranges and regions where the atlas has them. The soft light the atlas paints into its
ground is divided out and each hour lights the heights anew, with cast shadows; then the air, a little weather, the towns
after dark and the Ring.

  python3 tools/atlas/finer.py GROUND                                 first, once (needs tools/atlas/make.py land)
  python3 renderer/post/orbital_sky.py GROUND art/orbital             all four hours, 4096 x 2560 (about 25 minutes, 2.4 GB)
  python3 renderer/post/orbital_sky.py GROUND DIR 1600 day dusk       smaller, or only some hours (day dusk night morning)
  python3 renderer/post/orbital_sky.py GROUND DIR skin                only the ground without its light, again (after a change to it)
  python3 renderer/post/orbital_sky.py GROUND DIR cloud               only the drifting cloud tile, orbit-cloud.webp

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
    day=dict(sun=0.245, sky=0.031, air=0.185, cloud=0.330, ring=0.20, town=0.0, dark=0.0, steep=1.0, shade=.8, space=1.0),
    dusk=dict(sun=0.155, sky=0.032, air=0.22, cloud=0.15, ring=0.058, town=0.20, dark=1.0, steep=.45, shade=.5, space=.7),
    night=dict(sun=0.20, sky=0.020, air=0.24, cloud=0.20, ring=0.030, town=0.20, dark=1.1, steep=1.0, shade=.5, space=.5),
    morning=dict(sun=0.42, sky=0.050, air=0.30, cloud=0.26, ring=0.090, town=0.20, dark=1.0, steep=.48, shade=.5, space=.7))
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
    seed = lambda f, o, s, mode=0, gain=.55: noise_on(PL, lon, lat, f, o, s, mode, gain)
    shore(c, inn, dl, seed)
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
    dry = rust(PL, c, h, inn, steep, lon, lat, dl)
    snow(PL, c, h, lon, lat, dl)
    c *= (1 - (.16 * (1 - dry)) * np.clip((blur(h, .12) - h) / .10, -.3, 1))[..., None]
    gx, gy = slopes(h + .4 * (1 - dry) * (h - blur(h, .045)), dl, cl)       # (the finest folds a little stronger: they show through all that air)
    k = ss(.01, .20, inn)                                  # (the atlas draws every coast as a step up: here the land comes down to the water, or a cliff ran round every island)
    h *= ss(0, .20, inn)
    for m, v in (('alb', (np.clip(c, 0, 1.25) / 1.25 * 65535).astype(np.uint16)), ('gx', (gx * k).astype(np.float16)), ('gy', (gy * k).astype(np.float16)), ('h', h.astype(np.float16))):
        np.save(os.path.join(G, 'skin-%s-%s.npy' % (n, m)), v)
    say('skin', n, 'done')


def noise_on(PL, lon, lat, f, o, seed, mode=0, gain=.55):
    """Noise over the window lon x lat, made a strip at a time (its points would take more memory than all the rest)."""
    out = np.empty((len(lat), len(lon)), np.float32)
    lo, la = np.radians(lon), np.radians(lat)
    for j in range(0, len(lat), 256):
        b = la[j:j + 256, None]
        P = [PL.f4(np.cos(b) * np.cos(lo)), PL.f4(np.cos(b) * np.sin(lo)), PL.f4(np.repeat(np.sin(b), len(lo), 1))]
        q = np.empty_like(P[0])
        PL.L.noise(q.size, *P, f, o, gain, 2.03, seed, mode, q)
        out[j:j + 256] = q
    return out


def shore(c, inn, dl, noise):
    """The painting's wide pale beaches, which read as a rim of stone from here, become a thin line of sand: the land's own color runs on nearly
    to the water. (Changes c, the ground without its light.) inn: degrees in from the shore."""
    w = np.minimum(inn / .30, 1) ** 3 + 1e-6
    k = nd.gaussian_filter(w, .13 / dl)
    m = np.stack([nd.gaussian_filter(c[..., i] * w, .13 / dl) / k for i in range(3)], -1)
    del k, w
    grey = lambda a: a @ np.array([.3, .59, .11], np.float32)
    # (only where it is paler than the land behind it: rocks and river mouths stay)
    t = ss(1.02, 1.25, grey(c) / np.maximum(grey(m), .02)) * ss(.42, .16, inn) * (inn > 0)
    c += (m * (1 + .10 * noise(900, 3, 741))[..., None] - c) * t[..., None]
    del m
    beach = ss(.05, .6, nd.gaussian_filter(t, .12 / dl) * 4)
    sand = ss(.036, .010, inn) * (inn > 0) * np.maximum(beach, ss(.10, .35, noise(34, 4, 742)))
    c += (np.array([1.10, 1.01, .79], np.float32) - c) * (.80 * sand)[..., None]


def rust(PL, c, h, inn, steep, lon, lat, dl):
    """The Rust's dry ground as streams and wind leave it, down to a pixel: valleys that branch, beds of rock whose edges wind along the slopes,
    sheets of dark rock where the painting has its dark stains, pale dry stream beds, dunes on the flats, and the big rivers at half the painting's width.
    The hills, the colors and the rivers' courses stay the map's. Changes c and h; returns where (0..1)."""
    H, W = h.shape
    N = .010986328125 / dl                                 # (sizes below are in px of the finest layer)
    blur = lambda a, px: nd.gaussian_filter(a, px * N, mode='nearest')
    grey = lambda a: a @ np.array([.3, .59, .11], np.float32)
    wide = [blur(c[..., i], 40) for i in range(3)]
    ratio = wide[0] / np.maximum(wide[1], .02)
    lum = blur(grey(c), 3)
    snow = blur(((lum > .72) & (blur(c[..., 2], 3) > .80 * lum)).astype(np.float32), 5)
    dry = ss(1.10, 1.28, ratio) * ss(0, .16, inn) * (1 - ss(0, .3, snow)) * (1 - .92 * ss(.15, .75, steep))
    del wide, snow, lum
    i1 = min(W, int(np.nonzero(dry.mean(0) > .01)[0].max(initial=0)) + 64)
    j1 = min(H, int(np.nonzero(dry.mean(1) > .01)[0].max(initial=0)) + 64)
    z = (slice(0, j1), slice(0, i1))
    full = np.zeros((H, W), np.float32)
    full[z] = dry[z]
    c0, h0, C, S = c, h, c[z].copy(), h[z]
    dry, ratio, inn, lon, lat = dry[z], ratio[z], inn[z], lon[:i1], lat[:j1]
    H, W = S.shape
    f = lambda px: 57.3 / .010986328125 / px                # (a noise whose shapes are px across)
    noise = lambda px, o, seed, mode=0, gain=.55: noise_on(PL, lon, lat, f(px), o, seed, mode, gain)
    fine = max(1, int(round(1 / N)))                       # (octaves the coarser layer cannot hold)
    octaves = lambda o: max(1, o - (fine > 1))
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    moved = lambda a, dx, dy: nd.map_coordinates(a, [y + dy, x + dx], order=1, mode='nearest', output=np.float32)
    # the rivers: found in the painting (greener and darker than what lies beside them), taken out, and drawn again at half their width
    s = [blur(C[..., i], 1.2) for i in range(3)]
    rg, lm = s[0] / np.maximum(s[1], .02), .3 * s[0] + .59 * s[1] + .11 * s[2]
    near = blur(rg, 14)
    low = (lm < .985 * blur(lm, 8)) & (inn > .05) & (lm < .62)
    riv = (rg < .90 * near) & low & (ratio > 1.16)
    riv |= (rg < .945 * near) & low & nd.binary_dilation(riv, iterations=max(1, int(4 * N)))
    riv = nd.binary_closing(riv, iterations=max(1, int(4 * N)))
    lab, _ = nd.label(riv, np.ones((3, 3)))
    riv = (np.bincount(lab.ravel()) > 900 * N)[lab] & (lab > 0)
    del s, rg, lm, near, low, lab, ratio
    out = nd.binary_dilation(riv, iterations=max(2, int(6 * N)))
    keep = (~out).astype(np.float32)
    k = blur(keep, 10) + 1e-4
    for i in range(3):
        C[..., i] = np.where(out, blur(C[..., i] * keep, 10) / k, C[..., i])
    del out, keep, k
    d = nd.distance_transform_edt(riv).astype(np.float32)
    m = blur(nd.maximum_filter(d, size=int(17 * N) | 1), 5)
    dx, dy = noise(34, 3, 720) * 7 * N, noise(34, 3, 721) * 7 * N      # (its course wanders a little from the painted one, as rivers do at every size)
    water = np.clip(moved(d - .50 * m, dx, dy) + .5, 0, 1) * ss(.55, 1.0, moved(m, dx, dy))
    away = nd.distance_transform_edt(water < .5).astype(np.float32) / N
    del riv, d, m, dx, dy
    # the relief: the map's own hills, worn by streams down to a pixel, more where the ground is broken than on its plains
    lay = lambda a: np.hypot(*np.gradient(a)) / dl
    base = blur(S, 7)
    wild = ss(-.30, .35, noise(210, 5, 703) + .9 * (lay(blur(S, 8)) - .28))
    cl = PL.f4(np.cos(np.radians(lat)))
    cx, cy, one = PL.f4(dl * cl), PL.f4(np.full(H, dl)), np.ones((H, W), np.float32)
    sea = np.ascontiguousarray(inn <= 0).astype(np.uint8)
    q = PL.f4(np.maximum(base + (noise(26, 5, 701, 0, .6) * (.010 + .022 * wild) + noise(60, 3, 702, 1, .5) * .020 * wild) * ss(0, .12, inn), 1e-4))
    q[sea > 0] = 0
    PL.L.erode(W, H, q, PL.f4(0 * one), PL.f4(3.5 + 6 * wild), one, sea, 0, cx, cy, .05, 3, 1.1, 8192, None)
    A, r, g = np.empty_like(q), np.empty((H, W), np.int32), np.empty_like(q)
    PL.L.flow(W, H, q, one, sea, 0, cx, cy, 5, None, A, r, g)
    A = np.log10(np.maximum(nd.maximum_filter(A, 3 if fine < 2 else 1) / (dl * dl) / N ** 2, 1))      # (what drains through a spot, in cells of the finest layer)
    del r, g, sea, one
    worn = base + (q - blur(q, 14)) + (S - base) * .15
    del q
    # the rock: beds lying nearly level, each its own shade
    t = blur(worn, 1.0) * 26 + 1.6 * noise(220, 4, 711) + .10 * noise(9, octaves(3), 712)
    k = np.floor(t).astype(np.int64)
    tone = np.random.default_rng(9).random(4096).astype(np.float32)
    bed = tone[k % 4096] + (tone[(k + 1) % 4096] - tone[k % 4096]) * ss(.78, 1.0, (t - k).astype(np.float32))
    del t, k
    L = grey(C)
    w = blur(L, 60)
    pale = blur(L, 7) / np.maximum(w, .02)
    q = moved(pale + .17 * noise(90, 4, 713, 0, .6) + .08 * (bed - .5) + .12 * (wild - .5), noise(46, 6, 731, 0, .72) * 46 * N, noise(46, 6, 732, 0, .72) * 46 * N)
    dark = ss(.980, .910, q)
    g = (1.06 - .28 * dark) * (.90 + .20 * bed) * (1 + .10 * noise(14, octaves(5), 714, 0, .62))
    del q, dark, bed, L
    flat = (1 - wild) * ss(.45, .15, lay(blur(worn, 3))) * ss(-.10, .25, noise(160, 5, 715) + (pale - 1) * 1.6)
    dune = np.sin(((x / N) * .42 + (y / N) * 1.02 + noise(160, 3, 716) * 36) * 1.25 + 2.6 * noise(9, 2, 717)) if fine < 2 else 0
    dx, dy = noise(30, 3, 722) * 9 * N, noise(30, 3, 723) * 9 * N
    bedsand = moved(nd.gaussian_filter(ss(2.7, 3.9, A) * ss(6.5, 5.0, A), .6), dx * flat, dy * flat)
    del A, dx, dy
    s = [blur(C[..., i], 22) for i in range(3)]
    ls = np.maximum(.3 * s[0] + .59 * s[1] + .11 * s[2], .02)
    g = g * (w * .55 + ls * .45) / ls * (1 + flat * dune * .05)
    sand = np.clip(.6 * bedsand + .45 * flat, 0, 1)
    fields = .85 * ss(16, 3, away) * ss(-.25, .2, noise(16, 3, 718)) * ss(0, .5, blur(water, 6) * 6)
    for i, (sa, fi, wa) in enumerate(((1.24, .80, .20), (1.32, 1.02, .30), (1.30, .86, .34))):
        a = s[i] * g * (1 + (sa - 1) * sand) * (1 + (fi - 1) * fields)
        a = a * (1 - water) + wa * water
        c0[z + (i,)] = C[..., i] + (a - C[..., i]) * dry
    S += (worn - .004 * water - S) * dry
    return full


def snow(PL, c, h, lon, lat, dl):
    """The snow of the high ranges: the painting's lies on them as a blurred white smear. Here it keeps to the crests and the upper valleys, ends in a
    ragged line, and lets bare rock through where the ground is steepest."""
    blur = lambda a, deg: nd.gaussian_filter(a, deg / dl)
    L, hi, lo = c @ np.array([.3, .59, .11], np.float32), c.max(-1), c.min(-1)
    m = ((hi - lo) / np.maximum(hi, .02) < .26) & (L > .50) & (blur(h, .1) > .22)
    m = nd.binary_opening(m, iterations=2)
    if not m.any():
        return
    w = blur(m.astype(np.float32), .26)
    keep = (blur(m.astype(np.float32), .08) < .02).astype(np.float32)
    k = blur(keep, .30) + 1e-4
    rock = np.stack([blur(c[..., i] * keep, .30) / k for i in range(3)], -1)
    n = lambda f, o, s, mode=0, gain=.6: noise_on(PL, lon, lat, f, o, s, mode, gain)
    cl = np.cos(np.radians(lat)).astype(np.float32)
    gx, gy = slopes(blur(h, .02), dl, cl)
    crest = np.clip((h - blur(h, .22)) / .09, -1, 1)
    fold = n(150, 6, 765, 1, .62)                                              # (sharp crests with gullies between them)
    on = ss(.36, .66, w + .42 * n(170, 7, 761, 0, .70) + .38 * crest + .55 * (fold - .55))
    bare = ss(.40, 1.2, np.hypot(gx, gy)) * ss(-.20, .15, n(420, 4, 762)) * .7
    white = np.array([.95, .965, .99], np.float32) * (.86 + .55 * (fold - .5) + .22 * crest + .12 * n(380, 4, 763))[..., None]
    new = rock * (.92 + .5 * n(160, 5, 764))[..., None]
    new += (white - new) * (on * (1 - bare))[..., None]
    c += (new - c) * ss(.01, .06, w)[..., None]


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

# Where weather stands (longitude, latitude, how far it reaches in degrees, how thick): a little of it, over open sea and over the insides of the
# continents, never on a coast, a range or a river that says where you are. storm: arms wound round an eye; bank: soft fair-weather cloud;
# veil: thin high streaks.
WEATHER = dict(
    storm=[(-76.6, -5.4, 2.0, 1, 1.0)],                                       # (longitude, latitude, reach, which way it winds, how thick)
    bank=[(-83.0, 14.5, 3.4, .80), (-63.5, 3.0, 2.8, .72), (-72.5, 15.5, 3.2, .8), (-69.8, -13.0, 2.6, .85), (-54, 8, 4, .9), (-99.5, -13.0, 2.4, .55)],
    veil=[(-56, 12, 5, .8), (-79.5, -12.0, 3.4, .8), (-90, 17, 5, .6)])


def weather(cam, sun, W, H, hour=None):
    """The weather on the picture's own px: how much cloud covers each spot, how brightly the sun lights its tops, how much a thin veil
    covers, and how much sunlight gets past it all to the ground."""
    import planet as PL
    import view as V
    y, x = np.mgrid[0:H, 0:W]
    lon, lat, face = cam.ground((x + .5) / W, (y + .5) / H)
    on = ~np.isnan(face)
    lon, lat = np.nan_to_num(lon), np.nan_to_num(lat)
    p = V.vec(lon, lat).astype(np.float32)
    del x, y, lon, lat, face
    P = [np.ascontiguousarray(p[..., i]) for i in range(3)]
    def noise(at, f, o, seed, mode=0, gain=.55):
        q = np.empty_like(P[0])
        PL.L.noise(q.size, *at, f, o, gain, 2.03, seed, mode, q)
        return q
    def reach(kind, at):
        m = np.zeros_like(P[0])
        for lo, la, r, k in WEATHER[kind]:
            c = V.vec(lo, la)
            m = np.maximum(m, k * np.exp(-1.2 * sum((at[i] - c[i]) ** 2 for i in range(3)) * (57.3 / r) ** 2))
        return m
    def tops(at, seed):
        """Round heads with soft folds between them, 0..1: big ones made of smaller ones."""
        return np.clip(1.12 - 1.15 * noise(at, 95, 5, seed, 2, .52) * 1.6, 0, 1)
    w = [noise(P, 11, 5, 900 + i, 0, .58) for i in range(3)]
    at = [PL.f4(P[i] + .030 * w[i]) for i in range(3)]
    # fair-weather cloud: one soft-edged sheet of heads in the middle of each bank, torn to nothing round it
    body = reach('bank', at)
    body = np.where(body > .02, body + .85 * noise(at, 19, 4, 910, 0, .52) + .50 * noise(at, 70, 6, 912, 0, .60) - .52, -1)
    head = tops(at, 920)
    thick = np.clip(body * 2.0 + .55 * (head - .55) * (body > -.2), 0, 1.15) * ss(0, .12, body + .06)
    # storms: the same cloud wound round an eye, tighter toward it, in bands with clear air between
    veil = np.zeros_like(body)
    for lo, la, r, turn, k in WEATHER['storm']:
        c = V.vec(lo, la)
        e = np.cross([0, 0, 1.], c); e /= np.linalg.norm(e); n = np.cross(c, e)
        u, v = sum(P[i] * e[i] for i in range(3)) * 57.3 / r, sum(P[i] * n[i] for i in range(3)) * 57.3 / r
        u, v = u + .16 * w[0], v + .16 * w[1]
        d = np.sqrt(u * u + v * v) + 1e-4
        near = d < 2.6
        a = np.arctan2(v, u)
        t = a + turn * 2.35 * np.log(d + .06)                                 # (along an arm t stays the same)
        ld = np.log(d + .06)
        q = [PL.f4(np.cos(t)), PL.f4(np.sin(t)), PL.f4(ld * .85)]     # (cloud drawn out along the arms)
        s1, s2, fine = noise(q, 1.5, 4, 940, 0, .55), noise(q, 4.5, 5, 941, 0, .60), noise(at, 110, 7, 943, 0, .68)
        arms = .5 + .5 * np.cos(2 * t + 1.6 * s1)
        b = 1.10 * np.exp(-(d / .52) ** 2) + (1.25 * arms ** 1.5 - .22) * np.exp(-(d / 1.02) ** 2.6) + (.75 * s1 + .60 * s2 + .75 * fine) * np.exp(-(d / 1.35) ** 2) - .30 * ss(.9, 1.8, d) - .16
        b = np.where(near, b - 1.6 * np.exp(-(d / .060) ** 2), -1)             # (its eye)
        t = np.clip(b * 1.45, 0, 1) * (.70 + .50 * (head - .4) + 1.0 * fine + .25 * s2) * k
        thick = np.maximum(thick, np.clip(t, 0, 1.15))
        veil = np.maximum(veil, k * ss(-.45, .30, b) * np.exp(-(d / 1.5) ** 4) * .80)
        del u, v, d, a, t, ld, q, s1, s2, fine, arms, b, near
    # high streaks, drawn out by the wind
    st = [PL.f4(P[0] * .30 + .025 * w[0]), PL.f4(P[1] * .30 + .025 * w[1]), PL.f4((P[2] + .25 * P[1]) * 2.6 + .025 * w[2])]
    veil = np.maximum(veil, reach('veil', at) * ss(-.02, .50, noise(st, 16, 7, 930, 0, .60)))
    del st, at, w, P, body, head
    high, veil = nd.gaussian_filter(thick, .5 * W / 4096) * on, np.clip(veil, 0, 1) * on
    # its light: tops bright toward the sun and softly shaded behind, the tall ones' shade over the low, and all of its shadow on the ground
    s3, o3 = sun.astype(np.float32), cam.o.astype(np.float32)
    mu = p @ s3
    along = s3 - p * mu[..., None]
    along /= np.maximum(np.linalg.norm(along, axis=-1, keepdims=True), 1e-4)
    def toward(t, im):
        """im as it is t planet radii nearer the sun."""
        q = p + along * t - o3
        d = q @ cam.f.astype(np.float32)
        return nd.map_coordinates(im, [(.5 - (q @ cam.upc.astype(np.float32)) / d / cam.ty * .5) * H - .5, ((q @ cam.right.astype(np.float32)) / d / cam.tx * .5 + .5) * W - .5], order=1, mode='nearest', output=np.float32)
    soft = nd.gaussian_filter(high, 5 * W / 4096)
    rise = (toward(-.0005, high) - toward(.0005, high)) * .55 + (toward(-.0030, soft) - toward(.0030, soft)) * .9
    puff = np.clip(.93 + rise, .50, 1.18) * (.80 + .24 * ss(.15, .95, high))
    cover = ss(.0, .62, high) * .96
    sun_in = (1 - .60 * ss(.04, .6, np.maximum(toward(.0030, soft), .8 * toward(.0052, soft)))) * (1 - .12 * toward(.0030, veil))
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


def paint(G, hour, W, SS=2, box=(0, 0, 1, 1), sky=True):
    """One hour's picture, W across; box: only this part of it (left, top, right and bottom, 0..1), sky False: without its weather, to try things."""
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

    if sky:
        cover, puff, veil, under = weather(cam, sun, W, H, hour)
    else:
        cover, puff, veil, under = np.zeros((4, H, W), np.float32) + np.array([0, 0, 0, 1], np.float32)[:, None, None]
    I0, J0, I1, J1 = (int(round(b * n)) for b, n in zip(box, (W, H, W, H)))
    up = lambda a, X, Y: nd.map_coordinates(a, [Y * H - .5, X * W - .5], order=1, mode='nearest', output=np.float32)
    out = np.empty((H, W, 3), np.uint8)
    dither = np.random.default_rng(5)
    for j in range(J0, J1, 80):
        J = min(J1, j + 80)
        y, x = np.mgrid[j * SS:J * SS, I0 * SS:I1 * SS]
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
        q = np.where(on[..., None], col, space).reshape(J - j, SS, I1 - I0, SS, 3).mean((1, 3))
        q = np.clip(q, 0, 1) ** (1 / 2.2) * 255
        if hour != 'day':                                                     # (a little grain in the dark: without it the still water breaks into squares when the picture is packed)
            q += dither.normal(0, GRAIN, q.shape[:2])[..., None]
        out[j:J, I0:I1] = np.clip(q + dither.random(q.shape[:2])[..., None], 0, 255).astype(np.uint8)
        if j % 400 == 0:
            say(hour, 'row', j, 'of', H)
    from PIL import ImageFilter
    return Image.fromarray(out[J0:J1, I0:I1]).filter(ImageFilter.UnsharpMask(.8 * W / 3200, 55, 0)), cam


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
    W = int(rest.pop(0)) if rest and rest[0].isdigit() else 4096
    os.makedirs(out, exist_ok=True)
    if 'cloud' in rest:
        Image.fromarray(cloud_tile(512), 'RGBA').save(os.path.join(out, 'orbit-cloud.webp'), quality=80, method=6)
        return
    for n in LAYERS:
        if 'skin' in rest or not os.path.exists(os.path.join(G, 'skin-%s-h.npy' % n)):
            skin(G, n)
    if 'skin' in rest:
        return
    for hour in [h for h in HOURS if h in rest] or HOURS:
        im, cam = paint(G, hour, W)
        fn = os.path.join(out, 'orbit-%s.webp' % hour)
        im.save(fn, quality=QUALITY[hour], method=6)
        say(fn, im.size, os.path.getsize(fn))
    with open(os.path.join(out, 'orbital-art.js'), 'w') as fh:
        fh.write("// Orbital platforms' backdrop (renderer/post/orbital_sky.py writes this file; ART_GUIDE.md, Batch 39): the pictures, the limb and the view they were painted from.\n")
        fh.write('window.ORBITAL_ART = ' + json.dumps(dict(w=W, h=W * 5 // 8, limb=limb(cam), cloud=512, names=['orbit-' + h for h in HOURS] + ['orbit-cloud'], view=VIEW)) + ';\n')


QUALITY = dict(day=80, dusk=84, night=90, morning=84)
GRAIN = .8

if __name__ == '__main__':
    main()
