#!/bin/bash
# _uebersicht.sh ziel.png spalten breite bild1 bild2 …
F=~/code/zombi3d-quellen/werkzeug/ffmpeg/ffmpeg; Z=$1; S=$2; B=$3; shift 3; n=$#; A=(); L=""; V=""; H=$((B*9/16)); i=0
for b in "$@"; do A+=(-i "$b"); V+="[$i:v]scale=$B:$H[v$i];"; L+="$([ $i -gt 0 ] && echo '|')$((i%S*B))_$((i/S*H))"; i=$((i+1)); done
K=""; for ((j=0;j<n;j++)); do K+="[v$j]"; done
"$F" -y -loglevel error "${A[@]}" -filter_complex "$V${K}xstack=inputs=$n:layout=$L" -frames:v 1 "$Z"
