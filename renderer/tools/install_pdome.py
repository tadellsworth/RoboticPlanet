"""The Pressure Dome (b/pdome.js, look A "Geodesic") into the game: python3 tools/install_pdome.py <renders> <../art/sea>
Reads what tools/render_pdome.sh renders and writes, for the game to draw one over the other (js/ocean-ui.js, drawSeaFloor and
drawSeaDomes; the frames and scales go in art/sea/sea-art.js, tools/sea_list.py):
  dome-<whole|crack|flood>@<0|1>.webp   the ring and the floor inside, with the light it throws on the sea bed (under everything)
  glass-<whole|crack|worse|flood>.webp  the glass and its lattice (over everything under it)
  gate-<e|s|w|n>@<0|1>.webp, gateoff-…  the four locks, by themselves
The game's ground is seen straight down, so the pictures are stretched back up from the camera's 57 degrees: the ring is round."""
import sys, json, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'post', 'ocean'))
from sea import _noise
D, OUT = sys.argv[1], sys.argv[2]
W, H, PPU, SQ, CX, CY = 1280, 1120, 12.8, .8387, 640, .52 * 1120 # the render's frame: pixels a unit, the ground's squash, the middle of the floor
Q = 10.24 # pixels a unit in the game's files
yy, xx = np.mgrid[0:H, 0:W].astype('float32')
rad = np.sqrt(((xx - CX) / PPU) ** 2 + ((yy - CY) / (PPU * SQ)) ** 2)[..., None] # units from the middle, on the ground
def L(n, k):
    a = np.asarray(Image.open(f'{D}/{n}.{k}.png').convert('RGB')).astype('float32') / 255
    s = a.shape[1] // W; return a.reshape(H, s, W, s, 3).mean((1, 3))
def layer(n, k, w): k, w = L(n, k), L(n, w); return k, np.clip(1 - (w - k).mean(2, keepdims=True), 0, 1) # (its colour times its alpha, its alpha)
def blur(a, r):
    a = np.asarray(a, 'float32')
    for _ in range(3):
        for ax in (0, 1):
            k = max(1, int(r)); p = np.pad(a, [(k + 1, k) if i == ax else (0, 0) for i in range(3)]); c = np.cumsum(p, ax, dtype='float64'); m = a.shape[ax]
            a = ((np.take(c, range(2 * k + 1, 2 * k + 1 + m), ax) - np.take(c, range(m), ax)) / (2 * k + 1)).astype('float32')
    return a
def ell(rx, ry, c, k, dy=0): return (np.exp(-(((xx - CX) / rx) ** 2 + ((yy - CY - dy) / ry) ** 2) * 2.2)[..., None] * np.array(c, 'float32') / 255 * k).astype('float32')
def light(c, a, add): # light laid over a picture: it adds where there is something, and is a veil of its own colour where there is not
    add = np.clip(add, 0, 1); al = add.max(2, keepdims=True); return 1 - (1 - c) * (1 - add), np.clip(a + (1 - a) * al, 0, 1)
FRAMES = {}
def save(name, c, a, box, q=88): # box: units left, top, right, bottom of the middle, as the game sees them
    x0, x1 = CX + box[0] * PPU, CX + box[2] * PPU; y0, y1 = CY + box[1] * PPU * SQ, CY + box[3] * PPU * SQ
    im = np.concatenate([c, a], 2).clip(0, 1); w, h = round((box[2] - box[0]) * Q), round((box[3] - box[1]) * Q)
    ch = [Image.fromarray(im[..., i]).resize((w, h), Image.LANCZOS, box=(x0, max(0, y0), x1, min(H, y1))) for i in range(4)] if y0 >= 0 and y1 <= H else None
    assert ch, (name, y0, y1)
    im = np.stack([np.asarray(i) for i in ch], -1).clip(0, 1); a2 = im[..., 3:]; rgb = np.where(a2 > 1 / 255, im[..., :3] / np.maximum(a2, 1 / 255), 0).clip(0, 1)
    Image.fromarray((np.concatenate([rgb, a2], 2) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=92)
    FRAMES[name] = [round(v, 3) for v in box]
R = (-49, -49, 49, 49); G = (-34.5, -45, 34.5, 36.5)
HOT = {'whole': 1, 'crack': .62, 'flood': 0}
inside = np.clip((31.2 - rad) / 1.2, 0, 1)
for t in (0, 1):
    for st in ('whole', 'crack', 'flood'):
        n = f'{st}{t}'; c, a = layer(n, 'uk', 'uw'); k = HOT[st]
        if k: # warm air over the floor, and what gets out onto the sea bed round the ring
            c = c * (1 + ell(430, 360, (255, 200, 130), .30 * k)); c, a = light(c, a, ell(400, 335, (255, 170, 90), .10 * k) * inside)
            hal = np.exp(-np.clip(rad - 36.5, 0, None) / 4.6) * np.clip((rad - 30) / 6, 0, 1) * np.clip((48.5 - rad) / 7, 0, 1)
            c, a = light(c, a, hal * .34 * k * (1 - a) * np.array([1., .66, .36], 'float32'))
        else: # the same water as outside: murk, and silt hanging in it
            silt = np.clip(_noise(W, H, 150, 41) * .6 + _noise(W, H, 56, 42) * .4 - .42, 0, 1)[..., None] * inside
            c = c * (1 - .38 * inside) + inside * np.array([.006, .030, .040]) + silt * np.array([.11, .16, .15])
        g = L(n, 'ug'); c, a = light(c, a, blur(g, 3) * .55 + blur(g, 13) * .7)
        save(f'dome-{st}@{t}', c.astype('float32'), a.astype('float32'), R)
for st in ('whole', 'crack', 'worse', 'flood'):
    n = f'{st}0'; c, a = layer(n, 'ok', 'ow')
    g = L(n, 'og'); c, a = light(c, a, blur(g, 3) * .5 + blur(g, 13) * .7)
    save(f'glass-{st}', c.astype('float32'), a.astype('float32'), G, 90)
B = {'e': (28, -11.5, 45.5, 7.5), 'w': (-45.5, -11.5, -28, 7.5), 'n': (-8, -48.5, 8, -27), 's': (-8, 26, 8, 47)}
for t in (0, 1):
    for st, nm in (('gate', 'gate'), ('gateoff', 'gateoff')):
        c, a = layer(f'{st}{t}', 'uk', 'uw'); g = L(f'{st}{t}', 'ug'); c, a = light(c, a, blur(g, 3) * .5 + blur(g, 9) * .5)
        for d, b in B.items(): save(f'{nm}-{d}@{t}', c.astype('float32'), a.astype('float32'), b, 90)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from sea_list import add; add(OUT, FRAMES)
print({k: os.path.getsize(f'{OUT}/{k}.webp') // 1024 for k in FRAMES})
