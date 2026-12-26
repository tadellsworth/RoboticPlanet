# The Ring's space backdrop (js/ring.js): the deep sky, Ithaca I with its Ring, Argos, Corvane's glare and a few drifting
# rocks, painted once as image layers. Reproducible: fixed seeds, no randomness outside them.
# Usage: python3 tools/ringsky/ringsky.py [look] [outDir] [name ...]
#   look    'shadow' (the installed one: Shadow pass, the planet's light following the day), or the two other concepts
#           from the design canvas, 'crescent' and 'ringplane'
#   outDir  art/ring by default: writes the pictures (.webp) and ring-art.js (the list, sizes and where each goes)
#   name    only these pictures (sky, planet-day, argos-day, rocks ...); the rest of ring-art.js then stays as it is
# Everything here stands behind the play: dark, soft and grey (ART_GUIDE.md, "Space: the shared look").
# Paint all four planets after a change to the ground or the clouds: the game fades one into the next.
# Needs numpy, scipy and Pillow. One to three minutes a planet; DRAFT=1 before it paints them at half size. ART_GUIDE.md: Batch 40, The Ring's backdrop.
import sys, os, json, math, numpy as np
from scipy import ndimage as nd
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'renderer', 'post'))
from orbital_sky import fbm3, hash3, heaps, atlas_lights  # the same planet, seen from closer there: its clouds and its towns are made alike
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

