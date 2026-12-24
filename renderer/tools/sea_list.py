"""art/sea/sea-art.js, the list of the ocean floor's pictures (js/ocean-ui.js loads them by it): add(folder, {name: values}) puts
some in, the rest kept. A dome's: [left, top, right, bottom], units from the middle of its floor (its glass stands on 32.2).
A name ending in -back has no picture of its own: numbers that go with the picture it is named after (tools/install_life.py)."""
import json, os, re
def add(out, new):
    f = f'{out}/sea-art.js'; old = json.loads(re.search(r'= (\{.*\});', open(f).read(), re.S)[1]) if os.path.exists(f) else {}
    old.update(new)
    old = {k: old[k] for k in sorted(old) if os.path.exists(f'{out}/{re.sub("-back$", "", k)}.webp')}
    open(f, 'w').write("'use strict';\n/* The ocean floor's pictures (renderer/tools/sea_list.py writes this list; js/ocean-ui.js reads it). */\nwindow.SEA_ART = {\n" + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in old.items()) + '\n};\n')
