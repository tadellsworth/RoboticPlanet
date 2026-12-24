#!/bin/sh
# The Grey Sound's trenches, natural bridges, sea caves and hot vents, made again from nothing: the scenes of
# renderer/b/seadeep.js, the caves' dry floor (terrain/terrain_seadeep.py), then post/ocean/deep_post.py, into art/sea.
# About three minutes. Needs numpy, scipy and Pillow. Run in renderer/: sh tools/render_deep.sh [<out>] [<game>/art]
set -e
cd "$(dirname "$0")/.."
O=${1:-out/deep}
A=${2:-../art}
mkdir -p $O/done
node run.js $O "seadeep:::wall:c=wall" "seadeep:::face:c=face" "seadeep:::top:c=top" "seadeep:::bridge5:c=bridge&w=5" "seadeep:::bridge3:c=bridge&w=3"
node run.js $O "seadeep:::smoker:c=smoker&tod=night" "seadeep:::lamp:c=lamp&tod=night" "seadeep:::drip-1:c=drip&v=1" "seadeep:::drip-2:c=drip&v=2" "seadeep:::drip-3:c=drip&v=3"
PYTHONPATH="terrain:$PYTHONPATH" python3 terrain/terrain_seadeep.py $O
python3 post/ocean/deep_post.py $O
python3 tools/install_deep.py $O $A
