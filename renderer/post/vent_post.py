"""Fade a fumarole render's ground disc into whatever is round it: alpha falls off from 55% to 100% of the disc's reach
on a ragged (noisy) edge, so only the cone and a soft apron of ash stay. Then resource_post.py finishes it.
    python3 post/vent_post.py <dir> name [name ...]"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
d = sys.argv[1]
WU = float(sys.argv[sys.argv.index('--W') + 1]) if '--W' in sys.argv else 10.0
names = [a for a in sys.argv[2:] if not a.startswith('--') and not a.replace('.', '').isdigit()]
for n in names:
    p = f'{d}/{n}.beauty.png'
    im = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
    H, W = im.shape[:2]
    ys, xs = np.mgrid[0:H, 0:W].astype(float)
    cx, cy = W / 2, H / 2 + 0.205 / WU * H        # the ground's origin on screen (camera 70 deg down, aimed 0.6 up)
    rx, ry = 3.3 / WU * W, 3.3 / WU * H * np.sin(np.radians(70))
    r = np.hypot((xs - cx) / rx, (ys - cy) / ry)
    rng = np.random.default_rng(7)
    noise = ndimage.gaussian_filter(rng.normal(size=(H, W)), 14, mode='wrap'); noise /= noise.std()
    a = np.clip((1.0 - (r + 0.06 * noise)) / 0.4, 0, 1) ** 1.4
    im[..., 3] = im[..., 3] * np.where(r < 1.02, a, 0.0)   # (outside the disc: only the catcher's shadow, kept)
    im[..., 3] = np.where(r < 1.02, im[..., 3], im[..., 3])
    Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p)
    print('faded', n)
