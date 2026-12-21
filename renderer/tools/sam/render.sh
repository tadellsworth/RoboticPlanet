#!/bin/bash
# render.sh [regex] [procs]: render the jobs.txt lines matching regex, split over procs parallel run.js processes
# (skips renders whose beauty pass already exists unless FORCE=1)
# (W: the work folder these scripts ran in, Dec 21 2026: renderer/ beside jobs.txt; set it to yours)
W=${W:-$(cd "$(dirname "$0")" && pwd)}; cd $W/../..
P=${2:-3}
mapfile -t L < <(grep -E -- "${1:-.}" $W/jobs.txt)
todo=()
for l in "${L[@]}"; do d=${l%%|*}; j=${l#*|}; IFS=: read -r _ _ _ name _ <<< "$j"; [ -z "$FORCE" ] && [ -f "$d/$name.beauty.png" ] && continue; todo+=("$l"); done
echo "rendering ${#todo[@]} of ${#L[@]}"
pids=()
for ((p=0; p<P; p++)); do
  ( declare -A by=(); for ((i=p; i<${#todo[@]}; i+=P)); do l=${todo[$i]}; d=${l%%|*}; by[$d]+="${l#*|}"$'\n'; done
    for d in "${!by[@]}"; do mkdir -p "$d"; mapfile -t A < <(printf '%s' "${by[$d]}"); node run.js "$d" "${A[@]}" 2>&1 | grep -E "ERROR|PAGEERROR"; done ) &
  pids+=($!)
done
wait "${pids[@]}"
echo done
