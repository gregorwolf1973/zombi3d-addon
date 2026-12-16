#!/bin/bash
# _probe.sh <vorsilbe> <orte> <zeiten> <spalten> [weitere Parameter] – Ultra-Bilder aufnehmen und als Übersicht ablegen (/tmp-Ordner in AUS)
cd "$(dirname "$0")/.."; V=$1; O=$2; Z=$3; S=$4; P=$5; D=~/Downloads/zombi3d-bilder/grafik
ORTE=$O ZEITEN=$Z PARAM="&qualitaet=ultra$P" STUFEN=ultra OHNEHUD=1 NURBILD=1 systemd-run --user --scope -q -p MemoryMax=8G -p MemorySwapMax=0 timeout 400 node tools/grafik_bild.mjs $D $V | grep -E "SEITE|FEHLER|ERROR|THREE" | cut -c1-900
cd $D; tools=~/code/zombi3d-grafik/tools; B=(); for o in ${O//,/ }; do for z in ${Z//,/ }; do B+=(${V}_${o}_${z/:/}_ultra.png); done; done; bash $tools/_uebersicht.sh "$AUS/$V.png" $S 1200 "${B[@]}"
