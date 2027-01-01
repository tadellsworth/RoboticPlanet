"""strips.py [gnu bison doe stag boar rooster hen gator]: renders the owner's picks (ART_GUIDE Batch 71; the boar and the junglefowl: Emerald Caldera's wildlife) and writes their strips into art/fauna.
Run ./build.sh first (g++). The frames, sizes and anchors are in kinds.py; the raw frames go to a temporary folder."""
import subprocess, sys, os, tempfile
from PIL import Image, ImageFilter
from kinds import KINDS, FRAMES
from sheet import raw
H = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(H, '../../art/fauna')
def crisp(m):  # a touch of edge back after the shrink (colour only, the outline keeps its softness)
    a = m.getchannel('A'); q = m.convert('RGB').filter(ImageFilter.UnsharpMask(.7, 70, 0)).convert('RGBA'); q.putalpha(a); return q
for k in sys.argv[1:] or KINDS:
    K = KINDS[k]; px = K['px']; L = FRAMES[k]
    with tempfile.TemporaryDirectory() as W:
        subprocess.run([H + '/herd', k, K['pick'], W, str(px), '5', '1.0', *L], check=True)
        S = Image.new('RGBA', (px * len(L), px))
        for i, f in enumerate(L): S.paste(crisp(raw(f"{W}/{k}-{K['pick']}-{f}.raw")), (i * px, 0))
    S.save(os.path.join(ART, K['file']), quality=K.get('q', 88), method=6); print(k, K['file'], 'ok', flush=True)
