#!/bin/bash
# The plain facts (gbuf.js) of everything that floats and flies on the space maps, for terrain/space_things.py, which paints
# them and writes art/space/*-paint.webp and *-form.webp:
#   renderer/tools/render_space_things.sh <work folder> [name ...]     then   python3 renderer/terrain/space_things.py <work folder> [name ...]
# The scenes, frames and lamps are the finished pictures' own (render_capital.sh, render_space.sh, render_grave.sh,
# render_spaceparts.sh); the team's lamps are drawn in #00ffff so they can be told apart. One browser, about 4 minutes for all.
set -e
OUT=${1:?work folder}; shift; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd); cd "$(dirname "$0")/.."
T='#00ffff'; J=(); want() { [ $# -lt 2 ] && return 0; local n=$1; shift; for w in "$@"; do [ "$w" = "$n" ] && return 0; done; return 1; }
add() { local n=$1 s=$2 px=$3 q=$4; shift 4; if want "$n" "$@"; then J+=("$s::$T:$n:$q&gbuf=1&px=$px"); fi; return 0; }
add flagship capital 2304 'c=tender&view=top' "$@"
add flagship-launch capital 2304 'c=tender&view=top&launch=1' "$@"
add line capital 1728 'c=line&view=top' "$@"
add line-fireL capital 1728 'c=line&view=top&rot=-90' "$@"
add line-fireR capital 1728 'c=line&view=top&rot=90' "$@"
add flagship-gun spaceparts 1024 'c=gun&v=a' "$@"
for s in shuttle:shuttle_a dropship:drop_a gunship:gun_a; do k=${s%%:*}; c=${s##*:}
  add $k ships 1280 "c=$c&view=top&thr=0&gear=0" "$@"; add $k-park ships 1280 "c=$c&view=top&thr=0&gear=1" "$@"
done
add dropship-ramp1 ships 1280 'c=drop_a&view=top&thr=0&gear=1&ramp=0.5&bots=0' "$@"
add dropship-ramp2 ships 1280 'c=drop_a&view=top&thr=0&gear=1&ramp=1&bots=0' "$@"
for c in solar dock; do add mod-$c module 1152 "c=$c&view=top&cap=1" "$@"; done
add mod-hulk module 1152 'c=hulk&view=top&cap=0' "$@"; add mod-hulk-held module 1152 'c=hulk&view=top&cap=1' "$@" 
for v in 0 1; do add grave-salvage-$v grave 1024 "c=salvage&v=$v" "$@"; add grave-salvage-$v-tow grave 1024 "c=salvage&v=$v&tow=1&W=14" "$@"; done
add rock-tow drift 1024 'c=plain&tow=1&W=16&view=top' "$@"
add grave-junk grave 1024 'c=junk' "$@"
add grave-arb grave 1344 'c=arb&cap=1' "$@"
add launchpad launchpad 2048 'v=a' "$@"
for k in 0 1 2 3 4 5 6 7; do add pdturret-$k pdturret 1024 "v=a&rot=$((-k * 45))&el=30" "$@"; done
node run.js "$OUT" "${J[@]}"
rm -f "$OUT"/*.beauty.png "$OUT"/*.glow.png
