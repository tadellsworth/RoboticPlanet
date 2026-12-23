# Robot brake / boost overlays (256 px, same framing as each robot).
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
N = 256
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
CFG = {  # brake lens centres and dust sources (rear end of each track / rear wheel) in frame pixels
  'worker':  {'brake': [(32, 81.5), (32, 174.5)],     'dust': [(33, 62), (33, 194)]},
  'hauler':  {'brake': [(17, 92), (17, 164)],         'dust': [(27, 69), (27, 187)]},
  'agribot': {'brake': [(41, 98), (41, 158)],         'dust': [(39, 54), (39, 202)]},
  'paver':   {'brake': [(23.5, 83), (23.5, 173)],     'dust': [(44, 67), (44, 189)]},
  'warbot':  {'brake': [(12.5, 101.5), (12.5, 154.5)], 'dust': [(28, 68), (28, 188)]},
  'bulwark': {'brake': [(23, 97), (23, 158)],         'dust': [(30, 52), (30, 204)]},
  'torch':   {'brake': [(19, 105), (19, 150)],        'dust': [(24, 75), (24, 180)]},
  'skirmisher': {'brake': [(46, 103), (46, 153)],     'dust': [(52, 78), (52, 178)]},
  'arccaster':  {'brake': [(27.5, 105.5), (27.5, 150.5)], 'dust': [(42, 72), (42, 184)]},
  'railgunner': {'brake': [(12.5, 97), (12.5, 159)],  'dust': [(24, 72), (24, 184)]},
  'grader':     {'brake': [(33, 105.5), (33, 150.5)],   'dust': [(40, 64), (40, 192)]},
  'carrier':    {'brake': [(25, 95), (25, 161)],        'dust': [(43, 90), (43, 166)]},
  # the four callsigns' special units (tools/render_special.sh)
  'quartermaster': {'brake': [(51, 86.5), (51, 168.5)], 'dust': [(24, 84), (24, 171)]},
  'crucible':      {'brake': [(33.5, 89.5), (33.5, 165.5)], 'dust': [(46, 76), (46, 179)]},
  'rainmaker':     {'brake': [(19, 105.5), (19, 149.5)], 'dust': [(17, 73), (17, 183)]},
  'landbeacon':    {'brake': [(40.5, 124), (40.5, 131)], 'dust': [(55, 88), (55, 168)]},
}
if len(sys.argv) > 3: CFG = {k: v for k, v in CFG.items() if k in sys.argv[3:]}  # (only these robots)
def noise(seed, size):
    r = np.random.default_rng(seed).standard_normal((N, N)); f = np.fft.fft2(r)
    fy = np.fft.fftfreq(N)[:, None]; fx = np.fft.fftfreq(N)[None, :]
    n = np.real(np.fft.ifft2(f * np.exp(-(fx ** 2 + fy ** 2) * size ** 2 * 6))); return (n - n.mean()) / n.std()
def under(img, rgb, a):
    b = np.asarray(img).astype(np.float32) / 255 if img is not None else np.zeros((N, N, 4), np.float32)
    ba = b[..., 3:4]; la = a[..., None]
    oa = ba + la * (1 - ba); oc = (b[..., :3] * ba + np.asarray(rgb, np.float32) * la * (1 - ba)) / np.maximum(oa, 1e-4)
    return Image.fromarray((np.concatenate([oc, oa], 2).clip(0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
for r, c in CFG.items():
    # brake: the lit lenses from the render, with a faint red glow on the ground just behind each
    a = np.zeros((N, N), np.float32)
    for x, y in c['brake']:
        a = np.maximum(a, 0.5 * np.exp(-(((xx - (x - 6)) / 11) ** 2 + ((yy - y) / 9) ** 2) * 1.5) * (xx < x + 3))
    a *= np.clip((xx - 1) / 5, 0, 1)
    under(Image.open(f'{src}/{r}-brake.png'), (1.0, 0.16, 0.1), a).save(f'{out}/{r}-brake.png')
    # boost: a small puff of pale orange-brown dust behind the tracks / wheels, trailing off to the left
    D = np.zeros((N, N), np.float32); rng = np.random.default_rng(len(r))
    for x0, y0 in c['dust']:
        side = -1 if y0 < 128 else 1
        for i in range(14):
            t = i / 13
            cx = x0 + 4 - t * (x0 - 2) + rng.uniform(-1.5, 1.5)
            cy = y0 + side * (t * 9 + rng.uniform(-2, 2))
            rad = 6 + 8 * t + rng.uniform(-1, 1)
            D += (0.8 - 0.5 * t) * np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (rad * rad)))
    gy, gx = np.gradient(D)
    n = noise(len(r) + 3, 4.0)
    alpha = (1 - np.exp(-D * 1.9 * (0.85 + 0.2 * n))) * 0.8
    alpha *= np.clip((xx - 1) / 8, 0, 1)
    shade = np.clip(1 + 4.0 * (-(gx + gy)), 0.82, 1.18)[..., None]
    dust = np.clip(np.array([0.84, 0.69, 0.52], np.float32) * shade, 0, 1)
    b = np.concatenate([dust, alpha[..., None]], 2)
    Image.fromarray((b.clip(0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{out}/{r}-boost.png')
print('ok')
