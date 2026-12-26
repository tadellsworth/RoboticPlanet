#!/bin/bash
# go.sh ppt ss look:shape:n ...   four at a time into geode/r
cd /tmp/claude-0/s/194746754552/scratchpad/geode/wt/renderer; P=$1; S=$2; shift 2
printf '%s\n' "$@" | xargs -P 4 -n ${N:-3} bash -c 'P='$P'; S='$S'; J=(); for j in "$@"; do IFS=: read v c n <<< "$j"; J+=("crystal:::$v-$c$n:v=$v&c=$c&n=$n&ppt=$P&ss=$S"); done; timeout 900 node run.js ../../r "${J[@]}" | grep -v margins' _
