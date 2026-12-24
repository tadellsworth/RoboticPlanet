#!/bin/bash
# The Sub Pen's pictures in the game (js/ocean-pen-ui.js): tools/render_pen.sh [../art/sea]
# b/subpen.js look a, the Slipway: the silt round it, what lies under the submarines in its berths and what stands over them, for
# each team, lit and with its lamps out (its paint stays: ?paint=); then, three times over, the hull it is building, in four steps, and what the
# welder's flash lights up. About ten minutes, one run at a time; it goes on where it stopped (PEN_OUT keeps what is done).
# Then tools/install_pen.py puts them in the folder.
set -e
cd "$(dirname "$0")/.."
D="${PEN_OUT:-out/pen}"; mkdir -p "$D"
job() { [ -f "$D/$1.geom.json" ] || node run.js "$D" "subpen:$2::$1:v=a&set=1&n=12&s=0.75&$3"; }
for q in both build; do job "$q-0" '#38d4ff' "part=$q"; job "$q-1" '#ff5a6e' "part=$q"; done
job both-off0 '#38d4ff' 'part=both&lamps=0'; job both-off1 '#ff5a6e' 'part=both&lamps=0'; job build-off '#38d4ff' 'part=build&lamps=0'
[ -z "$1" ] || python3 -B tools/install_pen.py pen "$D" "$1"
