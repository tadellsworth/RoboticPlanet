"""Water over a reef picture, at any level."""
import numpy as np
from PIL import Image
from scipy import ndimage
LOW, HIGH = .70, 1.85
W = dict(a=dict(k=(.92, .16, .11), deep=(.010, .235, .300), glow=(.02, .40, .42), exp=.70, ca=.95, gl=(1, 1, .97), sky=(.55, .80, .92)),
         b=dict(k=(.55, .22, .42), deep=(.045, .135, .120), glow=(.30, .30, .16), exp=.70, ca=.8, gl=(1, .82, .52), sky=(.95, .62, .38)),
         c=dict(k=(.85, .14, .22), deep=(.002, .100, .100), glow=(.01, .33, .26), exp=1.02, ca=.9, gl=(1, 1, .97), sky=(.55, .82, .85)))
def eye(c): c = np.clip(c, 0, None); return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def lin(c): return np.where(c <= .04045, c / 12.92, ((np.maximum(c, .04045) + .055) / 1.055) ** 2.4)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cell(X, Y, seed, warp=.35):
    """Lines of light: the seams between moving cells."""
    R = np.random.default_rng(seed); n = 64; P = R.random((n, n, 2)); wx = X + warp * np.sin(Y * 1.7 + seed) + warp * .6 * np.sin(Y * 3.9 + X * 1.1); wy = Y + warp * np.sin(X * 1.5 + 2 * seed) + warp * .6 * np.sin(X * 3.3 - Y * .9); ix, iy = np.floor(wx).astype(int), np.floor(wy).astype(int); a = np.full(X.shape, 9.); b = a.copy()
    for i in (-1, 0, 1):
        for j in (-1, 0, 1): q = P[(iy + j) % n, (ix + i) % n]; d = np.hypot(ix + i + q[..., 0] - wx, iy + j + q[..., 1] - wy); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return b - a
def soft(X, Y, f, seed):
    R = np.random.default_rng(seed); A = R.random((128, 128)); return ndimage.map_coordinates(A, [(Y * f) % 128, (X * f) % 128], order=3, mode='grid-wrap')
def world(shape, ppt, reg): h, w = shape; X, Y = np.meshgrid(np.arange(w) / ppt + reg[0], np.arange(h) / ppt + reg[1]); return X, Y
def bed(col, v): c = col * W[v]['exp']; m = c.max(-1, keepdims=True); n = .72; return c * np.where(m > n, (n + (1 - n) * (1 - np.exp(-(m - n) / (1 - n)))) / np.maximum(m, 1e-6), 1)
def under(c, z, X, Y, level, v, seed=3):
    """What lies on the floor, seen through the water; linear in and out."""
    L = W[v]; p_ = 1 / (X[0, 1] - X[0, 0]); z = ndimage.gaussian_filter(z, max(.6, .02 * p_)); d = np.maximum(level - z, 0); wet = smooth(0, .10, d)[..., None]; Yg = Y + z * .54
    ca = np.exp(-cell(X * 1.05, Yg * 1.25, seed) * 9) + .7 * np.exp(-cell(X * 1.9 + 7, Yg * 2.2, seed + 1) * 8); ca = ca * np.clip(d * 1.6, 0, 1) * np.exp(-d * .35) * L['ca']; damp = 1 - .28 * smooth(.16, .0, z - level) * (z > level)
    c = c * damp[..., None] * (1 + (ca * .95 - .16)[..., None] * wet * np.array([1., .98, .85])); t = np.exp(-d[..., None] * np.array(L['k'])); f = (1 - np.exp(-d * .62))[..., None]; g = smooth(.25, .8, soft(X, Y, .16, 9))[..., None]; w = np.array(L['deep']) * (1 - g * .5) + np.array(L['glow']) * g * .5
    return c * (1 - wet) + wet * (c * t * (1 - f * .42) + w * f * .62)
def over(c, z, X, Y, level, v, seed=3):
    """The surface itself: foam where it meets the reef, ripples, glitter."""
    L = W[v]; d = level - z; n = soft(X, Y, 2.3, 11) * .6 + soft(X, Y, 5.7, 12) * .4; lace = np.exp(-cell(X * 2.6, Y * 2.9, 21, .25) * 7); near = np.exp(-(d / .13) ** 2) * (d > -.03); p_ = 1 / (X[0, 1] - X[0, 0]); zz = ndimage.gaussian_filter(z, .30 * p_); far = smooth(-.02, .22, level - zz); d = level - ndimage.gaussian_filter(z, max(.6, .02 * p_)); up_ = smooth(.0, .10, d); near = np.exp(-((level - zz - .16) / .13) ** 2) * up_ * smooth(.02, .16, ndimage.gaussian_filter((z > level + .06).astype(float), .30 * p_)); ring = ndimage.gaussian_filter((zz > level).astype(float), .22 * p_); q_ = max(1, round(p_ / 14)); wide = ndimage.zoom(ndimage.gaussian_filter((z > level - .05).astype(float)[::q_, ::q_], .55 * p_ / q_), q_, order=1)[:z.shape[0], :z.shape[1]]; wide = np.pad(wide, ((0, z.shape[0] - wide.shape[0]), (0, z.shape[1] - wide.shape[1])), mode='edge'); core = smooth(.62, .34, wide); foam = np.clip(near * smooth(.32, .6, n + .15) * core + smooth(.05, .45, ring) * up_ * far * (.05 + .95 * lace) * smooth(.38, .66, n) * core, 0, 1) * .60
    rp = soft(X * 1. + .5 * Y, Y * 2.4, 1.5, 14) - soft(X * 1. + .5 * Y + .05, Y * 2.4 + .22, 1.5, 14); s = np.clip(rp * 1.5, 0, 1) * (d > 0) * .20; c = c * (1 - s[..., None]) + np.array(L['sky']) * s[..., None]; gl = smooth(.86, .99, soft(X, Y * 3.2, 7.5, 15)) * smooth(.55, .85, soft(X, Y, .5, 16)) * (d > 0) * .35; c = c + gl[..., None] * np.array(L['gl']); return c * (1 - foam[..., None]) + np.array([.90, .97, .97]) * L['gl'] * foam[..., None]
def out(c, path, q=88):
    e = eye(c); y = e.mean(-1, keepdims=True); e = np.clip(y + (e - y) * 1.10, 0, 1); b = ndimage.gaussian_filter(e, (1.1, 1.1, 0)); e = np.clip(e + .4 * (e - b), 0, 1); im = Image.fromarray((e * 255 + .5).astype(np.uint8)); im.save(path, quality=q, method=6) if path.endswith('webp') else im.save(path); return im
