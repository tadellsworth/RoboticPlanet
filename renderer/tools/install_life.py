"""The Grey Sound's fish and sharks (b/sea_fish.js looks A and B, b/sea_shark.js look B) into the game:
python3 tools/install_life.py <renders> <../art/sea>     (js/ocean-life-ui.js draws them)
Each animal's sixteen pictures of a stroke, seen from straight above with its head to the right, go in one picture, four by four:
  life-silver, life-lantern, life-lantern-light (only the lights it gives itself, so that they stay lit in the dark)   64 px each
  life-big    160 px each          life-shark  256 x 128 each          life-shark-glow  its lights as they fall on the silt round it
and in sea-art.js, for the two big ones, life-<…>-back: how far to the side their backs are, from the nose to the tail, as
[the part that goes with the sine of the stroke, the part that goes with the cosine], in lengths of the body."""
import sys, os, numpy as np
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.join(os.path.dirname(H), 'post', 'ocean')]
from sea_list import add
from fish_util import hdr, l2s, tone, blur
from shark_top import fin
D, OUT = sys.argv[1], sys.argv[2]; F = {}
def small(im, w, h, box=None): # premultiplied floats, made smaller
    return np.stack([np.asarray(Image.fromarray(im[..., i].astype('float32')).resize((w, h), Image.LANCZOS, box=box)) for i in range(im.shape[2])], 2).clip(0, 1)
