# The Ring's space backdrop (js/ring.js): the deep sky, Ithaca I with its Ring, Argos, Corvane's glare and a few drifting
# rocks, painted once as image layers. Reproducible: fixed seeds, no randomness outside them.
# Usage: python3 tools/ringsky/ringsky.py [look] [outDir] [name ...]
#   look    'shadow' (the installed one: Shadow pass, the planet's light following the day), or the two other concepts
#           from the design canvas, 'crescent' and 'ringplane'
#   outDir  art/ring by default: writes the pictures (.webp) and ring-art.js (the list, sizes and where each goes)
#   name    only these pictures (sky, planet-day, ring-day, argos-day, rocks ...); the rest of ring-art.js then stays as it is
# Set before it:
#   GROUND=folder   the finer ground, made first (python3 tools/atlas/finer.py folder disc; not in the repository). Without it the
#                   planet is painted from art/globe and comes out soft
#   RP=300          the planet's radius in px (648 as installed); SS=1 (2 as installed): paint quick small ones to try things
# The planet is the true one: every place comes from the atlas's data through tools/atlas/view.py. python3 tools/planet-check.py checks
# the finished pictures against it. The Ring is a picture of its own (ring-*), drawn behind the planet; the part of it that passes in front
# is in the planet's. Everything here stands behind the play: calm, and darker than the decks (ART_GUIDE.md, "Space: the shared look").
# Paint all four planets after a change to the ground or the clouds: the game fades one into the next.
# Needs numpy, scipy and Pillow, and 2 GB of memory. About a minute a planet. ART_GUIDE.md: Batch 40, The Ring's backdrop.
import sys, os, json, math, numpy as np
from scipy import ndimage as nd
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'renderer', 'post'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'atlas'))
from orbital_sky import fbm3
import view as V   # which place of Ithaca I lies where in the picture, and its ground (tools/atlas/finer.py)
LOOK = sys.argv[1] if len(sys.argv) > 1 else 'shadow'
ONLY = sys.argv[3:]
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'art', 'ring')
os.makedirs(OUT, exist_ok=True)

def clamp(x, a=0.0, b=1.0): return np.clip(x, a, b)
def sstep(a, b, x): t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t)
def norm(v): v = np.asarray(v, np.float64); return v / np.linalg.norm(v)

