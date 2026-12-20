#!/bin/bash
# Renders the rest of the wildlife (ART_GUIDE Batch 61, b/fauna_kin.js and the corvids in b/fauna.js; the heron, Batch 63, b/fauna_heron.js), like render_fauna.sh:
# every frame at 512 px into <out>/A-<kind>-<pose>-<f>.{beauty,glow}.png. Then python3 tools/install_fauna.py <out>.
# Kinds can be picked: tools/render_fauna2.sh <out> crab turtle
set -e
cd "$(dirname "$0")/.."
OUT=${1:-out/fauna}; shift || true
ALL="crow:fly:8 crow:perch:3 raven:fly:8 alligator:walk:9 lizard:walk:7 turtle:walk:7 crab:walk:7 crawler:walk:7 fox:side:14 arcticfox:side:14 hare:side:7 snowhare:side:7 switchtail:side:7 goose:swim:1 owl:perch:3 snowyowl:perch:3 fish:leap:1 bat:fly:18 moth:fly:4 deer:side:14 bison:side:14 gnu:side:14 sailwing:fly:6 cavewing:fly:6 gull:fly:7 gull:perch:1 dolphin:leap:3 heron:wade:14 heron:fly:6"
WANT="$*"
J=()
for e in $ALL; do IFS=: read c pose n <<< "$e"; if [ -n "$WANT" ] && ! [[ " $WANT " == *" $c "* || " $WANT " == *" $c:$pose "* ]]; then continue; fi
  for ((f = 0; f < n; f++)); do J+=("fauna:::A-$c-$pose-$f:c=$c&pose=$pose&f=$f"); done; done
nice -n 12 node run.js "$OUT" "${J[@]}"
