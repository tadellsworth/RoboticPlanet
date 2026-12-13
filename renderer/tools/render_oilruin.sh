#!/bin/bash
# Renders the burning-oil ruins (b/oilruin.js): what an Oil Pump, a Refinery or a Fuel Tank destroyed by force leaves
# while it burns and smoulders, team-neutral, at every time of day, then composes them. Run from renderer/; then
# tools/install_oilruin.py. About a minute. (The flame, its smoke, the embers, the soot and the firelight are drawn in code.)
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/oilruin-game}
for tod in day morning evening night; do
  X=""; [ $tod != day ] && X="&tod=$tod"
  nice -n 12 node run.js $OUT/$tod "oilruin:#ffa030::oilwell-ruin:c=pump$X" "oilruin:#5b8cff::refinery-ruin:c=refinery$X" "oilruin:#ff9a3c::fueltank-ruin:c=fueltank$X"
  nice -n 12 python3 compose.py $OUT/$tod oilwell-ruin refinery-ruin fueltank-ruin > /dev/null
done
echo done
