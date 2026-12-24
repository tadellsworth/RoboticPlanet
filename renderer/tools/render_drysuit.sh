#!/bin/bash
# The robots of the ocean floor in the Dry Suit (b/rob_dry.js; dry_army.js, dry_work.js, dry_big.js, dry_crawler.js, dry_train.js on b/drykit.js), for the game: four driving frames
# (the Crawler: eight, and nine more as it settles into a base; a Road Train's trailer and the Freight Train's cars: one) in both teams' colours and the brake lights, about 10 seconds a picture. Run from anywhere:
#   tools/render_drysuit.sh [../art/sea] [kinds…]      no kinds: every one in KINDS; the folder: installed there too (tools/install_drysuit.py)
# A new robot: its suit in b/dry_army.js, dry_work.js or dry_big.js, its name here and in js/ocean-robots-ui.js (SUIT_KINDS). OUT: where the renders go.
set -e
cd "$(dirname "$0")/.."
KINDS="warbot bulwark torch skirmisher arccaster railgunner worker agribot paver hauler truck tanker roadtrain trailer carrier carrieropen crawler dish loco flat hopper tankcar troopcar layercar sleepers rails gantry bullet bulletcar tools" # (tools: the workers' arm and what it holds, dry_tools.js: one picture)
IN="$1"; [ $# -gt 0 ] && shift; [ $# -gt 0 ] && KINDS="$*"
D="${OUT:-out/drysuit}"; mkdir -p "$D"
for r in $KINDS; do
  if [ $r = tools ]; then node run.js "$D" "rob_dry::#38d4ff:tools:r=tools&tod=night"; python3 compose_any.py "$D" tools --b1 3.5 --b2 10 --glow 1.4 > /dev/null; continue; fi
  J=(); N=""; F="f0 f1 f2 f3"
  case $r in trailer|dish|loco|flat|hopper|*car|sleepers|rails|gantry|bullet) F="f0";; crawler) F="f0 f1 f2 f3 f4 f5 f6 f7 d1 d2 d3 d4 d5 d6 d7 d8 d9";; esac
  case $r in dish|carrieropen|flat|hopper|*car|sleepers|rails|gantry) ;; *) J=("rob_dry::#38d4ff:$r-brake:r=$r&tod=night&part=brake"); N="$r-brake";; esac # (a sonar, a train's cars and what they carry have none; a Carrier's are the same open as shut)
  for t in 0 1; do T=$([ $t = 0 ] && echo '#38d4ff' || echo '#ff5a6e')
    for f in $F; do J+=("rob_dry::$T:$r@$t-$f:r=$r&tod=night&${f:0:1}=${f:1}"); N="$N $r@$t-$f"; done
  done
  node run.js "$D" "${J[@]}"
  python3 compose_any.py "$D" $N --b1 3.5 --b2 10 --glow 1.4 > /dev/null
done
[ -z "$IN" ] || python3 -B tools/install_drysuit.py "$D" "$IN" $KINDS
