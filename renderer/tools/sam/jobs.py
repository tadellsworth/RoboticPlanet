"""Writes jobs.txt (one render a line: <raw dir>|<run.js job>) for every SAM option's art, day and night.
Raw renders go to r/<v>/<tod>/; names are the game names the art would ship under (see organize.py)."""
import os
W = os.path.dirname(os.path.abspath(__file__))
TEAM = {0: '#38d4ff', 1: '#ff5a6e'}
CAP = {'a': 4, 'b': 4, 'c': 2}
L = []
for v in 'abc':
    for tod in ('day', 'night'):
        q = '' if tod == 'day' else '&tod=night'
        d = f'{W}/r/{v}/{tod}'
        for t, col in TEAM.items():
            if v == 'b':
                for k in range(CAP[v] + 1):
                    L.append((d, f'sam::{col}:sam-{k}@{t}:v=b&part=base&load={k}{q}'))
                    if tod == 'day': L.append((d, f'sam::{col}:sam-down-{k}@{t}:v=b&part=down&load={k}{q}'))
            else:
                L.append((d, f'sam::{col}:sam@{t}:v={v}&part=base{q}'))
                if tod == 'day': L.append((d, f'sam::{col}:sam-down@{t}:v={v}&part=down{q}'))
        for r in range(16):
            if v == 'b': L.append((d, f'sam:::sam-head-{r}:v=b&part=head&rot={r}&n=16{q}'))
            else:
                for k in range(CAP[v] + 1): L.append((d, f'sam:::sam-head-{r}-{k}:v={v}&part=head&rot={r}&n=16&load={k}{q}'))
    d = f'{W}/r/{v}/missile'
    for t, col in TEAM.items(): L.append((d, f'sam::{col}:sam-missile@{t}:item=missile&v={v}'))
    L.append((d, f'sam:::sam-missile-flame:item=missile&p=flame&v={v}'))
open(f'{W}/jobs.txt', 'w').write('\n'.join(f'{d}|{j}' for d, j in L) + '\n')
print(len(L), 'jobs')