def noise2(h, w, scale, seed, octaves=5, gain=0.5):
    """Smooth fractal noise (0..1-ish) on an h x w grid, the coarsest cells `scale` px across."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32); amp, tot, s = 1.0, 0.0, float(scale)
    for _ in range(octaves):
        gh, gw = max(2, int(h / s) + 3), max(2, int(w / s) + 3)
        g = rng.random((gh, gw)).astype(np.float32)
        z = nd.zoom(g, (s, s), order=3, mode='grid-wrap')[:h, :w]
        out += amp * z; tot += amp; amp *= gain; s /= 2
        if s < 1.5: break
    return np.clip(out / tot, 0, 1)

def save(name, rgba, q=86, aq=90):
    a = np.clip(rgba * 255 + 0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a, 'RGBA' if a.shape[2] == 4 else 'RGB')
    p = os.path.join(OUT, name + '.webp')
    im.save(p, 'WEBP', quality=q, method=6, alpha_quality=aq)
    print('wrote', os.path.relpath(p, ROOT), im.size, os.path.getsize(p) // 1024, 'KB')
    return im.size

def down(a, k=2):
    h, w = a.shape[0] // k * k, a.shape[1] // k * k
    a = a[:h, :w]
    return a.reshape(h // k, k, w // k, k, *a.shape[2:]).mean(axis=(1, 3))

def premul_to_straight(c, a):
    return np.where(a[..., None] > 1e-4, c / np.maximum(a[..., None], 1e-4), 0)

def sample(img, u, v):
    """Bilinear lookup in an equirectangular map, u 0..1 round (wrapping), v 0..1 north to south."""
    H, W = img.shape[:2]
    x = (u % 1.0) * W - 0.5; y = clamp(v, 0, 1) * H - 0.5
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = x - x0; fy = y - y0
    x0 %= W; x1 = (x0 + 1) % W; y0 = np.clip(y0, 0, H - 1); y1 = np.clip(y0 + 1, 0, H - 1)
    if img.ndim == 3: fx = fx[..., None]; fy = fy[..., None]
    a = img[y0, x0] * (1 - fx) + img[y0, x1] * fx
    b = img[y1, x0] * (1 - fx) + img[y1, x1] * fx
    return a * (1 - fy) + b * fy

# ------------------------------------------------------------------------------------------------------- Ithaca I + Ring
# The same planet as the Contingency globe, spot for spot: tools/atlas/view.py says which place lies under each px of the disc, and the
# ground comes from tools/atlas/finer.py's layers (the folder GROUND names), or without them from the globe's own picture, a little softer.
RING_BANDS = [  # (radius in planet radii, half-width, optical depth): the menu planet's five bands, filled out
    (1.40, 0.035, 0.18), (1.47, 0.05, 0.32), (1.56, 0.035, 0.22), (1.635, 0.05, 0.55), (1.70, 0.04, 0.42),
    (1.81, 0.035, 0.75), (1.865, 0.02, 0.5), (1.93, 0.05, 0.26), (2.02, 0.03, 0.09),
]
_BOX = np.random.default_rng(505).random((64, 64, 64)).astype(np.float32)
def fbm(p, freq, octaves, gain=0.55, seed=0):
    """Smooth noise over points p (n x 3), 0..1 and about 0.5, its largest shapes 1 / freq across, each octave half the size and gain as strong."""
    out, amp, tot = 0.0, 1.0, 0.0; at = np.random.default_rng(seed).random((octaves, 3)) * 64
    for o in range(octaves):
        q = p * freq + at[o]; i = np.floor(q); f = q - i; q = i + f * f * (3 - 2 * f)
        out = out + amp * nd.map_coordinates(_BOX, [q[..., k] for k in range(3)], order=1, mode='grid-wrap', output=np.float32); tot += amp; amp *= gain; freq *= 2.03
    return out / tot

SKY = np.array([0.038, 0.042, 0.068])            # the deep sky where the Ring lies, in screen color (0..1)
RHO0, RHO1, RN = 1.30, 2.16, 8192                # the Ring's profile, one line from its inner edge outward, RN samples

def ring_profile():
    """The Ring from its inner edge to its outer one: its optical depth and its color, [tau, r, g, b] by radius, and softer and softer copies
    of it (each twice as soft): bands, some thousand ringlets of every width, two clean gaps, gray grit in the thin parts, coral dust in the thick."""
    rho = np.linspace(RHO0, RHO1, RN); t = sum(d * np.exp(-((rho - r0) / w) ** 2) for r0, w, d in RING_BANDS); rng = np.random.default_rng(77)
    def lines(f, n): return np.interp(rho * f, np.arange(int(RHO1 * f) + 3), rng.normal(0, 1, int(RHO1 * f) + 3)) * n
    fine = sum(lines(f, 0.17 * (30 / f) ** 0.18) for f in (22, 41, 77, 140, 260, 430))
    t = t * 0.7 * np.exp(1.15 * fine); hue = sum(lines(f, 0.6) for f in (13, 37, 90))
    for a, b, k in ((1.735, 1.765, 0.10), (1.892, 1.899, 0.20), (1.515, 1.521, 0.35)): t *= 1 - (1 - k) * sstep(a - 0.004, a, rho) * (1 - sstep(b, b + 0.004, rho))   # the gaps
    t *= sstep(1.345, 1.385, rho) * (1 - sstep(2.05, 2.10, rho))
    k = clamp((rho - 1.35) / 0.70)[:, None]; col = np.array([0.80, 0.665, 0.565]) * (1 - k) + np.array([0.985, 0.80, 0.635]) * k
    col = col * (1 + 0.05 * hue)[:, None] * (np.array([1, 1, 1]) + 0.035 * hue[:, None] * np.array([1, 0, -1.2]))
    out = [np.concatenate([t[:, None], col], 1).astype(np.float32)]
    for i in range(1, 8): out.append(nd.gaussian_filter1d(out[0], 0.6 * 2 ** i, axis=0, mode='nearest'))
    return np.stack(out)

RING = ring_profile()

def ring_at(rho, wide):
    """tau and color of the Ring at radius rho, where a sample covers `wide` planet radii of it (so its ringlets never sparkle)."""
    x = clamp((rho - RHO0) / (RHO1 - RHO0) * (RN - 1), 0, RN - 1.001); i = x.astype(np.int64); f = (x - i)[..., None].astype(np.float32)
    l = clamp(np.log2(np.maximum(wide / (RHO1 - RHO0) * RN / 1.2, 1)), 0, len(RING) - 1.001); j = l.astype(np.int64); g = (l - j)[..., None].astype(np.float32)
    at = lambda k: RING[k, i] * (1 - f) + RING[k, i + 1] * f
    q = at(j) * (1 - g) + at(j + 1) * g; return np.where((rho > RHO0) & (rho < RHO1), q[..., 0], 0), q[..., 1:]

def ring_normal(vw): e = math.asin(vw['open']); c, s = math.cos(vw['tilt']), math.sin(vw['tilt']); return np.array([-math.cos(e) * s, math.cos(e) * c, -math.sin(e)])

def ring_light(x, y, vw, L, px):
    """The Ring under x, y (planet radii from the middle; a sample is px of them wide): its light and how much it hides, and whether it's before the planet's middle."""
    n = ring_normal(vw); tz = -(n[0] * x + n[1] * y) / n[2]; rho = np.sqrt(x * x + y * y + tz * tz); r1 = np.maximum(rho, 1e-3)
    gx, gy = (x - tz * n[0] / n[2]) / r1, (y - tz * n[1] / n[2]) / r1                # (how fast rho grows across the picture: how much of the Ring a sample covers)
    tau, col = ring_at(rho, np.hypot(gx, gy) * px); alpha = 1 - np.exp(-tau / max(abs(n[2]), 0.04)); th = np.arctan2(tz * 1.0, x * math.cos(vw['tilt']) + y * math.sin(vw['tilt']))
    clump = 1 + 0.05 * np.sin(th * 3 + rho * 5) + 0.03 * np.sin(th * 7 - rho * 8)   # (what is left of a broken moon is never quite even)
    b = x * L[0] + y * L[1] + tz * L[2]; q = np.sqrt(np.maximum(rho * rho - b * b, 0)); sh = np.where(b < 0, 1 - sstep(0.965, 1.035, q), 0)   # (the planet's shadow, soft at its edge)
    thin = 4.2 * tau / 0.7 * np.exp(-tau * 2.6)                                      # (seen from its dark face, or against the sun: the light its thin parts let through)
    k = 1.0 if np.sign(n @ L) == np.sign(n[2]) else 0.45; k *= sstep(-0.05, 0.45, abs(float(n @ L))) * 0.45 + 0.55
    bright = alpha * k + thin * (1 - k) * 0.55
    return col * (bright * clump * (1 - 0.94 * sh))[..., None] * 0.92, alpha * 0.92, tz > 0

# (longitude, latitude, reach along and across in degrees, which way it lies, how much): where the weather is. Few and far from what tells
# the planet apart: its open seas, the empty middle of the Rust, thin fair-weather cloud over the forest
FRONTS = [(-139, -44, 15, 5.5, -16, 1.0), (-30, -14, 11, 7, 25, 0.95), (-52, -37, 15, 4.5, -18, 0.9), (-20, -34, 13, 9, 0, 0.8), (-41, 71, 6, 3.5, 0, 0.5)]
WISPS = [(-108, -31, 15, 3.4, -8, 0.8), (-104, -47, 17, 4, 8, 0.9), (-172, 6, 5, 15, 6, 0.9), (-178, 46, 11, 4, 34, 0.8)]
PUFFS = [(-58, -9, 5, 3.4, 10, 0.9)]
STORMS = [(-30, -15, 9, 2.4), (-52, -36, 7, -2.2)]           # (longitude, latitude, reach, turn): eyes the banks wind up round
CLEAR = [(-118, 38, 17, 8, -28), (-92, 8, 5, 13, 14), (-62, 5, 12, 11, 0), (-48, 30, 5, 12, 0), (-70, 57, 13, 4, 0), (-95, 78, 60, 13, 0)]   # (kept clear: the snow ranges, the strait and the Shoals, the ice)

def patch(lon, lat, spots):
    """How much each spot lies in the patches listed: 1 in the middle of one, 0 far out."""
    out = np.zeros(lon.shape, np.float32)
    for lo, la, a, b, turn, *w in spots:
        dx = ((lon - lo + 180) % 360 - 180) * np.cos(np.radians((lat + la) / 2)); dy = lat - la; c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        out = np.maximum(out, (w[0] if w else 1) * np.exp(-(((dx * c + dy * s) / a) ** 2 + ((dy * c - dx * s) / b) ** 2) * 0.7).astype(np.float32))
    return out

def wind(p):
    """Which way the air moves over the points p, about 1 long: along the parallels, winding round each storm, with eddies between."""
    e = np.stack([-p[:, 1], p[:, 0], np.zeros(len(p))], -1); v = e * (0.25 + 0.75 * np.cos(4.2 * np.arcsin(clamp(p[:, 2], -1, 1))))[:, None]
    for lo, la, r, turn in STORMS:
        c = V.vec(lo, la); d = np.degrees(np.arccos(clamp(p @ c, -1, 1))) / r; k = np.exp(-(d / 1.5) ** 2) * 2.6 * np.sign(turn); s = np.cross(c, p); s /= np.linalg.norm(s, axis=-1, keepdims=True) + 1e-6
        v = v * (1 - 0.9 * np.exp(-(d / 1.5) ** 2))[:, None] + s * k[:, None] - (c - p) * (0.9 * np.abs(k))[:, None] * 0.6
    n = np.stack([fbm(p, 4.5, 2, 0.5, 40 + k) for k in range(3)], -1) - 0.5; return v + 2.6 * np.cross(p, n)

def weather(p, lon, lat):
    """How high the cloud stands over the points p of the ground (on the unit sphere; 0 none, 1 the tops of the thickest banks)."""
    unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True); a = np.stack([fbm(p, 3.0, 4, 0.55, 520 + k) for k in range(3)], -1) - 0.5; q = p.copy()
    for lo, la, r, turn in STORMS:                                                   # (the banks wound round an eye, the tighter the nearer)
        c = V.vec(lo, la); d = np.degrees(np.arccos(clamp(q @ c, -1, 1))); near = d < 3.4 * r
        if not near.any(): continue
        t = turn * np.exp(-(d[near] / r) ** 1.2); v = q[near]; q[near] = v * np.cos(t)[:, None] + np.cross(c, v) * np.sin(t)[:, None] + c * ((v @ c) * (1 - np.cos(t)))[:, None]
    wl, wb = V.lonlat(unit(q + 0.13 * a)); clear = 1 - 0.95 * patch(lon, lat, CLEAR); front = patch(wl, wb, FRONTS) * clear; wisp = patch(wl, wb, WISPS) * (0.35 + 0.65 * clear); flock = patch(wl, wb, PUFFS) * clear
    out = np.zeros(len(p), np.float32); k = np.maximum(np.maximum(front, wisp), flock) > 0.03
    if not k.any(): return out
    p, q, front, wisp, flock = p[k], q[k], front[k], wisp[k], flock[k]
    e = np.stack([fbm(p, 15, 5, 0.6, 530 + j) for j in range(3)], -1) - 0.5; r = p + 0.045 * e      # (torn by the wind, at every size down to a dot from here)
    v = wind(p); f1 = f2 = 0.0; s0, s1 = r, r                                          # (drawn out along it: the same noise taken along a stretch of the wind's path)
    for j in range(7):
        g = 1 - (j / 7) ** 2; f1 = f1 + g * (fbm(s0, 26, 5, 0.62, 575) + (fbm(s1, 26, 5, 0.62, 575) if j else 0)) / (1 if j else 1); s0 = unit(s0 + 0.011 * v); s1 = unit(s1 - 0.011 * v)
    w = sum((1 - (j / 7) ** 2) * (2 if j else 1) for j in range(7)); drawn = 0.5 + (f1 / w - 0.5) * 2.1
    big = fbm(r, 8, 4, 0.55, 505); torn = fbm(r + 0.02 * e, 24, 7, 0.62, 571); lump = fbm(r, 70, 5, 0.62, 581)
    h = 1.10 * front + 0.75 * (big - 0.5) + 0.85 * (drawn - 0.5) + 0.75 * (torn - 0.5) - 0.50; bank = (1 - np.exp(-np.maximum(h, 0) * 3.2)) * (0.62 + 0.9 * (lump - 0.32)) * sstep(0.03, 0.2, front)
    sheet = 0.42 * sstep(0.0, 0.5, 0.75 * front + 1.0 * (drawn - 0.5) - 0.10) * sstep(0.04, 0.3, front)
    veil = np.zeros(len(p), np.float32); m = wisp > 0.05                               # (ice cloud, high up: thin bundles of threads drawn far out along the wind, the ground showing through)
    if m.any():
        t0 = p[m] + 0.010 * e[m]; t1, u, n, g = t0, v[m], 0.0, 0.0; fan = fbm(t0, 14, 3, 0.55, 603)
        for j in range(13): w = 1 - (j / 13) ** 2; n = n + w * (fbm(t0, 115, 3, 0.6, 607) + fbm(t1, 115, 3, 0.6, 607)); g += 2 * w; t0 = unit(t0 + 0.0065 * u); t1 = unit(t1 - 0.0065 * u)
        veil[m] = 0.36 * sstep(0.0, 0.75, 0.70 * wisp[m] + 1.7 * (fan - 0.5) + 0.8 * (drawn[m] - 0.5) - 0.18) * sstep(-0.18, 0.30, (n / g - 0.5) * 3.4 + 0.5 * (fan - 0.5)) * sstep(0.05, 0.35, wisp[m])
    cell = fbm(p, 26, 4, 0.55, 597) - 0.5; c = fbm(p + 0.010 * e, 88, 4, 0.52, 591) - 0.5; puff = 0.80 * sstep(-0.05, 0.42, 0.95 * flock + 1.3 * cell + 0.55 * c - 0.62) * (0.72 + 0.9 * (c + 0.25))     # (a few soft fair-weather banks: a scatter of small heaps reads as dust on the picture)
    out[k] = clamp(np.maximum(np.maximum(bank, sheet), np.maximum(veil, puff))); return out

def cloud_light(h, L, R):
    """Banks of height h (an image, the planet R px across its half) in light L: [how much hides the ground, its own light and shade, its
    shadow on the ground]. The low sun picks out every head and lays the taller ones' shadows over the lower."""
    lx, ly = L[0], L[1]; ll = max(math.hypot(lx, ly), 1e-3); ux, uy = lx / ll, ly / ll; hgt = 0.012 * R
    at = lambda im, t: nd.shift(im, (-uy * t, -ux * t), order=1, mode='nearest')      # (the picture as seen t px nearer the light)
    slope = sum(w * (at(h, -t) - at(h, t)) / (2 * t) for t, w in ((0.0016 * R, 0.40), (0.0045 * R, 0.60))) * -hgt   # (rising toward the light: its face is turned away from it)
    shade = np.zeros_like(h); fall = 0.75                                             # (how fast a ray comes down)
    for t in np.array([0.0025, 0.005, 0.009, 0.014]) * R: shade = np.maximum(shade, at(h, t) - h - t * fall / hgt)
    own = clamp(0.86 - 0.95 * slope, 0.45, 1.22) * (1 - 0.45 * sstep(0.0, 0.5, shade))
    cast = np.maximum(at(h, 0.0035 * R), at(h, 0.007 * R) * 0.75)
    return sstep(0.02, 0.62, h) ** 0.85, own * (0.80 + 0.24 * sstep(0.1, 0.9, h)), sstep(0.12, 0.60, cast)

