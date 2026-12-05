# The Streamliner's brake overlay (256 px, 10 world units across): its red tail lenses (b/streamliner.js part=brake,
# x -3.74, z +-1.15) with a faint glow on the ground behind, as the Freight Train's (freight_overlays.py).
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
N = 256
P = lambda v: (v / 10 + 0.5) * N
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
b = np.asarray(Image.open(f'{src}/stream-loco-brake.png').convert('RGBA')).astype(np.float32) / 255
xr = P(-3.8)
a = np.zeros((N, N), np.float32)
for z in (-1.15, 1.15):
    cy = P(z); cx = xr - 3
    d = ((xx - cx) / 12) ** 2 + ((yy - cy) / 9) ** 2
    a = np.maximum(a, 0.5 * np.exp(-d * 1.6) * (xx < xr + 5))
a *= np.clip(xx / 4, 0, 1)
ba = b[..., 3:4]; la = a[..., None]; oa = ba + la * (1 - ba)
oc = (b[..., :3] * ba + np.array((1.0, 0.16, 0.1), np.float32) * la * (1 - ba)) / np.maximum(oa, 1e-4)
Image.fromarray((np.concatenate([oc, oa], 2).clip(0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/stream-loco-brake.png')
