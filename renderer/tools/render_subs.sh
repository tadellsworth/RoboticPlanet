#!/bin/bash
# The Cargo Sub's and the Troop Sub's pictures in the game (js/ocean-freight-ui.js): tools/render_subs.sh [../art/sea]
# b/cargosub.js look b, the Barge, and b/troopsub.js look c, the Sledge. About forty minutes, one picture at a time; it goes on
# where it stopped (SUBS_OUT keeps what is done). Then tools/install_subs.py puts them in the folder.
set -e
cd "$(dirname "$0")/.."
D="${SUBS_OUT:-out/subs}"; mkdir -p "$D"
python3 - "$D" <<'P' | xargs -r -P 1 -n 5 node run.js "$D"
import math, os, sys
D, A, J = sys.argv[1], ('#38d4ff', '#ff5a6e'), []
def job(scene, t, name, q):
    if not os.path.exists(f'{D}/{name}.geom.json'): print(f'{scene}:{A[t]}:{t or ""}:{name}:{q}&s=0.8')
# the Barge: its hull with an empty hold and no blades, its hold half full, full and with a Drop Outpost, its two screws a quarter
# of the way to the next blade a picture, and the same with engines and lamps off
for t in (0, 1):
    job('cargosub', t, f'b-hull{t}', 'v=b&load=0&blades=0')
    for name, l in (('some', 2), ('full', 1), ('kit', 3)): job('cargosub', t, f'b-{name}{t}', f'v=b&load={l}&blades=0')
    job('cargosub', t, f'b-still{t}', 'v=b&load=0&drift=1')
for k in range(4): job('cargosub', 0, f'b-spin{k}', f'v=b&load=0&spin={k * 22.5}')
for name, l in (('some', 2), ('full', 1), ('kit', 3)): job('cargosub', 0, f'b-off-{name}', f'v=b&load={l}&drift=1')
# the Sledge: its hull without ramp and thrusters, robots in its berths, and thirteen pictures of the ramp coming down (its angle in
# even steps) with the thrusters tipping up; then the thrusters' blades, as it goes along and as it
# stands on the floor (blades are the same for both teams: install_subs.py puts them into the other's light)
even = lambda y: .5 - math.sin(math.asin(1 - 2 * y) / 3)
for t in (0, 1):
    job('troopsub', t, f's-hull{t}', 'v=c&full=0&bare=1&n=16'); job('troopsub', t, f's-crew{t}', 'v=c&full=1&bare=1&n=16')
    job('troopsub', t, f's-still{t}', 'v=c&full=0&drift=1&n=16')
    for k in range(13): job('troopsub', t, f's-ramp{k:02d}-{t}', f'v=c&full=0&n=16&ramp={even(k / 12):.5f}' + ('&blades=0' if k in (0, 12) else ''))
for r in (0, 1):
    for k in range(4): job('troopsub', 0, f's-fan{r}{k}', f'v=c&full=0&n=16&ramp={r}&spin={k * 18}')
job('troopsub', 0, 's-off-crew', 'v=c&full=1&bare=1&drift=1&n=16')
P
[ -z "$1" ] || python3 -B tools/install_subs.py "$D" "$1"