def sheet(name, cells, q=84):
    h, w = cells[0].shape[:2]; o = np.zeros((h * 4, w * 4, 4), 'float32')
    for k, c in enumerate(cells): o[k // 4 * h:k // 4 * h + h, k % 4 * w:k % 4 * w + w] = c
    rgb = np.where(o[..., 3:] > 1 / 255, o[..., :3] / np.maximum(o[..., 3:], 1 / 255), 0).clip(0, 1)
    Image.fromarray((np.dstack([rgb, o[..., 3]]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=92); F[name] = [w, h]
def back(name, cells, x0, x1): # the middle of its body, column by column, over the stroke: the first turn of it, sine and cosine
    h, w = cells[0].shape[:2]; long = (x1 - x0) * w; n = 24; yy = np.arange(h)[:, None] - (h - 1) / 2; A = []
    for c in cells:
        a = c[..., 3] ** 2; m = a.sum(0); mid = np.where(m > .2, (a * yy).sum(0) / np.maximum(m, .2), np.nan); X = np.arange(w); ok = ~np.isnan(mid); mid = np.interp(X, X[ok], mid[ok])
        u = np.linspace(0, 1, n); A.append([np.mean(mid[max(0, int(round((x1 - v * (x1 - x0)) * w)) - 3):][:7]) / long for v in u])
    A = np.array(A); p = np.arange(16) / 16 * 2 * np.pi; s, c = (A * np.sin(p)[:, None]).mean(0) * 2, (A * np.cos(p)[:, None]).mean(0) * 2
    u = np.linspace(0, 1, n); even = lambda v: [round(float(x), 4) for x in np.polyval(np.polyfit(u, v, 5), u)] # (a smooth curve through them: its fins pull the middle about)
    F[name + '-back'] = [even(s), even(c)]
# ---- the fish: what the light falls on (their own tones), and what they glow
def fish(n, exp, cold):
    h = hdr(f'{D}/{n}.hdr.png'); a = np.asarray(Image.open(f'{D}/{n}.alpha.png').convert('L')).astype('float32')[..., None] / 255; lm = h.max(2, keepdims=True)
    k = np.clip((lm - 1.5) / 2.5, 0, 1) if cold else np.zeros_like(lm); b = np.where(a > 1e-3, np.minimum(h, 1.5) / np.maximum(a, 1e-3), 0) * (1 - k); body = np.dstack([l2s(tone(b * exp)) * a, a])
    if not cold: return body, None
    c = np.clip(1 - (h[..., :1] - h[..., 2:]) / np.maximum(lm, 1e-3) * 3, 0, 1); g = np.clip((k * c)[..., 0], 0, 1); r = h.shape[0] / 512 # (its cold lights: drawn larger than they are, or they'd sink between the pixels)
    at = lambda s, k: (lambda q: np.clip(q / max(q.max(), 1e-4) * k, 0, 1)[..., None])(blur(g, s * r)); g = np.clip(at(8, 1.7) * np.array([.70, 1., .92], 'float32') + at(24, .42) * np.array([.16, .9, .72], 'float32'), 0, 1)
    return body, np.dstack([g, g.max(2, keepdims=True)])
if os.path.exists(f'{D}/silver15.hdr.png'): sheet('life-silver', [small(fish(f'silver{k:02d}', 1.35, False)[0], 64, 64) for k in range(16)])
if os.path.exists(f'{D}/lantern15.hdr.png'):
    L = [fish(f'lantern{k:02d}', 1.0, True) for k in range(16)]; sheet('life-lantern', [small(b, 64, 64) for b, g in L]); sheet('life-lantern-light', [small(g, 64, 64) for b, g in L])
if os.path.exists(f'{D}/big15.hdr.png'):
    L = [small(fish(f'big{k:02d}', 1.15, False)[0] * np.array([.62, .72, .74, 1]), 160, 160) for k in range(16)]; sheet('life-big', L); back('life-big', L, 1 / 12, 11 / 12)
# ---- the shark, with the green its lights throw on itself and the water; and that light alone, wide and soft, for the silt
L, G = [], np.zeros((512, 512), 'float32'); GREEN = np.array([.45, 1., .34], 'float32')
for k in range(16):
    f = f'{D}/shark{k:02d}'
    if not os.path.exists(f + '.beauty.png'): continue
    im = np.asarray(fin(f, k=.55)).astype('float32') / 255; im = np.dstack([im[..., :3] * im[..., 3:], im[..., 3]]); r = im.shape[0] / 512
    g = (np.asarray(Image.open(f + '.glow.png').convert('RGB').resize(im.shape[1::-1], Image.BOX)).astype('float32') / 255).max(2); G += np.asarray(Image.fromarray(g).resize((512, 512), Image.BOX))
    h = (np.clip(blur(g, 2.2 * r), 0, 1) ** 1.5 * .8 + np.clip(blur(g, 12 * r) * .85, 0, .34))[..., None] * GREEN; im[..., :3] = im[..., :3] ** .88 # (its dark skin a shade lighter: it's seen small)
    im[..., :3] *= 1 - np.clip(blur(g, 1.6 * r) * 1.8, 0, 1)[..., None] * (1 - np.array([.92, 1, .68], 'float32')) # (the lights keep their yellow green: small, they ran together into white)
    im = np.dstack([1 - (1 - np.clip(im[..., :3], 0, 1)) * (1 - np.clip(h, 0, 1)), np.maximum(im[..., 3], h.max(2))]); L.append(small(im, 256, 128, (0, im.shape[0] / 4, im.shape[1], im.shape[0] * .75)))
if len(L) == 16:
    sheet('life-shark', L, 86); back('life-shark', L, 1.4 / 15, 13.6 / 15)
    c = np.zeros((384, 768), 'float32'); c[:, 128:640] = G[64:448]; c = blur(c, 26) * .6 + blur(c, 52) # (one and a half pictures wide)
    y, x = np.mgrid[-1:1:384j, -1:1:768j]; c = c / c.max() * np.clip((1 - np.hypot(x, y)) * 2.2, 0, 1); o = small(np.dstack([c[..., None] * np.array([.36, .92, .46]), c]).astype('float32') * .44, 96, 48)
    rgb = np.where(o[..., 3:] > 1 / 255, o[..., :3] / np.maximum(o[..., 3:], 1 / 255), 0).clip(0, 1); Image.fromarray((np.dstack([rgb, o[..., 3]]) * 255 + .5).astype('uint8'), 'RGBA').save(f'{OUT}/life-shark-glow.webp', quality=80, method=6); F['life-shark-glow'] = [96, 48]
add(OUT, F); print({k: os.path.getsize(f'{OUT}/{k}.webp') // 1024 for k in F if not k.endswith('-back')}, {k: v for k, v in F.items() if k.endswith('-back')})
