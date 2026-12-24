#!/bin/bash
# The giant squid's pictures in the game (js/ocean-squid-ui.js; look A): tools/render_squid.sh [../art/sea]
# swim00..23 its swimming cycle; strike00..15 out of that: the arms flung open and shut round a submarine; hold00..15 the squeezing,
# out of that again (b/sea_squid.js). Then tools/install_squid.py puts them in the folder. About ten minutes, two frames at a time.
set -e
cd "$(dirname "$0")/.."
D="${SQUID_OUT:-out/sq}"; mkdir -p "$D"
python3 - <<'P' | xargs -P 2 -n 4 node run.js "$D"
for k in range(24): print(f'sea_squid:::swim{k:02d}:v=a&view=top&f={k / 3:.4f}')
for k in range(16): print(f'sea_squid:::strike{k:02d}:v=a&view=grip&g={k / 8 - 1:.4f}&f={k / 2}')
for k in range(16): print(f'sea_squid:::hold{k:02d}:v=a&view=grip&g=1&f={k / 2}')
P
python3 -B tools/install_squid.py "$D" "${1:-../art/sea}"
