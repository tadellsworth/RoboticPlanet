"""Finish every render into out/<item>/<V>/art/ and write each option's frames.json (the frame and size format the game
# (In the repo: renderer/post/naval_fin.py, its per-image step renderer/post/naval_fin_one.py, run from a staging copy holding _work/r with the renders of tools/render_naval.sh.)
needs). python3 finish.py [a b c]
Destroyer: bloom as the ships (b1 5, b2 15), 2x down. Battery: bloom as the buildings (compose.py: b1 7, b2 22).
Also: destroyer-shadow (the day hull's silhouette, softened, black, half size) and destroyer-team / coastal-team masks
(white where the team colour shows: where the @0 and @1 renders differ)."""
import sys, os, json, subprocess
import numpy as np
from PIL import Image, ImageFilter
W = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(W, '..', 'out'))
V = sys.argv[1:] or ['a', 'b', 'c']
FIN = os.path.join(W, 'naval_fin_one.py') if os.path.exists(os.path.join(W, 'naval_fin_one.py')) else os.path.join(W, 'fin.py')
def fin(d, out, names, *opt):
    for i in range(0, len(names), 40):
        subprocess.run(['python3', FIN, d, out, *names[i:i + 40], *opt], check=True, stdout=subprocess.DEVNULL)
def geom(d, n): return json.load(open(f'{d}/{n}.geom.json'))
def teammask(a0, a1, out):
    x = np.asarray(Image.open(a0).convert('RGBA')).astype(np.float32) / 255; y = np.asarray(Image.open(a1).convert('RGBA')).astype(np.float32) / 255
    d = np.abs(x[..., :3] - y[..., :3]).max(-1) * np.minimum(x[..., 3], y[..., 3])
    Image.fromarray((np.clip(d / 0.3, 0, 1) * 255).astype(np.uint8), 'L').save(out)
