"""The sea floor's scattered bits (b/seabed.js, ?c=bits) finished: python3 post/ocean/seabed_bits.py <dir>
<dir>/bits.beauty.png (1024 square, the bits in its middle half) -> <dir>/bits.png, 512 x 256: 8 x 4 cells of 64 px (half a tile)."""
import sys
import numpy as np
from PIL import Image

d = sys.argv[1]
a = np.asarray(Image.open(f'{d}/bits.beauty.png').convert('RGBA')).astype(np.float32)[256:768] / 255
p = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], -1).reshape(256, 2, 512, 2, 4).mean((1, 3))
al = p[..., 3:]
Image.fromarray((np.concatenate([np.where(al > 1e-4, p[..., :3] / np.maximum(al, 1e-4), 0), al], -1).clip(0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{d}/bits.png')
print('finished bits')
