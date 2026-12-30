"""Put the arches mouth.py made into the game: python3 mouth_install.py <dir of its pictures> ../../art/caves   (look A: a tall arch)"""
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1:3]
NAMES = {'open': 'mouth', 'shut': 'mouth-shut', 'foot': 'mouth-in', 'footshut': 'mouth-in-shut', 'mask': 'mouth-rock'}
LIGHT = {'sandstone': (255, 176, 104), 'limestone': (190, 214, 205), 'geode': (70, 214, 226)}
for look in LIGHT:
    for k, name in NAMES.items():
        im = Image.open(f'{src}/{look}-A-{k}.png').convert('RGBA')
        im.save(f'{out}/{look}-{name}.webp', quality=88, alpha_quality=90, method=6)
    # its light in the dark: a faint one in the mouth, and the crystals
    a = np.asarray(Image.open(f'{src}/{look}-A-open.png').convert('RGBA')).astype(float)
    n = a.shape[0]
    y, x = np.mgrid[0:n, 0:n] / n
    d = np.hypot((x - 0.5) / 0.15, (y - 0.555) / 0.13)
    dim = 1 - np.clip((a[..., :3].max(-1) - 40) / 110, 0, 0.75) # (the dark of the mouth takes most of it, the rock round it a little)
    g = np.exp(-(d ** 2) * 1.1)[..., None] * dim[..., None] * np.array(LIGHT[look]) * 0.42
    if look == 'geode':
        c = np.clip((np.minimum(a[..., 1], a[..., 2]) - a[..., 0] - 45) / 60, 0, 1) * a[..., 3] / 255
        halo = np.asarray(Image.fromarray((c * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))) / 255.0
        g = g + (c * 0.75 + halo * 0.7)[..., None] * np.array(LIGHT[look])
    Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).save(f'{out}/{look}-mouth-glow.webp', quality=82, method=6)