def relight(G, lon, lat, need, E, N, U):
    """The ground's color has a soft light from the upper left of the map in it (tools/atlas/paint.py: light). What to multiply it by so that its
    slopes are lit from the picture's own sun: toward it E east, N north and U up. The highest slopes get spurs too fine for the ground's layer."""
    d = np.maximum(0.6 / need, 0.022); k = np.maximum(np.cos(np.radians(lat)), 0.06); high = sstep(0.35, 0.8, G.read('height', lon, lat, need)); m = high > 0
    def h(a, b):
        b = np.clip(b, -89.9, 89.9); spur = np.zeros(a.shape, np.float32); spur[m] = np.abs(fbm(V.vec(a[m], b[m]), 150, 3, 0.6, 611) - 0.5); return G.read('height', a, b, need), spur
    (e1, s1), (w1, s2), (n1, s3), (z1, s4) = h(lon + d / k, lat), h(lon - d / k, lat), h(lon, lat + d), h(lon, lat - d); q = 1.25 / (2 * d); dx, dy, fx, fy = (e1 - w1) * q, (n1 - z1) * q, -(s1 - s2) * q * 0.16 * high, -(s3 - s4) * q * 0.16 * high
    def lit(e, n, u, dx=dx, dy=dy):
        up = np.sqrt(1 + dx * dx + dy * dy)
        return 0.30 + 0.70 * 1.02 * np.maximum((-dx * e - dy * n + u) / up, 0) / u
    s = math.cos(math.radians(42)); old = lit(-0.7071 * s, 0.7071 * s, math.sin(math.radians(42)))
    u = np.maximum(U, 0.50); g = np.sqrt(np.maximum(1 - u * u, 0)) / np.maximum(np.hypot(E, N), 1e-3); return np.clip(lit(E * g, N * g, u, dx + fx, dy + fy) / old, 0.55, 1.9)      # (never as if it stood lower than 30 degrees: longer shadows only make noise)

def snows(G):
    """The finer ground draws the snow of the high ranges as flat gray faces, like folded paper: here the same snow lies on ridges and gullies worn down to
    a cell of the layer (the streams of tools/atlas/planet.c), its edge ragged, a little bare rock in its steepest folds. Changes the ground's layers in memory."""
    import planet as PL
    from orbital_sky import noise_on
    G.layers = G.layers[:1]                                                           # (from this far the coarsest layer holds all there is to see)
    for dl, q, a in G.layers:
        lon, lat = q['lon0'] + (np.arange(q['W']) + .5) * dl, q['lat0'] - (np.arange(q['H']) + .5) * dl; j1 = int((q['lat0'] - 2) / dl); z = slice(0, j1); lat = lat[z]
        c = np.asarray(a['color'][z]).astype(np.float32) / 255; h = np.asarray(a['height'][z]).astype(np.float32); land = np.asarray(a['land'][z]); hi, lo = c.max(-1), c.min(-1); L = c @ np.array([.3, .59, .11], np.float32); sat = (hi - lo) / np.maximum(hi, .02)
        bright = (L > .70) & (sat < .20); m = bright | ((sat < .24) & (L > .30) & (nd.uniform_filter(bright.astype(np.float32), 9) > .22)); m = nd.binary_closing(m, iterations=2) & (h > .30) & (land > 127); m &= (lat < 63)[:, None]; del hi, lo, L, sat, bright
        f = lambda px: 57.3 / dl / px; n = lambda px, o, seed, mode=0, gain=.55: noise_on(PL, lon, lat, f(px), o, seed, mode, gain)
        w = nd.gaussian_filter(m.astype(np.float32), 5); keep = (~nd.binary_dilation(m, iterations=2)).astype(np.float32); k = nd.gaussian_filter(keep, 6) + 1e-4; near = np.stack([nd.gaussian_filter(c[..., i] * keep, 6) / k for i in range(3)], -1); del keep, k
        W, H = len(lon), len(lat); cl = np.cos(np.radians(lat)); cx, cy = PL.f4(dl * np.maximum(cl, .12)), PL.f4(np.full(H, dl)); one = np.ones((H, W), np.float32); base = nd.gaussian_filter(h, 2.2); t = PL.f4(np.maximum(base + .12 * (n(9, 4, 751, 0, .62) + .7 * n(26, 4, 752, 1, .6)) * np.minimum(h * 4, 1), 1e-4)); sea = np.ascontiguousarray(land < 128).astype(np.uint8); t[sea > 0] = 0
        PL.L.erode(W, H, t, PL.f4(0 * one), PL.f4(9 * one), one, sea, 0, cx, cy, .03, 2, 1.6, 8193, None); d = t - nd.gaussian_filter(t, 5); del one, sea, t
        worn = base + 1.15 * d; x = sstep(.02, .30, w); new = h + (worn - h) * x; gy, gx = np.gradient(new); gx = gx / (dl * np.maximum(cl, .06))[:, None] * 1.25; gy = -gy / dl * 1.25
        s, u = math.cos(math.radians(42)) * .7071, math.sin(math.radians(42)); old = .30 + .70 * 1.02 * np.maximum((gx * s - gy * s + u) / np.sqrt(1 + gx * gx + gy * gy), 0) / u     # (the light the painting would have on it, for relight to take out again)
        on = sstep(.22, .74, w + .55 * n(7, 4, 753, 0, .7) + 1.2 * d); bare = sstep(.9, 2.2, np.hypot(gx, gy)) * sstep(-.25, .25, n(6, 3, 754, 0, .65)) * .62; white = np.array([.945, .955, .975], np.float32) * (1 + .05 * n(40, 5, 755))[..., None]
        flat = near * (1 - on)[..., None] + (white + (near * .85 - white) * bare[..., None]) * on[..., None]; flat = np.where(on[..., None] < 1, flat, flat); lit = flat * (old ** (1 / 2.2))[..., None]; y = sstep(.03, .12, w)[..., None]; c = c * (1 - y) + lit * y
        C = np.asarray(a['color']).astype(np.float16); C[z] = c * 255; hh = np.asarray(a['height']).astype(np.float16); hh[z] = new; a['color'], a['height'] = C, hh
    return G

