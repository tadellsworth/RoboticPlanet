#!/usr/bin/env python3
# usage: python3 renderer/whitehands/page/build.py <out folder>
# The White Hands' preview page: every animation (sheets of the staged frames), played at the game's own timing, with the
# noises (voices.js, made in the page as the game would), and the lore draft (LORE-DRAFT.md).
import json, os, re, shutil, sys
from PIL import Image
P = os.path.dirname(os.path.abspath(__file__)); H = os.path.dirname(P); sys.path.insert(0, H)
from suite import SUITE, SIZE, STRIDE, name
G = os.path.join(H, '../..'); O = sys.argv[1]; os.makedirs(O, exist_ok=True); D = {}
for c, A in SUITE.items():
    px = 384 if c == 'harrow' else 224; D[c] = {'size': SIZE[c], 'stride': STRIDE[c], 'px': px, 'acts': {}}
    for a, d in A.items():
        K = [name(c, a, k) for k in range(len(d['t']))]
        if a == 'die': K.append('harrow-fall-f0' if c == 'harrow' else f'{c}-die-f{len(K) - 1}')
        cols = min(6, len(K)); rows = -(-len(K) // cols)
        for t in ('night', 'day'):
            S = Image.new('RGBA', (cols * px, rows * px))
            for i, k in enumerate(K):
                f = os.path.join(H, 'art', '' if t == 'day' else f'tod/{t}', 'bots', k + '.webp'); im = Image.open(f).convert('RGBA').resize((px, px), Image.LANCZOS)
                g = os.path.join(H, 'art/bots', k + '-glow.webp')
                S.paste(im, (i % cols * px, i // cols * px))
            S.save(f'{O}/{c}-{a}-{t}.webp', quality=72, method=6)
        n = len(d['t']); T = d.get('time'); T = [STRIDE[c] / n] * n if T is None else T if isinstance(T, list) else [T] * n
        D[c]['acts'][a] = {'n': len(K), 'cols': cols, 'times': T + [2.2] * (len(K) - n), 'walk': a == 'walk'}
g = Image.open(os.path.join(G, 'art/tiles/ground.webp')).convert('RGB'); g.save(f'{O}/ground-day.webp', quality=70)
r = g.split(); Image.merge('RGB', [c.point(lambda v, m=m: int(v * m)) for c, m in zip(r, (0.34, 0.36, 0.62))]).save(f'{O}/ground-night.webp', quality=70)  # (night falls on it, as in the game)
shutil.copy(os.path.join(H, 'voices.js'), O)
esc = lambda s: s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
inl = lambda s: re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', esc(s))
def md(s):
    out, L, i = [], s.strip().split('\n'), 0
    while i < len(L):
        l = L[i]
        if l.startswith('#'): n = len(l) - len(l.lstrip('#')); out.append(f'<h{n + 1}>{inl(l[n:].strip())}</h{n + 1}>')
        elif l.startswith('- '):
            u = []
            while i < len(L) and L[i].startswith('- '): u.append(f'<li>{inl(L[i][2:])}</li>'); i += 1
            out.append('<ul>' + ''.join(u) + '</ul>'); continue
        elif l.startswith('|'):
            r = []
            while i < len(L) and L[i].startswith('|'): r.append([x.strip() for x in L[i].strip('|').split('|')]); i += 1
            out.append('<table class="stack"><thead><tr>' + ''.join(f'<th>{inl(x)}</th>' for x in r[0]) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join(f'<td>{inl(x)}</td>' for x in q) + '</tr>' for q in r[2:]) + '</tbody></table>'); continue
        elif l.strip() and l.strip() != '---': out.append(f'<p>{inl(l)}</p>')
        i += 1
    return '\n'.join(out)
X = open(os.path.join(H, 'LORE-DRAFT.md')).read(); part = lambda a, b: X[X.index(a):X.index(b) if b else None].split('\n', 1)[1]
html = open(os.path.join(P, 'template.html')).read()
for k, v in (('DATA', json.dumps(D)), ('LORE', md(part('## Under the ground', '### Art brief'))), ('BRIEF', md(part('### Art brief', '## Other lines'))), ('LINES', md(part('## Other lines', '## The short lines'))), ('SHORT', md(part('## The short lines', '## The name'))), ('NAME', md(part('## The name', None)))): html = html.replace(f'%%{k}%%', v)
open(f'{O}/index.html', 'w').write(html); print(sum(os.path.getsize(f'{O}/{f}') for f in os.listdir(O)) // 1024, 'KB', len(os.listdir(O)), 'files')
