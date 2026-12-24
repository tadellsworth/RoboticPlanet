#!/bin/bash
# The Pressure Dome's pictures in the game (js/ocean-ui.js; look A, "Geodesic"): tools/render_pdome.sh [../art/sea]
# Every state in both team colours, its ring, glass and locks by themselves (b/pdome.js, game=…), then tools/install_pdome.py puts
# them in the folder. About three minutes.
set -e
cd "$(dirname "$0")/.."
D="${PDOME_OUT:-out/pg}"; mkdir -p "$D"; t=0
for c in '#38d4ff' '#ff5a6e'; do
  for j in whole:state=whole "crack:state=cracked&hits=2" worse:state=cracked flood:state=flooded; do node run.js "$D" "pdome:$c:$c:${j%%:*}$t:${j#*:}&ss=2&game=ring"; done
  for j in gate:state=whole gateoff:state=flooded; do node run.js "$D" "pdome:$c:$c:${j%%:*}$t:${j#*:}&ss=2&game=gate"; done
  t=1
done
python3 tools/install_pdome.py "$D" "${1:-../art/sea}"
