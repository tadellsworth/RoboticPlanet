# Swim frames of every animal. Work in a copy of this folder with out/ and page/img/ in it.
L(){ set -- $1; THREADS=1 timeout 90 ../redo/bl/bin/python life.py $1 out/f-$1-$2.png $2 $3 24 2>&1 | tail -1; }; export -f L
{ for n in "turtle 220" "manta 320" "shark 260" "whale 560" "dolphin 240"; do set -- $n; for f in 0 1 2 3 4 5 6 7; do echo "$1 $f $2"; done; done; for n in clown bluetang yellowtang parrot angel anthias; do for f in 0 2 4 6; do echo "$n $f 110"; done; done; for f in 0 2 4 6; do echo "octopus $f 220"; echo "jelly $f 200"; done; echo "clam 0 200"; } | xargs -P 2 -I{} bash -c 'L "{}"'
for f in 0 1 2 3 4 5 6 7; do echo "manta $f 320"; done | xargs -P 2 -I{} bash -c 'L "{}"'; L "clam 0 200"; echo ALLDONE
