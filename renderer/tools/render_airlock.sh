#!/bin/bash
# The Airlock, the small building in the middle of a Pressure Dome (js/ocean-ui.js, drawAirlock): tools/render_airlock.sh [../art/sea]
# b/airlock.js in its three states (whole, cracked, flooded) and both teams' lights, then tools/install_airlock.py. Half a minute.
set -e
cd "$(dirname "$0")/.."
D="${AIRLOCK_OUT:-out/airlock}"; mkdir -p "$D"; J=(); N=()
for t in 0:38d4ff 1:ff5a6e; do for s in whole crack flood; do J+=("airlock::#${t#*:}:airlock-$s${t%%:*}:state=$s"); N+=("airlock-$s${t%%:*}"); done; done
node run.js "$D" "${J[@]}"
python3 -B compose.py "$D" "${N[@]}"
python3 -B tools/install_airlock.py "$D" "${1:-../art/sea}"
