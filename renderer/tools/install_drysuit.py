"""The robots of the ocean floor in the Dry Suit into the game: python3 tools/install_drysuit.py <renders> <../art/sea> <kinds…>
Reads what tools/render_drysuit.sh renders and writes, for each kind, suit-<kind>@<0|1>-f<0..3> (256 px, nose to the right) and
suit-<kind>-brake (its brake lights, added on top), suit-tools (kind `tools`: the workers' arm and tools, four cells by four), suit-silt (post/ocean/suit_silt.py) and sea-burst (post/ocean/sea_burst.py). The list in art/sea/sea-art.js
(sea_list.py) says with each kind's first picture where its lamps and seals are, and a Torch's nozzle, a Skirmisher's thrusters,
an Arc Caster's core, a Railgunner's muzzle, a Tanker's gauge, a Carrier's portholes: [ahead, across] from the middle, in parts of the picture's width."""
import json, os, subprocess, sys, numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(HERE, 'tools'))
from sea_list import add
ONE = 'trailer dish loco flat hopper tankcar troopcar layercar sleepers rails gantry bullet bulletcar'.split()
SHOTS = {**{r: ['f0'] for r in ONE}, 'crawler': [f'f{n}' for n in range(8)] + [f'd{n}' for n in range(1, 10)]} # (as js/ocean-robots-ui.js, SUIT_KINDS: shots)
D, OUT, KINDS = sys.argv[1].rstrip('/') + '/', sys.argv[2], sys.argv[3:]; NEW = {}
def save(im, name, q=None):
    q = q or (78 if 'crawler' in name else 84) # (the Crawler has 34 pictures)
    im.save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=88)
if 'tools' in KINDS: KINDS.remove('tools'); im = Image.open(f'{D}tools.png').convert('RGBA'); assert im.size == (512, 512), im.size; save(im, 'suit-tools'); NEW['suit-tools'] = 1
for r in KINDS:
    for t in (0, 1):
        for f in SHOTS.get(r, ['f0', 'f1', 'f2', 'f3']):
            im = Image.open(f'{D}{r}@{t}-{f}.png').convert('RGBA'); assert im.size == (256, 256), im.size
            save(im, f'suit-{r}@{t}-{f}'); NEW[f'suit-{r}@{t}-{f}'] = 1
    M = {k: [round(v[0] - .5, 4), round(v[1] - .5, 4)] for k, v in json.load(open(f'{D}{r}@0-f0.geom.json'))['marks'].items()}
    on = {'lamps': [M[k] for k in sorted(M) if k.startswith('lamp')], 'seals': [M[k] for k in sorted(M) if k.startswith('seal')]}
    on.update({k: v for k, v in M.items() if not k.startswith(('lamp', 'seal'))}); NEW[f'suit-{r}@0-f0'] = on
    if not os.path.exists(f'{D}{r}-brake.png'): continue # (a Crawler's sonar; and an open Carrier's brakes are the shut one's)
    # the brake lights: the lenses as rendered, and a red glow behind them on the silt
    L = np.asarray(Image.open(f'{D}{r}-brake.png').convert('RGBA').resize((256, 256), Image.LANCZOS)).astype('float32'); lum = L[..., :3].max(2) * L[..., 3] / 255
    g = lambda s: np.asarray(Image.fromarray(lum.clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(s))).astype('float32')
    a = (lum * 1.1 + g(3) * 1.6 + g(9) * 2.2).clip(0, 255); c = np.stack([np.full_like(a, 255), 52 + 130 * (lum / 255) ** 1.5, 34 + 110 * (lum / 255) ** 1.5, a], 2)
    save(Image.fromarray(c.clip(0, 255).astype('uint8'), 'RGBA'), f'suit-{r}-brake'); NEW[f'suit-{r}-brake'] = 1
for n, q in (('suit_silt', 80), ('sea_burst', 76), ('sea_jet', 78)): # (the silt they stir up, a blast under water and a Torch's flame)
    subprocess.run([sys.executable, os.path.join(HERE, 'post', 'ocean', n + '.py'), f'{D}{n}.png'], check=True); k = n.replace('_', '-'); save(Image.open(f'{D}{n}.png'), k, q); NEW[k] = 1
add(OUT, NEW); print({r: sum(os.path.getsize(f'{OUT}/{k}.webp') for k in NEW if k.startswith(f'suit-{r}')) // 1024 for r in KINDS}, 'silt and burst', [os.path.getsize(f'{OUT}/{k}.webp') // 1024 for k in ('suit-silt', 'sea-burst', 'sea-jet')], 'KB')