for v in V:
    U = v.upper()
    # ---- the Destroyer
    D, A = f'{W}/r/dd', f'{OUT}/destroyer/{U}/art'
    if '--skipd' in sys.argv: V2 = None
    os.makedirs(A, exist_ok=True)
    names = []
    for sx in ('', '-night'):
        names += [f'{v}-hull@0{sx}=destroyer@0{sx}', f'{v}-hull@1{sx}=destroyer@1{sx}']
        names += [f'{v}-gun-{k}{sx}=destroyer-gun-{k}{sx}' for k in range(16)] + [f'{v}-aa-{k}{sx}=destroyer-aa-{k}{sx}' for k in range(16)]
    names += [f'{v}-flash=destroyer-flash']
    fin(D, A, names, '--b1', '5', '--b2', '15')
    al = np.asarray(Image.open(f'{D}/{v}-hull@0.beauty.png').convert('RGBA'))[..., 3]
    sh = Image.fromarray(al).filter(ImageFilter.GaussianBlur(10)).resize((256, 256), Image.LANCZOS)
    Image.merge('RGBA', [Image.new('L', sh.size, 0)] * 3 + [sh]).save(f'{A}/destroyer-shadow.png')
    teammask(f'{A}/destroyer@0.png', f'{A}/destroyer@1.png', f'{A}/destroyer-team.png')
    hg = geom(D, f'{v}-hull@0')
    fr = {
        'item': 'destroyer', 'option': U, 'view': 'straight down, bow east (+x), like the Container Ship, Tanker Ship and Ferry',
        'unitsPerTile': 10, 'pxPerUnit': 21.33,
        'hull': {'keys': ['destroyer@0', 'destroyer@1'], 'night': ['destroyer@0-night', 'destroyer@1-night'], 'px': 512, 'frameUnits': 24, 'tiles': 2.4,
                 'draw': 'drawArt(ctx, art, sx, sy, s * 2.4, u.face): centred on the ship, turned to its heading (the cargo ships are 2 tiles: 20 units)',
                 'marks': hg['marks'], 'teamMask': 'destroyer-team', 'shadow': {'key': 'destroyer-shadow', 'px': 256, 'tiles': 2.4, 'note': 'the day silhouette, softened: drawn turned with the hull, offset down-sun (s*0.06, s*0.09), alpha ~0.32 by day'}},
        'gun': {'keys': [f'destroyer-gun-{k}' for k in range(16)], 'night': [f'destroyer-gun-{k}-night' for k in range(16)], 'px': 208, 'frameUnits': 9.75, 'tiles': 0.975, 'headings': 16,
                'pick': 'k = round(worldAim / 22.5deg) mod 16 (0 = east, clockwise on screen, as turretHead); drawn unturned, centred on the hull\'s gun mark (turned with the hull), optionally twisted the remaining <=11.25deg about its centre (as the Lance)',
                'muzzle': [geom(D, f'{v}-gun-{k}')['marks']['muzzle'] for k in range(16)], 'pivot': [0.5, 0.5], 'shadow': 'baked in (a shadow catcher at deck height)'},
        'laser': {'keys': [f'destroyer-aa-{k}' for k in range(16)], 'night': [f'destroyer-aa-{k}-night' for k in range(16)], 'px': 80, 'frameUnits': 3.75, 'tiles': 0.375, 'headings': 16,
                  'pick': 'as the gun, at the hull\'s aa mark', 'emit': [geom(D, f'{v}-aa-{k}')['marks']['emit'] for k in range(16)],
                  'beam': 'code: from the emit point to the target (aircraft or missile), a white core in a team-colour glow, a flare at each end'},
        'flash': {'key': 'destroyer-flash', 'px': 128, 'frameUnits': 6, 'tiles': 0.6, 'draw': 'centred on the muzzle point, turned to the gun\'s aim, faded over ~0.15 s; the shell, tracer and splash in code'},
        'hullHalf': {'a': [0.408, 0.072], 'b': [0.4, 0.077], 'c': [0.404, 0.085]}[v],
    }
    json.dump(fr, open(f'{OUT}/destroyer/{U}/frames.json', 'w'), indent=1)
    # ---- the Coastal Battery
    Bd, A = f'{W}/r/bb', f'{OUT}/coastal-battery/{U}/art'
    if not os.path.exists(f'{Bd}/{v}-flash-15.beauty.png'): print('battery not rendered yet', v); continue
    os.makedirs(A, exist_ok=True)
    names = []
    for sx in ('', '-night'):
        names += [f'{v}-base@0{sx}=coastal@0{sx}', f'{v}-base@1{sx}=coastal@1{sx}'] + [f'{v}-head-{k}{sx}=coastal-head-{k}{sx}' for k in range(16)]
    names += [f'{v}-base-dmg@0=coastal-dmg@0', f'{v}-base-dmg@1=coastal-dmg@1', f'{v}-base-dmg@0-night=coastal-dmg@0-night'] + [f'{v}-flash-{k}=coastal-flash-{k}' for k in range(16)]
    fin(Bd, A, names)
    teammask(f'{A}/coastal@0.png', f'{A}/coastal@1.png', f'{A}/coastal-team.png')
    bg = geom(Bd, f'{v}-base@0')
    fb = {
        'item': 'coastal-battery', 'option': U, 'view': "the buildings' 57-degree view on the shared pad (1 tile); the sea face toward the bottom of the picture (as the Port's quay)",
        'base': {'keys': ['coastal@0', 'coastal@1'], 'night': ['coastal@0-night', 'coastal@1-night'], 'damaged': ['coastal-dmg@0', 'coastal-dmg@1'], 'damagedNight': ['coastal-dmg@0-night'],
                 'px': 512, 'manifest': "B3D('buildings/coastal@T.webp', 1.45): scale 1.45, anchor [0.5, 0.615] (between the Flak Gun's 1.3 and the Port's 1.6)", 'anchor': bg['anchor'], 'marks': bg['marks'], 'teamMask': 'coastal-team',
                 'construction': "the game's generic site art (site@T) with the finished building revealed, as every one-tile building", 'ruin': 'ruin-tower or ruin-fort'},
        'head': {'keys': [f'coastal-head-{k}' for k in range(16)], 'night': [f'coastal-head-{k}-night' for k in range(16)], 'px': 512, 'headings': 16, 'team': 'none (as the Flak Gun, Mortar Pit and Keep heads)',
                 'pick': "turretHead(owner, b.aim, 'coastal'): coastal-head-0..15 at the base's scale and anchor", 'muzzle': [geom(Bd, f'{v}-head-{k}')['marks']['muzzle'] for k in range(16)]},
        'flash': {'keys': [f'coastal-flash-{k}' for k in range(16)], 'px': 512, 'draw': "as mortar-flash-0..15: the frame for the head's heading, faded over ~0.15 s"},
        'scale': 1.45, 'anchor': [0.5, 0.615],
    }
    json.dump(fb, open(f'{OUT}/coastal-battery/{U}/frames.json', 'w'), indent=1)
    print('finished', v)