def towns(G, vw, R, seed=841):
    """The colonies' lights on this side: [x, y in px from the middle, how squarely it faces you, how bright, how white] of some ten thousand small
    lights, thick where the atlas has a town and strung along the streets and roads that run out of it."""
    rng = np.random.default_rng(seed); n = 1500000; z = rng.random(n) * 2 - 1; la = np.degrees(np.arcsin(z)); lo = rng.random(n) * 360 - 180; D = V.Disc(vw['lon'], vw['lat'], vw['roll'])
    r1, r2, r3 = rng.random(n), rng.random(n), rng.random(n); x, y, f = D.place(lo, la); k = f > 0.02; lo, la, x, y, f, r1, r2, r3 = (v[k] for v in (lo, la, x, y, f, r1, r2, r3))
    near = [G.read('night', lo + a / np.maximum(np.cos(np.radians(la)), 0.1), la + b, 20) for a, b in ((0, 0), (0.09, 0), (-0.09, 0), (0, 0.09), (0, -0.09), (0.2, 0.2), (-0.2, 0.2), (0.2, -0.2), (-0.2, -0.2))]
    t = 0.5 * near[0] + 0.5 * np.mean(near, 0); k = t > 0.012; lo, la, x, y, f, r1, r2, r3, t = (v[k] for v in (lo, la, x, y, f, r1, r2, r3, t)); p = V.vec(lo, la)
    web = np.maximum(1 - np.abs(2 * fbm3(p, 62, 3, seed) - 1), 1 - np.abs(2 * fbm3(p, 118, 2, seed + 9) - 1)); street = sstep(0.80, 0.97, web)
    k = r1 < clamp(t ** 0.85 * (0.07 + 0.80 * street)); b = (0.07 + 0.16 * street[k] + 1.3 * r2[k] ** 9) * (0.35 + 1.5 * t[k] ** 2)
    return x[k] * R, y[k] * R, f[k], b, r3[k] ** 2

def splat(N, x, y, b, s=0.55):
    """Small round lights of brightness b at x, y (px) on an N x N picture, each s px soft."""
    out = np.zeros((N, N, b.shape[1]), np.float32); i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    for dj in range(-2, 3):
        for di in range(-2, 3):
            a, c = i + di, j + dj; k = (a >= 0) & (a < N) & (c >= 0) & (c < N); w = np.exp(-((a + 0.5 - x) ** 2 + (c + 0.5 - y) ** 2) / (2 * s * s))[k]; np.add.at(out, (c[k], a[k]), b[k] * w[:, None])
    return out

