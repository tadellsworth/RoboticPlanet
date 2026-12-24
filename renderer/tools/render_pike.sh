#!/bin/bash
# The attack submarine's pictures in the game (js/ocean-subs-ui.js; b/attacksub.js look b): tools/render_pike.sh [../art/sea]
# About three minutes. Then tools/install_pike.py puts them in the folder.
set -e
cd "$(dirname "$0")/.."
D="${PIKE_OUT:-out/pike}"; mkdir -p "$D"
A='#ff5a6e'
node run.js "$D" "attacksub:::run0:v=b" "attacksub:$A:1:run1:v=b" "attacksub:::still0:v=b&drift=1" "attacksub:$A:1:still1:v=b&drift=1"
node run.js "$D" "attacksub:::spin1:v=b&spin=12.86" "attacksub:::spin2:v=b&spin=25.71" "attacksub:::spin3:v=b&spin=38.57"
node run.js "$D" "attacksub:::torp0:v=b&part=torpedo" "attacksub:$A:1:torp1:v=b&part=torpedo"
[ -z "$1" ] || python3 -B tools/install_pike.py "$D" "$1"
