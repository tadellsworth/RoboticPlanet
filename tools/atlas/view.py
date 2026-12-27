# How Ithaca I lies in the space maps' pictures: from a spot of a picture to a longitude and latitude, and back. Shared by what
# paints them (tools/ringsky/ringsky.py, renderer/post/orbital_sky.py) and what checks them (tools/planet-check.py), so all three
# mean the same place. Longitudes and latitudes in degrees, longitude -180 at the left edge of art/globe/ithaca-4096.webp.
#   Disc   the whole planet from far off (The Ring, The Graveyard, The Void Fleet): lon, lat is the place in the middle of the disc,
#          roll how far the north pole leans to the right. x right and y down, in the planet's radii from its middle.
#   Orbit  from close above it (Orbital platforms): the camera over lat, lon at h planet radii, heading (east of north), pitch (below
#          the horizontal), fov across. sx, sy 0..1 across and down the picture.
# The finer ground (tools/atlas/finer.py makes it, ART_GUIDE.md: "Ithaca I's finer ground") is read with Ground.
import os, json, math, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
Image.MAX_IMAGE_PIXELS = None
def vec(lon, lat):
    lo, la = np.radians(lon), np.radians(lat); return np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], -1)
def lonlat(v):
    return np.degrees(np.arctan2(v[..., 1], v[..., 0])), np.degrees(np.arcsin(np.clip(v[..., 2], -1, 1)))

class Disc:
    def __init__(s, lon, lat, roll=0.0):
        s.lon, s.lat, s.roll = lon, lat, roll
        z = vec(lon, lat); e = np.array([-math.sin(math.radians(lon)), math.cos(math.radians(lon)), 0.0]); n = np.cross(z, e)
        c, r = math.cos(math.radians(roll)), math.sin(math.radians(roll))
        s.M = np.stack([c * e + r * n, r * e - c * n, z])        # rows: the picture's right, down and toward you, in the planet's own axes
    def ground(s, x, y):
        """lon, lat and z (how squarely it faces you: 1 the middle, 0 the limb) under x, y; z is nan off the disc."""
        x, y = np.asarray(x, np.float64), np.asarray(y, np.float64); rr = x * x + y * y; z = np.sqrt(np.where(rr <= 1, 1 - rr, np.nan))
        lo, la = lonlat(np.stack([x, y, np.nan_to_num(z)], -1) @ s.M); return lo, la, z
    def place(s, lon, lat):
        """Where a place shows: x, y and z (below 0: on the far side)."""
        p = vec(np.asarray(lon, np.float64), np.asarray(lat, np.float64)) @ s.M.T; return p[..., 0], p[..., 1], p[..., 2]
    def pole(s): return s.M @ np.array([0, 0, 1.0])

class Orbit:
    def __init__(s, lon, lat, heading, h, pitch, fov, aspect=1.6):
        s.lon, s.lat, s.heading, s.h, s.pitch, s.fov, s.aspect = lon, lat, heading, h, pitch, fov, aspect
        up = vec(lon, lat); e = np.array([-math.sin(math.radians(lon)), math.cos(math.radians(lon)), 0.0]); n = np.cross(up, e); a, p = math.radians(heading), math.radians(pitch)
        s.up = up; s.ahead = math.cos(a) * n + math.sin(a) * e; s.right = np.cross(s.ahead, up); s.f = math.cos(p) * s.ahead - math.sin(p) * up; s.upc = np.cross(s.right, s.f)
        s.o = up * (1 + h); s.tx = math.tan(math.radians(fov) / 2); s.ty = s.tx / aspect
    def rays(s, sx, sy):
        x, y = (np.asarray(sx, np.float64) * 2 - 1) * s.tx, (1 - np.asarray(sy, np.float64) * 2) * s.ty
        d = s.f + x[..., None] * s.right + y[..., None] * s.upc; return d / np.linalg.norm(d, axis=-1, keepdims=True)
    def ground(s, sx, sy):
        """lon, lat and mu (how squarely the ground faces you, 1 straight down, 0 at the limb) under sx, sy; mu is nan where the ray misses."""
        d = s.rays(sx, sy); b = d @ s.o; q = b * b - (s.o @ s.o - 1); t = -b - np.sqrt(np.where((q > 0) & (b < 0), q, np.nan)); p = s.o + d * np.nan_to_num(t)[..., None]
        lo, la = lonlat(p); return lo, la, np.where(np.isnan(t), np.nan, -(p * d).sum(-1))
    def place(s, lon, lat):
        """Where a place shows: sx, sy and mu (below 0: past the limb)."""
        p = vec(np.asarray(lon, np.float64), np.asarray(lat, np.float64)); w = p - s.o; k = w @ s.f; k = np.where(k > 1e-6, k, np.nan)
        return ((w @ s.right) / k / s.tx + 1) / 2, (1 - (w @ s.upc) / k / s.ty) / 2, -(p * w).sum(-1) / np.linalg.norm(w, axis=-1)
    def perdeg(s, W, lon, lat):
        """How many of the picture's pixels (W across) a degree of ground there covers, the wider way (what the ground's map must hold)."""
        d = .05; a = s.place(lon, lat); u = [s.place(lon + d * q / math.cos(math.radians(lat)), lat + d * r) for q, r in ((1, 0), (0, 1), (.7, .7), (.7, -.7))]
        return max(math.hypot((b[0] - a[0]) * W, (b[1] - a[1]) * W / s.aspect) for b in u) / d