def shrink(a, k):
    """An image (h x w x channels, linear light) k times smaller, crisply."""
    return np.stack([np.asarray(Image.fromarray(a[..., c]).resize((a.shape[1] // k, a.shape[0] // k), Image.LANCZOS)) for c in range(a.shape[2])], -1)

_SKY = {}
def planet_picture(R, L, vw, expo=0.5, low=True, lights=0.0, air=0.10, ring_glow=0.40, ice=1.0, glint=1.0, red=1.0, gold=0.0, ss=int(os.environ.get('SS', 2))):
    """Ithaca I, R px in radius, seen as vw says and lit by L (x right, y down, z toward you): the disc, its air, and the part of the Ring before it.
    expo: how bright it is taken (it stands behind the play); low: low light (a warmer sun); lights: the towns'; ice, glint and red: how
    much of the ice cap's white, of the sun on the water and of the low sun's red; gold: how much stronger The Long Grass's gold. Returns RGBA (straight alpha) and its middle."""
    L = norm(L); N = int(R * 1.075) * 2; S = N * ss; D = V.Disc(vw['lon'], vw['lat'], vw['roll']); n = ring_normal(vw); ln = float(L @ n); need = R * ss * math.pi / 180; back = max(0.0, -L[2]); ll = math.hypot(L[0], L[1])
    if (R, ss) not in _SKY:                                                           # (the same weather at every hour: the game fades one picture into the next)
        h = np.zeros((S, S), np.float32)
        for j in range(0, S, 64):
            y, x = np.mgrid[j:min(S, j + 64), 0:S].astype(np.float64); lo, la, z = D.ground(((x + 0.5) / ss - N / 2) / R, ((y + 0.5) / ss - N / 2) / R); i = ~np.isnan(z)
            if i.any(): b = h[j:j + 64]; b[i] = weather(V.vec(lo[i], la[i]), lo[i], la[i])
        _SKY[R, ss] = h
    cl, clit, csh = cloud_light(_SKY[R, ss], L, R * ss); O = np.zeros((S, S, 4), np.float32); sun = np.array([1.06, 0.96, 0.86]) if low else np.array([1.0, 1.0, 1.0])
    for j in range(0, S, 96):
        J = slice(j, min(S, j + 96)); y, x = np.mgrid[J, 0:S].astype(np.float64); x = ((x + 0.5) / ss - N / 2) / R; y = ((y + 0.5) / ss - N / 2) / R; d = np.hypot(x, y); lo, la, z = D.ground(x, y); ins = ~np.isnan(z); z = np.nan_to_num(z)
        P = np.stack([x, y, z], -1); mu = P @ L; side = (x * L[0] + y * L[1]) / np.maximum(d, 1e-3) / max(ll, 0.12); o = np.zeros(x.shape + (3,)); A = ins.astype(np.float64)
        if ins.any():
            i = ins; lo, la, z, mu, P = lo[i], la[i], z[i], mu[i], P[i]; W = L @ D.M; a, b = np.radians(lo), np.radians(la)      # (W: the sun in the planet's own axes)
            E = -np.sin(a) * W[0] + np.cos(a) * W[1]; Nn = -np.sin(b) * np.cos(a) * W[0] - np.sin(b) * np.sin(a) * W[1] + np.cos(b) * W[2]
            c = (np.clip(G_.read('color', lo, la, need), 0, 420) / 255.0) ** 2.2; land = G_.read('land', lo, la, need)
            gl = land * sstep(-56, -46, lo) * sstep(4, 14, la) * sstep(70, 60, la) * sstep(0.10, 0.45, 1 - c[:, 2] / np.maximum(c[:, 0], 0.02)); c = c * (1 + gl[:, None] * np.array([1.00, 0.80, 0.0]) * gold)     # (by day The Long Grass lies in the last of the light, under the bluest air: its gold a little stronger, or it reads as gray)
            r = relight(G_, lo, la, need, E, Nn, np.maximum(mu, 0)); c = c * (1 + (r - 1) * land * sstep(0.0, 0.12, mu + 0.05))[:, None]
            g = c @ np.array([0.2126, 0.7152, 0.0722]); wh = sstep(0.42, 0.80, g) * land; c = c * (1 + 0.10 * wh)[:, None] * (1 - (1 - ice) * wh * sstep(50, 64, la))[:, None]
            way = 1 / (np.maximum(mu, 0) + 0.12) - 1 / 1.12; ray = np.exp(-way[:, None] * np.array([0.020, 0.020 + 0.032 * red, 0.020 + 0.095 * red])) * sun                  # (the lower it stands the more air its light has come through: warm at the edge of night)
            t = -(P @ n) / ln; q = np.linalg.norm(P + t[:, None] * L, axis=-1); rsh = np.where(t > 0, np.exp(-1.0 * ring_at(q, np.full(q.shape, 2.5 / R))[0]), 1); lam = clamp((mu + 0.045) / 1.045) * rsh   # (rsh: the Ring's shadow on it)
            k, kl, ks = cl[J][i], clit[J][i], csh[J][i]; f = c * (lam * (1 - 0.55 * ks))[:, None] * ray * expo
            hv = norm(L + np.array([0, 0, 1.0])); wet = clamp(P @ hv); gl = (0.55 * wet ** 420 + 0.12 * wet ** 60) * (1 - land) * sstep(0.02, 0.2, mu) * rsh * (0.25 + 0.75 * back ** 0.3 if low else 0.35) * glint; f += gl[:, None] * ray * expo * np.array([1.0, 0.93, 0.80])   # (the sun on the water)
            f = f * (1 - 0.94 * k)[:, None] + (k * 0.94 * kl * clamp((mu + 0.07) / 1.07) ** 0.85 * rsh * 0.92 * expo)[:, None] * ray * np.array([0.97, 0.985, 1.0])
            path = np.minimum(1 / np.maximum(z, 0.045), 14); hz = 1 - np.exp(-(path - 1) * air); al = sstep(-0.17, 0.32, mu); warm = np.exp(-((mu + 0.02) / 0.085) ** 2) * 0.55
            hue = np.array([0.105, 0.205, 0.395]) * (1 - warm)[:, None] + (np.array([0.105, 0.205, 0.395]) * (1 - red) + np.array([0.24, 0.155, 0.12]) * red) * warm[:, None]; f = f * (1 - 0.80 * hz)[:, None] + (hz * al * (0.62 + 0.76 * expo))[:, None] * hue; f += (al * 0.0035)[:, None] * np.array([0.5, 0.8, 1.4])
            dark = 1 - sstep(-0.10, 0.06, mu); f += c * dark[:, None] * np.array([0.0075, 0.0100, 0.0175]) * (1 - 0.6 * k)[:, None] + (dark * k * kl * 0.0022)[:, None] * np.array([0.75, 0.95, 1.5])   # (the night side: a little light from the Ring)
            if back > 0.3: e = np.exp(-(1 - d[i]) / 0.007) * clamp((side[i] + 0.35) / 1.35) ** 2 * back; f += e[:, None] * (np.array([0.16, 0.25, 0.44]) * 0.8 + np.array([0.30, 0.13, 0.05]) * 0.35) * 0.75     # (Corvane behind it: the air alight all along its edge)
            o[i] = f
        rl, ra, front = ring_light(x, y, vw, L, 1 / (R * ss)); ra = ra * (front & ins); o = o * (1 - ra)[..., None] + rl * ring_glow * (front & ins)[..., None]
        hal = np.where(ins, 0, np.exp(-np.minimum((d - 1) / 0.0062, 50)) * (0.36 + 0.30 * back) + np.exp(-np.minimum((d - 1) / 0.022, 50)) * 0.050) * clamp((side + 0.30 * back) / (1 + 0.30 * back)) ** (1.2 + 0.4 * back); _, ro, fr = ring_light(x, y, vw, L, 1 / (R * ss)); hal *= 1 - ro * fr
        o += hal[..., None] * np.array([0.30, 0.51, 0.90]); O[J] = np.concatenate([o, np.maximum(A, clamp(hal * 1.25))[..., None]], -1)
    O = np.maximum(shrink(O, ss), 0); a = clamp(O[..., 3])
    if lights:
        x, y, f, b, w = towns(G_, vw, R); P = np.stack([x / R, y / R, f], -1); i, j = (clamp((v + N / 2) * ss, 0, S - 1).astype(int) for v in (x, y)); k = clamp(-(P @ L) * 9 + 0.15) * (1 - 0.8 * cl[j, i]) * sstep(0.02, 0.30, f)
        _, ra, fr = ring_light(x / R, y / R, vw, L, 1 / R); k = k * (1 - ra * fr); t = splat(N, x + N / 2, y + N / 2, (b * k)[:, None] * (np.array([1.0, 0.50, 0.17]) * (1 - w)[:, None] + np.array([1.0, 0.78, 0.50]) * w[:, None]))
        t = t + 0.05 * nd.gaussian_filter(t, (3.0, 3.0, 0)); m = t.max(-1, keepdims=True); O[..., :3] += lights * t * (1 - np.exp(-1.5 * m)) / np.maximum(m, 1e-4)
    out = clamp(premul_to_straight(O[..., :3], a)) ** (1 / 2.2)
    if lights: out = clamp(out + np.random.default_rng(7).normal(0, 0.8 / 255, (N, N, 1)))            # (a little grain in the dark: without it the still water breaks into squares when the picture is packed)
    return np.concatenate([out, a[..., None]], -1), (N / 2, N / 2)

def ring_picture(R, L, vw, glow=0.40, ss=3, pale=(1.0, 1.0, 1.0)):
    """The whole Ring round a planet R px in radius, to lie behind it (planet_picture has the part in front in it). Its ringlets are in the color; the
    alpha is solid under the bands and falls off softly, in 16 steps, toward the edges and the gaps: a ringlet in it would weigh much and show its steps."""
    L = norm(L); W, H = int(R * 2.06) * 2, int(R * 0.86) * 2; O = np.zeros((H * ss, W * ss, 4), np.float32)
    for j in range(0, H * ss, 96):
        y, x = np.mgrid[j:min(H * ss, j + 96), 0:W * ss].astype(np.float64); l, a, _ = ring_light(((x + 0.5) / ss - W / 2) / R, ((y + 0.5) / ss - H / 2) / R, vw, L, 1 / (R * ss)); O[j:j + 96] = np.concatenate([l * glow * np.array(pale), a[..., None]], -1)
    O = np.maximum(shrink(O, ss), 0); cover = clamp(O[..., 3]); seen = (O[..., :3] + (1 - cover)[..., None] * SKY ** 2.2) ** (1 / 2.2)     # (how it looks before the sky, mixed in light as the part before the planet is)
    a = np.maximum(clamp(nd.gaussian_filter(cover, 0.010 * R) * 2.6), seen.max(-1) * 1.02); a = np.ceil(clamp(a) * 16 - 0.05) / 16 * (cover > 0.004)
    y, x = np.mgrid[0:H, 0:W]; k = np.hypot(x + 0.5 - W / 2, y + 0.5 - H / 2) > 0.96 * R; a = a * k     # (nothing where the planet will hide it)
    return np.concatenate([clamp(premul_to_straight(seen - (1 - a[..., None]) * SKY, a)) * (a > 0)[..., None], a[..., None]], -1), (W / 2, H / 2)     # (what the page must lay over the sky in screen color to get there)

# ----------------------------------------------------------------------------------------------------------- Argos
def moon_map(W=1024, seed=7717):
    H = W // 2
    jj, ii = np.mgrid[0:H, 0:W].astype(np.float64)
    lat = (0.5 - (jj + 0.5) / H) * math.pi; lo = (ii + 0.5) / W * 2 * math.pi
    X = np.cos(lat) * np.sin(lo); Y = np.sin(lat); Z = np.cos(lat) * np.cos(lo)
    rng = np.random.default_rng(seed)
    def pt(u, la): return np.array([math.cos(la) * math.sin(u * 2 * math.pi), math.sin(la), math.cos(la) * math.cos(u * 2 * math.pi)])
    n1 = noise2(H, W, 96, seed + 2, 5); n2 = noise2(H, W, 6, seed + 3, 2); wob = 0.26 * (noise2(H, W, 140, seed + 1, 4) - 0.5)
    m = np.zeros((H, W))
    for u, la, r in [[0.08, 0.38, 0.4], [0.94, 0.14, 0.34], [0.03, -0.2, 0.28], [0.88, -0.38, 0.22], [0.16, 0.02, 0.18], [0.52, 0.24, 0.24], [0.62, -0.34, 0.16]]:
        p = pt(u, la); dd = np.arccos(clamp(X * p[0] + Y * p[1] + Z * p[2], -1, 1))
        m = np.maximum(m, clamp((r + wob - dd) / 0.09))
    a = (0.8 + 0.24 * (n1 - 0.5) + 0.08 * (n2 - 0.5)) * (1 - m) + (0.4 + 0.12 * (n1 - 0.5) + 0.03 * (n2 - 0.5)) * m
    h = 0.003 * (n2 - 0.5) * (1 - 0.7 * m)
    for k in range(420):
        p = pt(rng.random(), math.asin(rng.random() * 2 - 1)); r = 0.01 + 0.16 * rng.random() ** 4
        young = rng.random() < 0.12; dep = 0.6 + 0.4 * rng.random(); rayph = rng.random() * 100
        cr = math.cos(min(math.pi, r * (4.6 if young else 1.6)))
        dot = X * p[0] + Y * p[1] + Z * p[2]; sel = dot >= cr
        if not sel.any(): continue
        q = np.arccos(clamp(dot[sel], -1, 1)) / r; fill = 1 - 0.6 * m[sel]
        hh = np.where(q < 1, -r * 0.14 * dep * fill * (1 - q * q), 0) + r * 0.045 * fill * np.exp(-(((q - 1) / 0.16) ** 2))
        aa = np.where(q < 0.85, -0.025, 0.04 * np.exp(-(((q - 1) / 0.14) ** 2))) * fill
        if young:
            e1 = np.array([p[2], 0, -p[0]]); e1 /= (np.linalg.norm(e1) or 1); e2 = np.cross(p, e1)
            ang = np.arctan2(X[sel] * e2[0] + Y[sel] * e2[1] + Z[sel] * e2[2], X[sel] * e1[0] + Y[sel] * e1[1] + Z[sel] * e1[2])
            ray = np.maximum(0, np.sin(ang * 5 + rayph) * np.sin(ang * 9 + rayph * 2)) ** 3
            aa = aa + 0.16 * np.exp(-(((q - 1) / 0.25) ** 2)) + np.where(q < 1, 0.06, 0) + np.where(q > 1, 0.13 * ray * np.maximum(0, 1 - (q - 1) / 1.8), 0)
        h[sel] += hh; a[sel] += aa
    a = clamp(a, 0.2, 1.15)
    du = 2 * math.pi / W; dv = math.pi / H; clat = np.maximum(0.15, np.cos(lat))
    gu = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * du * clat)
    gv = (np.vstack([h[:1], h[:-1]]) - np.vstack([h[1:], h[-1:]])) / (2 * dv)
    return a, m, gu, gv

def moon_layer(R, L, turn=0.0, tilt=-0.32, ss=3, planetshine=1.0):
    L = norm(L)
    A, M, GU, GV = MOON
    n = int(2 * R + 4) // 2 * 2; N = n * ss
    ys, xs = np.mgrid[0:N, 0:N].astype(np.float64)
    x = ((xs + 0.5) / ss - n / 2) / R; y = ((ys + 0.5) / ss - n / 2) / R
    rr = x * x + y * y; inside = rr < 1; z = np.sqrt(np.maximum(0, 1 - rr))
    c, s = math.cos(tilt), math.sin(tilt)
    lx = x * c + y * s; ly = -x * s + y * c
    lat = np.arcsin(clamp(-ly, -1, 1)); lo = np.arctan2(lx, z)
    u = lo / (2 * math.pi) + turn; v = 0.5 - lat / math.pi
    a = sample(A, u, v); m = sample(M, u, v); su = sample(GU, u, v) * 1.7; sv = sample(GV, u, v) * 1.7
    sl = np.sin(lat)
    E = np.stack([np.cos(lo), np.zeros_like(lo), -np.sin(lo)], -1)
    No = np.stack([-sl * np.sin(lo), -np.cos(lat), -sl * np.cos(lo)], -1)
    def rot(V): return np.stack([V[..., 0] * c - V[..., 1] * s, V[..., 0] * s + V[..., 1] * c, V[..., 2]], -1)
    E = rot(E); No = rot(No)
    N0 = np.stack([x, y, z], -1)
    Nn = N0 - su[..., None] * E - sv[..., None] * No; Nn /= np.linalg.norm(Nn, axis=-1, keepdims=True)
    mu0 = Nn @ L; g0 = N0 @ L
    mu = np.maximum(0.08, z)
    lit = np.where(mu0 > 0, ((1.3 * mu0) / (mu0 + mu)) * 0.68 + mu0 * 0.36, 0) * clamp(mu0 / 0.03)
    l2 = math.hypot(L[0], L[1]) or 1
    side = (x * L[0] + y * L[1]) / l2 / np.maximum(0.2, np.sqrt(rr))
    rim = (1 - z) ** 4 * clamp(side) * clamp(g0 * 4 + 0.4) * 0.9
    shine = 0.06 * clamp(-g0 * 3 + 0.25) * planetshine
    cr = a * (1 - m * 0.03); cg = a * (1 - m * 0.06); cb = a * (1 - m * 0.1)
    rgb = np.stack([cr * (lit * 1.01 + shine * 1.2) + rim, cg * (lit * 0.97 + shine * 0.62) + rim * 0.95, cb * (lit * 0.925 + shine * 0.5) + rim * 0.89], -1)
    al = inside.astype(np.float64)
    rgb = down(rgb * al[..., None], ss); al = down(al, ss); rgb = clamp(premul_to_straight(rgb, al))
    rgb = clamp(rgb ** 1.08 * 0.60 * np.array([0.97, 0.985, 1.03]))   # (far off, and behind the play: grey, well under the decks)
    return np.concatenate([rgb, al[..., None]], -1)

# ----------------------------------------------------------------------------------------------------------- the sky
def sky_layer(W, H, band_angle, band_off, warm_at, seed=31):
    """The deep sky, dark and quiet: nearly one colour, a blue-black; the galaxy's band as folded cloud with lanes of dust before it;
    the Ring's own far rubble strewn across it, thick in drifts; a grain of faint stars. warm_at: where a little of Corvane's light hangs."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); u = xx / W; v = yy / H
    ca, sa = math.cos(band_angle), math.sin(band_angle)
    al = ((xx - W / 2) * ca + (yy - H / 2) * sa) / H; di = (-(xx - W / 2) * sa + (yy - H / 2) * ca) / H - band_off
    p = np.stack([al, di, np.full_like(al, seed * 0.37)], -1)
    w1 = np.stack([fbm3(p, 1.7, 4, seed + 40 + k) for k in range(2)] + [np.full_like(al, 0.5)], -1) - 0.5
    q = p * np.array([1, 1.7, 1]) + 0.55 * w1
    big = fbm3(q, 2.4, 7, seed + 1, 0.55); fold = fbm3(q + 0.12 * w1, 5.5, 6, seed + 2, 0.58)
    dd = di + 0.16 * w1[..., 0]
    band = np.exp(-(dd / 0.30) ** 2) * (0.55 + 0.45 * np.cos(al * 1.3))
    cloud = band * (0.22 + 1.5 * sstep(0.36, 0.74, big) * (0.45 + 0.9 * fold))
    lane = sstep(0.50, 0.62, fbm3(q * np.array([0.8, 2.0, 1]), 4.2, 6, seed + 3, 0.56)) * np.exp(-(dd / 0.17) ** 2)
    veil = sstep(0.45, 0.75, fbm3(p + 0.6 * w1, 1.5, 6, seed + 4, 0.55))
    sky = np.array([0.020, 0.028, 0.052]) * (1.12 - 0.42 * v - 0.12 * u)[..., None] + np.array([0.026, 0.032, 0.052]) * veil[..., None] * 0.8
    sky = sky + (cloud * (1 - 0.72 * lane))[..., None] * np.array([0.066, 0.068, 0.090])
    hint = np.exp(-(((u - 0.26) * W / H) ** 2 + (v - 0.34) ** 2) / 0.30) * sstep(0.40, 0.72, fbm3(p + 0.5 * w1, 2.2, 5, seed + 7))
    sky = sky + hint[..., None] * np.array([0.022, 0.015, 0.034])          # (a hint of violet, no more)
    hot = np.exp(-(((u - warm_at[0]) * W / H) ** 2 + (v - warm_at[1]) ** 2) / 0.22) * (0.5 + 0.8 * big)
    sky = sky + hot[..., None] * np.array([0.040, 0.026, 0.018])
    rng = np.random.default_rng(seed + 5)
    # the Ring's far rubble: dust in drifts, and countless small stones in it, a dark side and a dim lit side each, always a little soft
    drift = np.exp(-((v - 0.62 + 0.42 * (u - 0.5) + 0.10 * w1[..., 1]) / 0.15) ** 2) * sstep(0.34, 0.66, fbm3(p + 0.3 * w1, 3.1, 6, seed + 11, 0.58))
    sky = sky + drift[..., None] * np.array([0.044, 0.043, 0.047])
    stones = np.zeros((H, W, 2), np.float32); N = 5200
    sx, sy = rng.random(N) * W, rng.random(N) * H; keep = rng.random(N) < 0.05 + 1.0 * drift[sy.astype(int), sx.astype(int)]
    for X, Y, t, r1, r2, r3 in zip(sx[keep], sy[keep], rng.random(N)[keep], rng.random(N)[keep], rng.random(N)[keep], rng.random(N)[keep]):
        r = 0.9 + 6.5 * t ** 9 + 1.6 * t ** 2; m = int(r + 3); X, Y = int(X), int(Y)
        if X < m or Y < m or X >= W - m or Y >= H - m: continue
        gy, gx = np.mgrid[-m:m + 1, -m:m + 1].astype(np.float32); th = r1 * 6.28; ex = 0.55 + 0.4 * r2
        a_, b_ = gx * math.cos(th) + gy * math.sin(th), (-gx * math.sin(th) + gy * math.cos(th)) / ex
        an = np.arctan2(b_, a_); rad = r * (1 + 0.16 * np.sin(3 * an + r3 * 6) + 0.10 * np.sin(5 * an + r1 * 9))
        body = clamp(rad - np.hypot(a_, b_) + 0.5); lit = clamp(0.42 - (gx + gy) / (2.0 * r))
        S_ = stones[Y - m:Y + m + 1, X - m:X + m + 1]; S_[..., 0] = np.maximum(S_[..., 0], body); S_[..., 1] = np.where(body > 0.4, lit * (0.45 + 0.55 * r2), S_[..., 1])
    stones = nd.gaussian_filter(stones, (0.7, 0.7, 0))
    sky = sky * (1 - 0.65 * stones[..., :1]) + stones[..., 1:] * stones[..., :1] * np.array([0.235, 0.228, 0.228])
    # the stars too far to tell apart: a faint grain, thicker in the band, thinner behind the dust
    N = int(W * H / 190); sx = rng.random(N) * W; sy = rng.random(N) * H; k = rng.random(N) < 0.25 + 0.75 * (band * (1 - lane))[sy.astype(int), sx.astype(int)]
    sx, sy = sx[k], sy[k]; stars = np.zeros((H, W), np.float32); np.add.at(stars, (sy.astype(int), sx.astype(int)), rng.random(len(sx)) ** 5 * 0.55 + 0.02)
    sky = sky + (nd.gaussian_filter(stars, 0.6) * 1.9 * (1 - 0.8 * drift) * (1 - stones[..., 0]))[..., None] * np.array([0.88, 0.93, 1.0])
    return clamp(sky + (rng.random((H, W, 1)) - 0.5) * 0.006)

# -------------------------------------------------------------------------------------------------------- Corvane
def corvane_layer(n=384):
    """Corvane as an eye or a lens sees it: a small white disc too bright to look at, its light spilling round it, warm only at the
    rim, and two crossed threads of glare so faint they are felt more than seen."""
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    x = (xx + 0.5 - n / 2) / (n / 2); y = (yy + 0.5 - n / 2) / (n / 2)
    r = np.sqrt(x * x + y * y) + 1e-6; th = np.arctan2(y, x)
    core = 1 - sstep(0.020, 0.034, r)
    bloom = np.exp(-(r / 0.055) ** 1.3) * 0.85 + np.exp(-r / 0.10) * 0.24 + np.exp(-r / 0.30) * 0.085
    rays = sum(a * (0.5 + 0.5 * np.cos(th * k + ph)) ** 6 for k, ph, a in [(5, 0.4, 0.5), (9, 1.9, 0.3), (14, 4.2, 0.25)]) * np.exp(-r / 0.13) * 0.16
    thr = sum(np.exp(-(np.abs(np.sin(th - a)) * r / 0.0045) ** 2) for a in (0.62, 0.62 + math.pi / 2)) * np.exp(-r / 0.16) * 0.22
    hue = np.stack([np.ones_like(r), 0.62 + 0.38 * np.exp(-r / 0.15), 0.32 + 0.68 * np.exp(-r / 0.10)], -1)
    I = clamp(core[..., None] + (bloom + rays + thr)[..., None] * hue) * clamp((1 - r) / 0.25)[..., None]
    # additive: the picture is drawn with 'lighter', so its colour is the light and its alpha only the coverage
    return np.concatenate([premul_to_straight(I, np.max(I, -1)), np.max(I, -1, keepdims=True)], -1)

# ------------------------------------------------------------------------------------------------------- drifting rocks
def rocks_layer(cell=80, count=6, turns=12):
    """Rocks a good way off: `count` of them, a row each, turned by 30 degrees a cell with the light staying where it is (js/ring.js
    fades one turn into the next). The near ones' own recipe (renderer/terrain/space_rock.py), darker and a step out of focus."""
    sys.path.insert(0, os.path.join(ROOT, 'renderer', 'terrain'))
    import space_rock as sr; hf = sr.hf
    out = np.zeros((cell * count, cell * turns, 4), np.float32); n = cell * 2; rng = np.random.default_rng(19)
    for k in range(count):
        H, C, A, _ = sr.rock(n, 210 + 17 * k, 'plain'); fx, fy = 0.92, 0.92 * (0.58 + 0.42 * rng.random()); sh = 0.25 * (rng.random() - 0.5)
        M = np.linalg.inv(np.array([[fy, sh], [0, fx]])); of = np.array([n / 2, n / 2]) - M @ np.array([n / 2, n / 2])
        sq = lambda v, cv=0.0: nd.affine_transform(v, M, of, order=1, cval=cv)
        H, A = sq(H), sq(A); C = np.dstack([sq(C[..., m], 0.3) for m in range(3)])
        for t in range(turns):
            ro = lambda v, cv=0.0: nd.rotate(v, -360 / turns * t, reshape=False, order=1, cval=cv)
            h, a = ro(H), ro(A); c = np.dstack([ro(C[..., m], 0.3) for m in range(3)])
            p = hf.lit(h, c, reach=n * 0.3, wrap=False, sheen=0.0, amb=0.22, shade=sr.SOFT) * 0.62
            p = nd.gaussian_filter(np.dstack([p * a[..., None], a]), (1.1, 1.1, 0)); p = down(p, 2)
            out[k * cell:(k + 1) * cell, t * cell:(t + 1) * cell] = np.concatenate([clamp(premul_to_straight(p[..., :3], p[..., 3])), p[..., 3:]], -1)
    return out

# -------------------------------------------------------------------------------------------------------- the looks
MOON = moon_map(1024) if not ONLY or any(n.startswith('argos') for n in ONLY) else None
art = {'look': LOOK}

def put(name, make, q=86, aq=90, **meta):
    """Paint and save picture `name` (make: what paints it), unless only others were asked for."""
    if ONLY and name not in ONLY: return
    got = make()
    if isinstance(got, tuple): got, (meta['cx'], meta['cy']) = got
    w, h = save(name, got, q, aq)
    art[name] = dict(w=w, h=h, **meta)

RP = int(os.environ.get('RP', 648))   # the planet's radius in its pictures (px): RP=300 before it paints small ones, to try things
G_ = V.Ground(os.environ.get('GROUND')) if not ONLY or any(n.startswith('planet') for n in ONLY) else None
if G_ and G_.layers: snows(G_)
elif G_: print('No GROUND given (the folder tools/atlas/finer.py wrote): the planet is painted from the globe\'s own picture, softer than it should be.')
def planet(view, how):
    """The planet's picture and the Ring's for each time of day in how: its light, and what planet_picture is to be told."""
    art['view'] = {**view, 'light': {t: list(h['light']) for t, h in how.items()}}
    for t, h in how.items():
        h = dict(h); L = h.pop('light'); rk = h.pop('ring', 0.42)
        put('planet-' + t, lambda: planet_picture(RP, L, view, ring_glow=rk, **h), q=90, aq=80, r=RP)
        put('ring-' + t, lambda: ring_picture(RR, L, view, rk), q=82, aq=100, r=RR)
RR = min(RP, 600)                     # (the Ring's own picture is softer ground: a little smaller will do)
def sky(*a): return lambda: np.concatenate([sky_layer(2048, 1280, *a), np.ones((1280, 2048, 1))], -1)
if LOOK == 'shadow':
    # Shadow pass: the Ring's rocks go round through Ithaca I's shadow once a day. By day Corvane stands clear and the
    # planet is lit gibbous; at dusk the star sinks to its limb and the planet thins to a crescent; at night Corvane is
    # behind it: a dark disc with a thin edge of lit air, the colonies' lights on its face, the Ring glowing with the light it
    # lets through; at dawn the star comes out on the other limb.
    put('sky', sky(-0.52, -0.10, (0.12, 0.12)), q=93)
    planet({'lon': -90, 'lat': 26, 'roll': 7.9, 'tilt': -0.32, 'open': 0.22}, {
        'day': dict(light=(-0.60, -0.44, 0.70), expo=0.42, low=False, ring=0.34, gold=1.0),
        'evening': dict(light=(-0.88, -0.40, -0.12), expo=0.29, lights=0.30, ring=0.068, ice=0.38),
        'night': dict(light=(-0.30, -0.22, -0.93), expo=0.24, lights=0.24, ring=0.14),
        'morning': dict(light=(0.90, 0.28, -0.15), expo=0.31, lights=0.28, ring=0.076, glint=0.10, red=0.5)})
    for tod, L, ps in [('day', (-0.66, -0.46, 0.50), 0.3), ('night', (0.3, 0.2, -0.93), 1.0), ('morning', (0.76, 0.26, 0.42), 0.3)]:
        put('argos-' + tod, lambda: moon_layer(110, L, ps and 0.12, planetshine=ps), cx=112, cy=112, r=110)
    put('corvane', lambda: corvane_layer(384))
    put('rocks', rocks_layer, q=80, cell=80, n=6, turns=12)
    art['layout'] = {
        # where the planet sits and how big (its radius as a share of the view's shorter side), wide and upright
        'wide': {'planet': [0.79, 0.62, 0.36], 'argos': [0.2, 0.3, 0.075]},
        'tall': {'planet': [0.66, 0.74, 0.5], 'argos': [0.22, 0.22, 0.09]},
        # Corvane per time of day, in the planet's radii from its middle (night: behind it)
        'sun': {'day': [-2.9, -1.55], 'evening': [-1.02, -0.38], 'night': [0.0, 0.0], 'morning': [1.0, 0.36]},
        'sunSize': 1.1, 'band': True,
    }
elif LOOK == 'lore':
    # The same planet from the same side in full daylight, for the Lore guide's picture and the campaign button's (tools/atlas/make.py orbit).
    put('sky', sky(-0.52, -0.10, (0.12, 0.12)), q=93)
    planet({'lon': -90, 'lat': 26, 'roll': 7.9, 'tilt': -0.32, 'open': 0.22}, {'day': dict(light=(-0.60, -0.44, 0.70), expo=1.0, low=False, ring=0.80, gold=0.5)})
    put('argos-day', lambda: moon_layer(110, (-0.66, -0.46, 0.50), 0.12, planetshine=0.3), cx=112, cy=112, r=110)
    put('corvane', lambda: corvane_layer(384))
elif LOOK == 'crescent':
    # Crescent: one still view. Ithaca I low in the corner as a fat crescent with Corvane just off its limb, the Ring
    # thrown wide across the sky; no change through the day.
    put('sky', sky(0.42, -0.08, (0.62, 0.5)), q=84)
    L = (-0.8, -0.5, -0.15)
    planet({'lon': -108, 'lat': 0, 'roll': 18.3, 'tilt': -0.42, 'open': 0.3}, {'day': dict(light=L, expo=0.29, lights=0.28)})
    put('argos-day', lambda: moon_layer(110, L, 0.1, planetshine=0.6), cx=112, cy=112, r=110)
    put('corvane', lambda: corvane_layer(384))
    put('rocks', rocks_layer, q=80, cell=80, n=6, turns=12)
    art['layout'] = {
        'wide': {'planet': [0.86, 0.9, 0.52], 'argos': [0.58, 0.2, 0.06]},
        'tall': {'planet': [0.8, 0.88, 0.62], 'argos': [0.25, 0.2, 0.08]},
        'sun': {'day': [-1.18, -0.62], 'evening': [-1.18, -0.62], 'night': [-1.18, -0.62], 'morning': [-1.18, -0.62]},
        'sunSize': 1.4, 'band': True,
    }
elif LOOK == 'ringplane':
    # Ringplane: the view from inside the Ring. Its plane nearly edge-on, a long bright blade of dust across the whole
    # sky in front of a half-lit Ithaca I, and the near rocks drifting by in layers.
    put('sky', sky(0.95, 0.0, (0.85, 0.75)), q=84)
    L = (0.9, -0.3, 0.3)
    planet({'lon': 162, 'lat': 0, 'roll': 18.3, 'tilt': 0.18, 'open': 0.045}, {'day': dict(light=L, expo=0.4, lights=0.2)})
    put('argos-day', lambda: moon_layer(110, L, 0.3, planetshine=0.4), cx=112, cy=112, r=110)
    put('corvane', lambda: corvane_layer(384))
    put('rocks', rocks_layer, q=80, cell=80, n=6, turns=12)
    art['layout'] = {
        'wide': {'planet': [0.27, 0.36, 0.3], 'argos': [0.84, 0.74, 0.06]},
        'tall': {'planet': [0.4, 0.3, 0.36], 'argos': [0.8, 0.8, 0.08]},
        'sun': {'day': [4.6, 1.7], 'evening': [4.6, 1.7], 'night': [4.6, 1.7], 'morning': [4.6, 1.7]},
        'sunSize': 0.8, 'band': True, 'rocks': 16,
    }

f = os.path.join(OUT, 'ring-art.js')
if ONLY and os.path.exists(f):  # (only some of them: the rest of the list stays as it is)
    old = json.loads(open(f).read().split('window.RING_ART = ', 1)[1].rstrip().rstrip(';'))
    lay = art.get('layout'); art = {**old, **{k: v for k, v in art.items() if k not in ('look', 'layout')}, 'layout': lay}
with open(f, 'w') as fh:
    fh.write('// The Ring\'s backdrop pictures (tools/ringsky/ringsky.py writes this file; ART_GUIDE.md: Batch 40): sizes and layout.\n')
    fh.write('window.RING_ART = ' + json.dumps(art, separators=(',', ':')) + ';\n')
print('wrote', os.path.relpath(f, ROOT))
