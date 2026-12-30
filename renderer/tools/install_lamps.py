"""Writes the grow lamps' art (ART_GUIDE Batch 81) into the game's art folder as WebP, from the composed renders
tools/render_lamps.sh makes. Run from renderer/:  bash tools/render_lamps.sh && python3 tools/install_lamps.py [<game>/art]
  buildings/<grovelamp|farmlamp>@<team>.webp, 512 px, and the same under tod/<morning|evening|night>/
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'art')
for tod in ('day', 'morning', 'evening', 'night'):
    for n in ('grovelamp@0', 'grovelamp@1', 'farmlamp@0', 'farmlamp@1'):
        im = Image.open(os.path.join(ROOT, 'out', 'lamps', tod, n + '.png')).convert('RGBA').resize((512, 512), Image.LANCZOS)
        p = os.path.join(ART, *([] if tod == 'day' else ['tod', tod]), 'buildings', n + '.webp')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        im.save(p, 'WEBP', quality=82, method=6)
        print(p, os.path.getsize(p))
