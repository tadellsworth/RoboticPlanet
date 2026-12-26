#!/bin/bash
# The war scars of the Grey Sound's sea life (js/ocean-scars-ui.js), from the same models as the living (b/sea_fish.js looks A
# and B, b/kelp.js look c): tools/render_scars.sh [../art/sea]
#   silverdead0..7, lanterndead0..7, bigdead00..11   a fish rolling over, from as it swims to belly up; it comes to rest on its side
#   bones-a1.., bones-b1.., bones-g1..               the skeletons of the three
#   t<1|2|3>-<2|3|3a|3b>, r<…>                       the kelp torn by a blast, and the same coming back
# About two minutes, four at a time. Then tools/install_scars.py puts them in the folder.
set -e
cd "$(dirname "$0")/.."
D="${SCAR_OUT:-out/scars}"; mkdir -p "$D"
python3 - <<'P' | xargs -P 4 -n 5 node run.js "$D"
S = 'tod=day&px=512&amp=.35'
for k in range(8):
    print(f'sea_fish:::silverdead{k}:{S}&v=a&f=1.2&sag={.5 * min(1, k / 4):.2f}&roll={42 + 14 * k}')
    print(f'sea_fish:::lanterndead{k}:{S}&v=b&f=1.2&sag={-.4 * min(1, k / 4):.2f}&roll={38 + 15 * k}&out=1')
for k in range(12): print(f'sea_fish:::bigdead{k:02d}:tod=day&v=a&who=big&f=1.2&amp=.25&sag={.45 * min(1, k / 9):.2f}&roll={6 + 10 * k}')
for n, sag in ((1, .5), (2, -.45), (3, .1), (4, -.8)): print(f'sea_fish:::bones-a{n}:{S}&v=a&who=bones&s={n}&sag={sag}')
for n, sag in ((1, -.3), (2, .4)): print(f'sea_fish:::bones-b{n}:{S}&v=b&who=bones&s={n}&sag={sag}')
for n, sag in ((1, .35), (2, -.5)): print(f'sea_fish:::bones-g{n}:tod=day&v=a&who=bigbones&s={n}&sag={sag}')
B = (0, .85, .8, .95)
for s in (1, 2, 3):
    for t, n in ((1, 't'), (2, 'r')):
        for g, q in (('2', 'g=2'), ('3', 'g=3'), ('3a', 'g=3&cut=1'), ('3b', 'g=3&cut=2')): print(f'kelp:::{n}{s}-{g}:v=c&view=game&ss=1.5&s={s}&bd={B[s]}&torn={t}&{q}')
P
[ -z "$1" ] || python3 -B tools/install_scars.py "$D" "$1"