class Ground:
    """Ithaca I's ground in the finest layer there is at every spot: read(what, lon, lat, need). what: 'color' (0..255, 3), 'land' (0..1),
    'height' (0 the sea to about 1.5), 'night' (0..1, the towns). need: how many samples a degree you take (a picture's pixels a degree
    times its supersampling): a layer much finer than that is passed over, for it would sparkle. Beyond the layers, or with no folder of
    them (dir None), the globe's own 4096 files answer. Layers join over JOIN degrees; nothing shows there but the finer grain."""
    JOIN = 1.2
    def __init__(s, dir=None):
        art = os.path.join(ROOT, 'art', 'globe'); im = np.asarray(Image.open(os.path.join(art, 'ithaca-4096.webp')).convert('RGBA')); n = np.asarray(Image.open(os.path.join(art, 'ithaca-night.webp')).convert('L')); h = np.asarray(Image.open(os.path.join(HERE, 'data', 'height.png'))).astype(np.float32)
        s.globe = dict(color=im[..., :3], land=im[..., 3], night=n, height=np.maximum(h - 128, 0) / 127 * 1.6); s.layers = []
        if dir:
            for name, q in json.load(open(os.path.join(dir, 'ground.json'))).items(): s.layers.append((q['dl'], q, {w: np.load(os.path.join(dir, '%s-%s.npy' % (name, w)), mmap_mode='r') for w in ('color', 'land', 'height', 'night')}))
            s.layers.sort(key=lambda a: -a[0])     # (coarse to fine)
    @staticmethod
    def _at(a, x, y, wrap):
        H, W = a.shape[:2]; y = np.clip(y, 0, H - 1.001); fx = np.floor(x); j = y.astype(np.int64); u = (x - fx).astype(np.float32); v = (y - j).astype(np.float32); i = fx.astype(np.int64)
        if wrap: i0, i1 = i % W, (i + 1) % W
        else: i0 = np.clip(i, 0, W - 1); i1 = np.clip(i + 1, 0, W - 1)
        if a.ndim == 3: u, v = u[..., None], v[..., None]
        g = lambda jj, ii: np.asarray(a[jj, ii], np.float32)
        p = g(j, i0); p += (g(j, i1) - p) * u; q = g(j + 1, i0); q += (g(j + 1, i1) - q) * u; return p + (q - p) * v
    def read(s, what, lon, lat, need=1e9):
        lon = (np.asarray(lon, np.float64) + 180) % 360 - 180; lat = np.asarray(lat, np.float64); a = s.globe[what]; H, W = a.shape[:2]
        out = s._at(a, (lon + 180) / 360 * W - .5, (90 - lat) / 180 * H - .5, True); need = np.broadcast_to(np.asarray(need, np.float64), lon.shape)
        if what == 'land': out = np.clip((out - 224) / 31, 0, 1) * 255
        if what == 'height': out = out * (s._at(s.globe['land'], (lon + 180) / 360 * 4096 - .5, (90 - lat) / 180 * 2048 - .5, True) > 239)
        for dl, q, L in s.layers:
            x, y = (lon - q['lon0']) / dl, (q['lat0'] - lat) / dl; top = 1e9 if q['lat0'] > 89.9 else y * dl; e = np.minimum(np.minimum(x * dl, (q['W'] - x) * dl), np.minimum(top, (q['H'] - y) * dl)); t = np.clip(e / s.JOIN, 0, 1); t = t * t * (3 - 2 * t)
            t = t * np.clip((need * dl - .45) / .25, 0, 1)      # (taken up once a sample covers less than two of its cells)
            m = t > 0
            if not m.any(): continue
            v = s._at(L[what], x[m] - .5, y[m] - .5, False); w = t[m][:, None] if out.ndim > lon.ndim else t[m]; out[m] += (v - out[m]) * w.astype(np.float32)
        return out if what in ('color', 'height') else out / 255
def regions():
    """Which region's ground each spot is, on a 2048 x 1024 globe: indexes into the names returned (-1 the sea), and places.json."""
    t = np.asarray(Image.open(os.path.join(HERE, 'data', 'territory.png'))).astype(int); P = json.load(open(os.path.join(HERE, 'data', 'places.json'))); names = sorted({q['region'] for q in P['territories']}); of = np.full(256, -1)
    for q in P['territories']: of[q['i']] = names.index(q['region'])
    return of[t], names, P
