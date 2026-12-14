#!/usr/bin/env python3
"""Echte Wandfarben aus Street-View-Sichtungen (zombi3d-quellen/laeden/farben_*.txt, Zeilen „ID|Adresse|R,G,B|Material|Dach|sicher“) → gemeinsam/hausfarben.mjs.
Nur Zeilen mit sicher = ja. Material: putz, klinker (ganze Fassade), holz-oben (Holzverschalung ab dem Obergeschoss), blech/glas (wie Putz in der Farbe). 13.12.2026"""
import glob, json, os, re, sys
HIER = os.path.dirname(os.path.abspath(__file__))
QUELLE = sys.argv[1:] or sorted(glob.glob(os.path.expanduser('~/code/zombi3d-quellen/laeden/farben_*.txt')))
aus = {}
for datei in QUELLE:
    for z in open(datei, encoding='utf-8'):
        t = [s.strip() for s in z.split('|')]
        if len(t) < 6 or not t[0].startswith('DEBY_') and not t[0].isdigit(): continue
        if not t[5].lower().startswith('ja'): continue
        m = re.findall(r'\d+', t[2])
        if len(m) < 3: continue
        r, g, b = (max(0, min(255, int(v))) for v in m[:3]); mat = t[3].lower()
        flags = (1 if 'holz' in mat else 0) | (2 if 'klinker' in mat else 0)
        aus[t[0] if t[0].startswith('DEBY_') else 'DEBY_LOD2_' + t[0]] = [r, g, b, flags, t[1]]
zeilen = [f"  {k}: [{v[0]}, {v[1]}, {v[2]}, {v[3]}],   // {v[4]}" for k, v in sorted(aus.items(), key=lambda q: q[1][4])]
open(os.path.join(HIER, '..', 'zombi3d', 'gemeinsam', 'hausfarben.mjs'), 'w', encoding='utf-8').write(
    "// 13.12. Gregor: „mach die Außenfassaden und Farben“ – echte Wandfarben nach Street View (Sichtung je Adresse, nur sichere), erzeugt mit tools/hausfarben_vorbereiten.py.\n"
    "// Haus-ID → [r, g, b, flags] (flags 1 = Holzverschalung oben, 2 = Klinker). Eingebunden in gemeinsam/sonderhaeuser.mjs. Hausnummern-Zuordnung über OSM (© OpenStreetMap-Mitwirkende, ODbL).\n"
    "export const HAUSFARBEN = {\n" + '\n'.join(zeilen) + "\n};\n")
print(len(aus), 'Häuser')
