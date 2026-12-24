#!/bin/bash
# What lies on the ocean floor and what comes down to it: robots in the Dry Suit broken on the bed (b/dry_wreck.js: sea-wreck-<kind>-<n>, both teams) and the
# Carrier's pod (b/sea_pod.js: sea-pod-fall, sea-pod-down). About three minutes. Run from anywhere:
#   tools/render_seafloor.sh [../art/sea]      the folder: installed there too (tools/install_seafloor.py)
set -e
cd "$(dirname "$0")/.."
D="${OUT:-out/seafloor}"; mkdir -p "$D"; J=(); N=""
for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
  for w in hull-1:warbot:1 hull-2:torch:2 wreck-1:bulwark:2 wreck-2:truck:1 bits-1:worker:3 bits-2:skirmisher:3 rubble-1:crawler:3 rubble-2:carrier:3; do IFS=: read -r n r k <<< "$w"
    J+=("rob_dry::$T:wreck-$n@$t:r=$r&tod=night&wreck=$k"); N="$N wreck-$n@$t"; done
done
for v in fall down; do J+=("sea_pod::#38d4ff:pod-$v:v=$v&tod=night"); N="$N pod-$v"; done
node run.js "$D" "${J[@]}"
python3 compose_any.py "$D" $N --b1 3.5 --b2 10 --glow 1.4 > /dev/null
[ -z "$1" ] || python3 -B tools/install_seafloor.py "$D" "$1"
