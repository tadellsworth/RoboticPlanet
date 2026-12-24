#!/bin/bash
# The Torpedo Turret's pictures in the game (js/ocean-pen-ui.js): tools/render_torpturret.sh [../art/sea]
# b/torpturret.js look a, the Twin Tube: its emplacement and the silt round it, then its head turned to sixteen headings, four at
# a time (each by its lamps in both teams' colours and with them out, its tubes empty, and the torpedoes' noses apart). About
# ten minutes, one run at a time; it goes on where it stopped (TORP_OUT keeps what is done). Then tools/install_pen.py puts
# them in the folder.
set -e
cd "$(dirname "$0")/.."
D="${TORP_OUT:-out/torp}"; mkdir -p "$D"
job() { [ -f "$D/$1.geom.json" ] || node run.js "$D" "torpturret:#38d4ff::$1:v=a&set=1&$2"; }
job base "part=base&s=0.6&ns=18"
for k in 0 4 8 12; do job "head$k" "part=head&rots=$k,$((k + 1)),$((k + 2)),$((k + 3))&s=0.6&ns=14"; done
[ -z "$1" ] || python3 -B tools/install_pen.py torp "$D" "$1"
