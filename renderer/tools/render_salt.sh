#!/bin/bash
# The Salt Mirror's pictures in the game (js/salt-ui.js): tools/render_salt.sh [../art/salt]
# Look a of b/salt.js (the owner's pick, Sky Mirror) and terrain/terrain_salt.py, then tools/install_salt.py puts them in the
# folder. About ten minutes. What is there already is not rendered again (delete it to do so).
set -e
cd "$(dirname "$0")/.."
D="${SALT_OUT:-out/salt}"; mkdir -p "$D"
job() { [ -f "$D/$1.$3.png" ] || echo "salt:::$1:v=a&$2"; }
{
  for n in 1 2 3 4; do for c in rock cactus; do job $c-$n "c=$c&n=$n&ppt=128" col; job $c-$n-far "c=$c&n=$n&ppt=64&far=1" mirror; done; done
  # The crust breaking, ten steps of it, and three kinds.
  for n in 1 2 3; do k=0; for u in 0 0.07 0.14 0.22 0.31 0.41 0.53 0.67 0.83 1; do job hole-$n-$k "c=hole&n=$n&ppt=80&r=1&u=$u" shade; k=$((k+1)); done; done
} | xargs -r -P "${SALT_JOBS:-2}" -n 6 node run.js "$D" | grep -v margins || true
[ -f "$D/soil.png" ] || SALT_OUT="$D" python3 -B terrain/terrain_salt.py
python3 -B tools/install_salt.py "$D" "${1:-../art/salt}"
