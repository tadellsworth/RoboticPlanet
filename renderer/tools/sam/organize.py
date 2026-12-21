"""Finish the raw renders (r/<v>/...) into out/<V>/art/ under the names the game would ship them as, and write each
option's sam-muzzles.json from the renders' marks. Runs compose.py (1024 -> 512 with bloom) and fin.py (missiles).
   python3 organize.py"""
import os, json, glob, shutil, subprocess
from PIL import Image
W = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(W, '..', 'out'))
REND = os.path.join(W, 'renderer')
CAP = {'a': 4, 'b': 4, 'c': 2}
r3 = lambda p: [round(p[0], 4), round(p[1], 4)]
for v in 'abc':
    V = v.upper(); art = f'{OUT}/{V}/art'
    for tod in ('day', 'night'):
        d = f'{W}/r/{v}/{tod}'
        names = sorted(os.path.basename(f)[:-11] for f in glob.glob(f'{d}/*.beauty.png'))
        todo = [n for n in names if not os.path.exists(f'{d}/{n}.png') or os.path.getmtime(f'{d}/{n}.png') < os.path.getmtime(f'{d}/{n}.beauty.png')]
        for i in range(0, len(todo), 40): subprocess.run(['python3', 'compose.py', d, *todo[i:i + 40]], cwd=REND, check=True, stdout=subprocess.DEVNULL)
        dst = f'{art}/buildings' if tod == 'day' else f'{art}/tod/night/buildings'
        os.makedirs(dst, exist_ok=True)
        for n in names: shutil.copy(f'{d}/{n}.png', f'{dst}/{n}.png')
        if v == 'b':  # the full deck doubles as the menu / build-list image
            for t in (0, 1): shutil.copy(f'{dst}/sam-{CAP[v]}@{t}.png', f'{dst}/sam@{t}.png')
            if tod == 'day':
                for t in (0, 1): shutil.copy(f'{dst}/sam-down-{CAP[v]}@{t}.png', f'{dst}/sam-down@{t}.png')
    # missiles: 512 render -> 256 (fin.py) -> the game's 128
    md = f'{W}/r/{v}/missile'; fd = f'{md}/fin'
    subprocess.run(['python3', f'{W}/fin.py', md, fd, 'sam-missile@0', 'sam-missile@1', 'sam-missile-flame'], check=True, stdout=subprocess.DEVNULL)
    os.makedirs(f'{art}/effects', exist_ok=True)
    for n in ('sam-missile@0', 'sam-missile@1', 'sam-missile-flame'):
        im = Image.open(f'{fd}/{n}.png').convert('RGBA')
        im.resize((128, 128), Image.LANCZOS).save(f'{art}/effects/{n}.png')
        im.save(f'{art}/effects/{n}-256.png')
    subprocess.run(['python3', f'{W}/flash.py', v, f'{art}/effects'], check=True, stdout=subprocess.DEVNULL)
    # muzzles: where each tube's mouth (muzzle), a point one unit further along it (fwd) and its breech are in the
    # 512 frame (0..1 of the image), for each of the 16 head directions; B: each cell's mouth and a point above it
    d = f'{W}/r/{v}/day'; M = {'frame': 512, 'anchor': [0.5, 0.615], 'scale': 1.3}
    if v == 'b':
        g = json.load(open(f'{d}/sam-{CAP[v]}@0.geom.json'))['marks']
        M['cells'] = [{'cell': r3(g[f'cell{i}']), 'up': r3(g[f'cell{i}u'])} for i in range(4)]
        M['radar'] = [r3(json.load(open(f'{d}/sam-head-{r}.geom.json'))['marks']['pivot']) for r in range(16)]
    else:
        M['head'] = []
        for r in range(16):
            g = json.load(open(f'{d}/sam-head-{r}-{CAP[v]}.geom.json'))['marks']
            M['head'].append([{'muzzle': r3(g[f'm{i}']), 'fwd': r3(g[f'm{i}f']), 'breech': r3(g[f'm{i}b'])} for i in range(CAP[v])])
    json.dump(M, open(f'{art}/buildings/sam-muzzles.json', 'w'), indent=1)
    print(V, 'ok')