def save(name, rgba, q=86):
    a = np.clip(rgba * 255 + 0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a, 'RGBA' if a.shape[2] == 4 else 'RGB')
    p = os.path.join(OUT, name + '.webp')
    im.save(p, 'WEBP', quality=q, method=6, alpha_quality=90)
    print('wrote', os.path.relpath(p, ROOT), im.size, os.path.getsize(p) // 1024, 'KB')
    return im.size

def down(a, k=2):
    h, w = a.shape[0] // k * k, a.shape[1] // k * k
    a = a[:h, :w]
    return a.reshape(h // k, k, w // k, k, *a.shape[2:]).mean(axis=(1, 3))

def premul_to_straight(c, a):
    return np.where(a[..., None] > 1e-4, c / np.maximum(a[..., None], 1e-4), 0)

# ------------------------------------------------------------------------------------------------------------- textures
def tex(p, mode=None):
    im = Image.open(os.path.join(ROOT, p))
    if mode: im = im.convert(mode)
    return np.asarray(im).astype(np.float32) / 255.0

GLOBE = tex('art/globe/ithaca-4096.webp', 'RGBA')            # colour; alpha: 1 land, 0.88 sea
TOWNS = atlas_lights()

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
RING_BANDS = [  # (radius in planet radii, half-width, optical depth): the menu planet's five bands, filled out
    (1.40, 0.035, 0.18), (1.47, 0.05, 0.32), (1.56, 0.035, 0.22), (1.635, 0.05, 0.55), (1.70, 0.04, 0.42),
    (1.81, 0.035, 0.75), (1.865, 0.02, 0.5), (1.93, 0.05, 0.26), (2.02, 0.03, 0.09),
]

def ring_tau(rho, az):
    t = np.zeros_like(rho)
    for r0, w, d in RING_BANDS: t += d * np.exp(-((rho - r0) / w) ** 2)
    rng = np.random.default_rng(77)
    fine = np.zeros_like(rho)
    for k in range(14):  # ringlets
        f = 40 + rng.random() * 260; ph = rng.random() * 6.28
        fine += np.sin(rho * f + ph) * (0.5 / (1 + k * 0.4))
    t *= 1 + 0.35 * fine / 2.2
    t *= 1 + 0.08 * np.sin(az * 3 + rho * 9)  # (a faint lopsidedness: the clumps of a broken moon)
    t *= 0.7
    t *= sstep(1.33, 1.40, rho) * (1 - sstep(2.04, 2.12, rho))
    t[(rho > 1.735) & (rho < 1.765)] *= 0.12  # the gap
    return np.maximum(t, 0)

def ring_colour(rho):
    # grey regolith dust inside, the broken moon's coral-cream outside; each ringlet a slightly different shade
    k = clamp((rho - 1.35) / 0.75)[..., None]
    inner = np.array([0.60, 0.58, 0.60]); outer = np.array([0.96, 0.80, 0.66])
    rng = np.random.default_rng(78); sh = np.zeros_like(rho)
    for j in range(9): sh += np.sin(rho * (25 + rng.random() * 120) + rng.random() * 6.28) * 0.5 / (1 + j * 0.5)
    shade = (0.82 + 0.18 * np.tanh(sh))[..., None]
    return (inner * (1 - k) + outer * k) * shade

STORMS = [  # (latitude, longitude, reach, turn: how far its arms are wound up, how heavy): weather systems the map's own way round
    (-30, 6, 0.58, 1.3, 0.9), (36, 80, 0.44, -1.3, 0.7), (-52, 74, 0.40, 1.4, 0.8), (-30, 150, 0.3, 1.6, 0.9), (34, 190, 0.3, -1.6, 0.9), (-40, 250, 0.3, 1.6, 0.9), (20, 290, 0.26, -1.6, 0.9),
]

COVER = 0.572   # (higher: a clearer sky)

def weather(p):
    """How high the cloud stands over the points p of the ground (0 none, 1 the tops of the thickest banks)."""
    a = np.stack([fbm3(p, 2.1, 3, 520 + k) for k in range(3)], -1) - 0.5
    lat = np.arcsin(clamp(p[:, 1] + 0.12 * a[:, 0], -1, 1))
    belt = 0.07 * np.exp(-((lat - 0.05) / 0.13) ** 2) + 0.06 * np.exp(-((np.abs(lat) - 0.80) / 0.22) ** 2) - 0.09 * np.exp(-((np.abs(lat) - 0.40) / 0.15) ** 2)
    s = p * np.array([1.0, 1.7, 1.0]) + 0.55 * a; b = np.stack([fbm3(s, 5.5, 3, 525 + k) for k in range(3)], -1) - 0.5
    n = fbm3(s + 0.16 * b, 3.6, 5, 505, 0.55) + belt                        # (where the weather is)
    for la, lo, r, turn, w in STORMS:                                       # (arms wound round an eye)
        la, lo = math.radians(la), math.radians(lo); c = np.array([math.cos(la) * math.cos(lo), math.sin(la), math.cos(la) * math.sin(lo)])
        q = p + 0.10 * a + 0.09 * b; q = q / np.linalg.norm(q, axis=-1, keepdims=True); d = np.arccos(clamp(q @ c, -1, 1)); near = d < 2.6 * r
        if not near.any(): continue
        e1 = np.cross([0, 1.0, 0], c); e1 /= np.linalg.norm(e1); e2 = np.cross(c, e1); d = d[near]; th = np.arctan2(q[near] @ e2, q[near] @ e1)
        arm = (0.5 + 0.5 * np.cos(th + turn * 3.0 * np.log(d / r + 0.06))) ** 2.2; out = np.exp(-(d / r) ** 2)
        n[near] += w * (out * (0.36 * arm - 0.15) + 0.10 * np.exp(-(d / (0.20 * r)) ** 2) - 0.30 * np.exp(-(d / (0.035 * r)) ** 2))
    e = np.stack([fbm3(p, 15, 4, 530 + k, 0.6) for k in range(3)], -1) - 0.5
    q = p + 0.055 * e                                                       # (torn by the wind at its edges, heaped up within: heads of every size, down to a dot from here)
    torn = fbm3(q, 9, 8, 571, 0.60); head = 0.20 * heaps(q, 40, 541) + 0.35 * heaps(q, 90, 551) + 0.45 * heaps(q, 190, 561)
    drawn = fbm3((p + 0.05 * a + 0.03 * e) * np.array([1.0, 4.2, 1.0]), 6.5, 7, 575, 0.62)   # (drawn out along the wind, east and west: the high thin cloud)
    w = n + 0.62 * (torn - 0.5) + 0.34 * (drawn - 0.5) + 0.05 * (head - 0.5) - COVER; bank = 1 - np.exp(-np.maximum(w, 0) / 0.17)
    bank = bank ** 1.25 * (0.74 + 0.26 * head * sstep(0.25, 0.8, bank) + 0.34 * (torn - 0.42))
    veil = 0.26 * sstep(-0.20, 0.10, w) * sstep(0.40, 0.74, drawn)          # (thin sheets of it reach far out past every bank: the ground shows through)
    return clamp(np.maximum(bank, veil))

def cloud_light(h, x, y, z, L, R):
    """Banks of height h (an image, the planet R px across its half) in light L: [how much hides the ground, its own light and shade, its
    shadow on the ground]. The low sun picks out every head and lays the taller ones' shadows over the lower."""
    lx, ly = L[0], L[1]; ll = max(math.hypot(lx, ly), 1e-3); ux, uy = lx / ll, ly / ll; hgt = 0.020 * R
    at = lambda im, t: nd.shift(im, (-uy * t, -ux * t), order=1, mode='nearest')      # (the picture as seen t px nearer the light)
    slope = sum(w * (at(h, -t) - at(h, t)) / (2 * t) for t, w in ((0.0024 * R, 0.45), (0.007 * R, 0.55))) * -hgt   # (rising toward the light: its face is turned away from it)
    shade = np.zeros_like(h); fall = 0.62                                     # (how fast a ray comes down)
    for t in np.array([0.004, 0.008, 0.013, 0.020, 0.029]) * R: shade = np.maximum(shade, at(h, t) - h - t * fall / hgt)
    own = clamp(0.84 - 1.05 * slope, 0.42, 1.25) * (1 - 0.55 * sstep(0.0, 0.5, shade))
    cast = np.maximum(np.maximum(at(h, 0.007 * R), at(h, 0.012 * R) * 0.9), at(h, 0.018 * R) * 0.6)
    return 0.45 * sstep(0.0, 0.22, h) + 0.55 * sstep(0.12, 0.50, h), own * (0.74 + 0.30 * sstep(0.1, 0.9, h)), sstep(0.10, 0.50, cast)

def skin(p, u, v):
    """The planet's surface at points p (n x 3, on the unit sphere, its own axes), map place u, v: its colour (linear) and how much is sea."""
    wu, wv = (fbm3(p, 26, 4, 101 + 100 * k, 0.6) - 0.5 for k in range(2))   # (the map's coasts crinkled finer than its own pixels)
    g = sample(GLOBE, u + wu * 0.0022, v + wv * 0.0044)
    sea = 1 - clamp((g[..., 3] - 0.88) / 0.12)
    col = g[..., :3] ** 2.2; lum = col @ np.array([0.3, 0.55, 0.15])
    top = sstep(0.42, 0.75, lum); col = col * (1 - 0.45 * top)[:, None]      # (its white ranges a little down: the clouds are the brightest thing here)
    lum = col @ np.array([0.3, 0.55, 0.15]); col = lum[:, None] + (col - lum[:, None]) * np.where(sea > 0.5, 0.70, 0.60)[:, None]   # (seen through all its air: muted)
    grit = fbm3(p, 34, 5, 303, 0.6); fine = fbm3(p, 150, 3, 313, 0.6)
    return col * np.where(sea > 0.5, 0.50, (0.74 + 0.52 * grit) * (0.86 + 0.28 * fine))[:, None], sea

def town_lights(p, hub):
    """Towns as seen from orbit: a few uneven hearts with thin strings of small round lights running out from them."""
    def dots(fr, seed, keep):
        q = p * fr; c = np.floor(q); f = q - c; ci = c.astype(np.int64)
        r = [hash3(ci[..., 0], ci[..., 1], ci[..., 2], seed + k) for k in range(5)]
        e = sum((f[..., k] - 0.3 - 0.4 * r[k]) ** 2 for k in range(3))
        return np.exp(-e / 0.035) * (r[3] < keep) * (0.2 + 1.7 * r[4] ** 4)
    web = 1 - np.abs(2 * fbm3(p, 13, 3, 831) - 1)
    where = sstep(0.50, 0.66, fbm3(p, 5, 3, 877))                   # (whole coasts dark, others lived in)
    roads = sstep(0.93, 0.985, web) * sstep(0.02, 0.12, hub)
    dens = clamp((0.75 * sstep(0.35, 0.95, hub) + 0.5 * roads) * where, 0, 0.9)
    return dots(150, 841, dens) * 0.9 + dots(300, 851, dens * 0.9) * 0.6 + 0.022 * sstep(0.2, 1.1, hub) * sstep(0.48, 0.80, fbm3(p, 5, 3, 877))

def planet_layer(R, L, axis=0.32, turn=0.0, tilt=-0.32, open_=0.22, night_lights=1.0, halo=1.0, ring_glow=1.0, ss=2, pad=2.2, expo=1.0):
    """Ithaca I (radius R px) and its Ring, lit by unit vector L (screen x right, y down, z toward you). Returns RGBA
    (straight alpha) and the planet's middle in the image. expo: how bright it is taken (it stands behind the play)."""
    L = norm(L)
    ext_x = 2.14 * R; ext_y = max(1.3 * R, 2.14 * R * (abs(math.sin(tilt)) + open_ * abs(math.cos(tilt))) + 0.06 * R)
    W = int(2 * ext_x + 8) // 2 * 2; H = int(2 * ext_y + 8) // 2 * 2
    if pad: H = max(H, int(R * pad) // 2 * 2)
    cx, cy = W / 2, H / 2
    Ws, Hs = W * ss, H * ss
    ys, xs = np.mgrid[0:Hs, 0:Ws].astype(np.float32)
    x = ((xs + 0.5) / ss - cx) / R; y = ((ys + 0.5) / ss - cy) / R
    rr = x * x + y * y; d = np.sqrt(rr); inside = rr < 1
    z = np.sqrt(np.maximum(0, 1 - rr))
    # the ring's plane: tipped toward you by open_ (the ellipse's thinness), slanted by tilt
    e = math.asin(open_); n0 = np.array([0.0, math.cos(e), -math.sin(e)]); c, s = math.cos(tilt), math.sin(tilt)
    n = np.array([n0[0] * c - n0[1] * s, n0[0] * s + n0[1] * c, n0[2]]); ln = L @ n
    # ---- the planet, the points of its disc in a row
    P = np.stack([x[inside], y[inside], z[inside]], -1).astype(np.float64)
    ca, sa = math.cos(axis), math.sin(axis)
    M = np.array([[ca, sa, 0], [sa, -ca, 0], [0, 0, 1.0]])           # (screen to the planet's own axes: east, north, toward you)
    q = P @ M.T
    lat = np.arcsin(clamp(q[:, 1], -1, 1)); lon = np.arctan2(q[:, 0], q[:, 2])
    u = lon / (2 * math.pi) + 0.5 + turn; v = 0.5 - lat / math.pi
    lo2 = u * 2 * math.pi; own = np.stack([np.cos(lat) * np.cos(lo2), np.sin(lat), np.cos(lat) * np.sin(lo2)], -1)  # (fixed to the ground, whatever the turn)
    mu = P @ L
    col, sea = skin(own, u, v)
    H = np.zeros((Hs, Ws), np.float32); H[inside] = weather(own); H[~inside] = 0
    cl, clit, csh = (a[inside] for a in cloud_light(H, x, y, z, L, R * ss))
    # the Ring's shadow on it
    tsh = -(P @ n) / (ln if abs(ln) > 1e-6 else 1e-6); Q = P + tsh[:, None] * L; rq = np.linalg.norm(Q, axis=-1)
    rsh = np.where(tsh > 0, 1 - 0.75 * (1 - np.exp(-ring_tau(rq, np.arctan2(Q[:, 1], Q[:, 0])) * 1.4)), 1.0)
    lam = clamp((mu + 0.10) / 1.10) ** 1.15; day = sstep(-0.05, 0.2, mu)
    twi = np.exp(-((mu - 0.03) / 0.10) ** 2)[:, None]
    sunc = 1 - twi * np.array([0.0, 0.42, 0.66])                     # (red where the light comes in through the most air)
    ground = col * (lam * rsh * (1 - 0.72 * csh))[:, None] * sunc * 0.50
    hv = norm(L + np.array([0, 0, 1.0])); ground += (clamp(P @ hv) ** 42 * 0.07 * sea * day * rsh)[:, None] * sunc
    ccol = (lam ** 0.8 * rsh * clit)[:, None] * sunc * np.array([0.95, 0.98, 1.0]) * 0.80
    out = ground * (1 - 0.97 * cl)[:, None] + ccol * (0.97 * cl)[:, None]
    nz = P[:, 2]; path = np.minimum(1 / np.maximum(nz, 0.05), 9) / 9   # (how much air the eye looks through: thick at the limb)
    al = sstep(-0.16, 0.3, mu); haze = 1 - np.exp(-(path * 9 - 1) * 0.10)
    out = out * (1 - 0.8 * haze)[:, None] + (haze * al)[:, None] * (np.array([0.13, 0.24, 0.42]) * (1 - twi) + np.array([0.42, 0.20, 0.10]) * twi)
    dark = 1 - sstep(-0.12, 0.06, mu)
    out += (dark * (0.0022 + 0.007 * cl * clit) * sstep(0.0, 0.7, nz))[:, None] * np.array([0.36, 0.52, 1.0])   # (the night side: the Ring's light on the cloud, just enough to show its shape)
    hub = sample(TOWNS, u, v)
    tw = town_lights(own, hub) * (sea < 0.5) * dark * (1 - 0.75 * cl) * night_lights * sstep(0.12, 0.5, nz)
    out += tw[:, None] * np.array([1.0, 0.70, 0.36]) * 0.9
    # ---- its air against the dark: a thin blue rim, widest and brightest toward the light, gone on the far side
    back = max(0.0, -L[2]); lside = np.where(d > 1e-3, (x * L[0] + y * L[1]) / np.maximum(d, 1e-3), 0) / max(math.hypot(L[0], L[1]), 0.12)
    reach = clamp((lside + 0.25 + 1.0 * back) / (1.25 + 1.0 * back)) ** 2.2
    k = halo * (0.30 + 0.38 * back)
    hal = np.where(d >= 1, np.exp(-(d - 1) / 0.0075) * 0.8 + np.exp(-(d - 1) / 0.03) * 0.13, 0) * reach * k
    hin = (np.exp(-(1 - d[inside]) / 0.010) * reach[inside]) * back * 0.5 * halo
    hcol = np.array([0.30, 0.52, 0.92]) * (1 - 0.0) ; foot = np.array([0.95, 0.48, 0.24])
    ff = (np.exp(-np.abs(d - 1) / 0.005) * back * 0.45)[..., None]
    out += hin[:, None] * (hcol * 0.75 + foot * 0.25)
    # ---- the Ring
    tz = -(n[0] * x + n[1] * y) / n[2]
    rho = np.sqrt(rr + tz * tz); tau = ring_tau(rho, np.arctan2(y, x)); hidden = inside & (tz < 0)
    b = x * L[0] + y * L[1] + tz * L[2]; pshadow = np.where((b < 0) & (rho * rho - b * b < 1) & (rho > 1), 1.0, 0.0).astype(np.float32)
    pshadow = nd.gaussian_filter(pshadow, 2.2 * ss)
    mun = abs(n[2]); mu0 = abs(ln); slant = tau / max(mun, 0.04); alpha_r = 1 - np.exp(-slant)
    if np.sign(ln) == np.sign(n[2]): bright = (0.10 + 0.40 * mu0 ** 0.5) * alpha_r   # (its lit face toward you)
    else: bright = alpha_r * np.exp(-tau * 1.1) * (0.20 + 1.1 * back ** 3) * 0.34      # (from behind: what light comes through its thin parts)
    bright = bright * (1 - 0.94 * pshadow)
    dust = 0.72 + 0.56 * nd.zoom(noise2(Hs // 4 + 1, Ws // 4 + 1, 60, 401, 5), 4, order=1)[:Hs, :Ws]
    rc = ring_colour(rho); rc = rc.mean(-1, keepdims=True) * 0.45 + rc * 0.55
    rcol = rc * (bright * dust)[..., None] * ring_glow + np.array([0.020, 0.024, 0.036]) * alpha_r[..., None]
    ra = np.where(hidden, 0, alpha_r) * 0.92; rcol = rcol * 0.92 * np.where(hidden, 0, 1)[..., None]
    # ---- put together (premultiplied, linear light): the Ring behind, the air, the planet, the Ring in front
    front = tz > 0; O = np.where(front[..., None], 0, rcol); A = np.where(front, 0, ra)
    glow = hal[..., None] * (hcol * (1 - ff) + foot * ff); gl = np.max(glow, -1)
    O = O + glow; A = A + clamp(gl * 1.6) * (1 - A)
    O[inside] = out; A[inside] = 1
    O = O * (1 - np.where(front, ra, 0))[..., None] + np.where(front[..., None], rcol, 0); A = A * (1 - np.where(front, ra, 0)) + np.where(front, ra, 0)
    O = down(O, ss); A = clamp(down(A, ss)); rgb = premul_to_straight(O, A)
    rgb = 1 - np.exp(-np.maximum(rgb, 0) * expo); rgb = clamp(rgb) ** (1 / 2.2)
    g = (rgb @ np.array([0.3, 0.55, 0.15]))[..., None]
    rgb = clamp(clamp(g + (rgb - g) * 1.05) ** 1.12 * np.array([1.02, 1.02, 1.06]) + np.array([0.004, 0.008, 0.020]) * (1 - g))
    return np.concatenate([rgb, A[..., None]], -1), (cx, cy)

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

def put(name, make, q=86, **meta):
    """Paint and save picture `name` (make: what paints it), unless only others were asked for."""
    if ONLY and name not in ONLY: return
    got = make()
    if isinstance(got, tuple): got, (meta['cx'], meta['cy']) = got
    w, h = save(name, got, q)
    art[name] = dict(w=w, h=h, **meta)

DRAFT = 2 if os.environ.get('DRAFT') else 1   # (DRAFT=1: the planet at half size, four times as fast, to try things)
RP = 420 // DRAFT  # the planet's radius in its pictures (px)
def sky(*a): return lambda: np.concatenate([sky_layer(2048, 1280, *a), np.ones((1280, 2048, 1))], -1)
if LOOK == 'shadow':
    # Shadow pass: the Ring's rocks go round through Ithaca I's shadow once a day. By day Corvane stands clear and the
    # planet is lit gibbous; at dusk the star sinks to its limb and the planet thins to a crescent; at night Corvane is
    # behind it: a dark disc with a thin edge of lit air, the colonies' lights on its face, the Ring glowing with the light it
    # lets through; at dawn the star comes out on the other limb.
    put('sky', sky(-0.52, -0.10, (0.12, 0.12)), q=93)
    for tod, L, nl, ex in [('day', (-0.66, -0.46, 0.50), 0.0, 0.88), ('evening', (-0.86, -0.36, -0.30), 0.8, 0.55), ('night', (-0.30, -0.22, -0.93), 1.0, 0.9), ('morning', (0.84, 0.30, -0.35), 0.8, 0.5)]:
        put('planet-' + tod, lambda: planet_layer(RP, L, turn=0.62, night_lights=nl, expo=ex), q=86, r=RP)
    for tod, L, ps in [('day', (-0.66, -0.46, 0.50), 0.3), ('night', (0.3, 0.2, -0.93), 1.0)]:
        put('argos-' + tod, lambda: moon_layer(110, L, ps and 0.12, planetshine=ps), cx=112, cy=112, r=110)
    put('corvane', lambda: corvane_layer(384))
    put('rocks', rocks_layer, q=80, cell=80, n=6, turns=12)
    art['layout'] = {
        # where the planet sits and how big (its radius as a share of the view's shorter side), wide and upright
        'wide': {'planet': [0.79, 0.66, 0.36], 'argos': [0.2, 0.3, 0.075]},
        'tall': {'planet': [0.66, 0.74, 0.5], 'argos': [0.22, 0.22, 0.09]},
        # Corvane per time of day, in the planet's radii from its middle (night: behind it)
        'sun': {'day': [-2.9, -1.55], 'evening': [-1.02, -0.38], 'night': [0.0, 0.0], 'morning': [1.0, 0.36]},
        'sunSize': 1.1, 'band': True,
    }
elif LOOK == 'crescent':
    # Crescent: one still view. Ithaca I low in the corner as a fat crescent with Corvane just off its limb, the Ring
    # thrown wide across the sky; no change through the day.
    put('sky', sky(0.42, -0.08, (0.62, 0.5)), q=84)
    L = (-0.8, -0.5, -0.15)
    put('planet-day', lambda: planet_layer(RP, L, turn=0.7, night_lights=0.8, open_=0.3, tilt=-0.42), q=84, r=RP)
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
    put('planet-day', lambda: planet_layer(RP, L, turn=0.45, open_=0.045, tilt=0.18, night_lights=0.6, pad=2.3), q=84, r=RP)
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
