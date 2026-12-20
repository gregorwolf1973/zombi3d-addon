#!/usr/bin/env python3
# 20.12. Gregor: „Die Farne sind viel zu groß in Königsdorf und sehen unnatürlich aus.“ – in welt_koenigsdorf/pflanzen.json die Farne (Fern_1)
# auf 55 % verkleinern (Höhe dann rund 0,4–0,8 m), je Farn etwas gestreut; auf freier Fläche (über 12 m vom nächsten Baum) bleiben nur 25 % stehen,
# Farne wachsen im Halbschatten. Einmalig; die Datei merkt sich das über den Schlüssel "farne".
import json, math, os, random
W = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'zombi3d', 'client', 'welt_koenigsdorf')
P = json.load(open(f'{W}/pflanzen.json')); B = json.load(open(f'{W}/baeume.json'))
if P.get('farne') == 1: raise SystemExit('schon angepasst')
fi = P['arten'].index('Fern_1'); Z = 12
zellen = {}
for b in B: zellen.setdefault((int(b[0] // Z), int(b[1] // Z)), []).append(b)
def nah(x, z):
    i, j = int(x // Z), int(z // Z)
    return any(math.hypot(b[0] - x, b[1] - z) < Z for a in (i - 1, i, i + 1) for c in (j - 1, j, j + 1) for b in zellen.get((a, c), []))
rnd = random.Random(342); vorher = sum(1 for e in P['p'] if e[2] == fi); aus = []
for e in P['p']:
    if e[2] == fi:
        if not nah(e[0], e[1]) and rnd.random() > 0.25: continue
        e = list(e); e[3] = round(e[3] * 0.55 * rnd.uniform(0.8, 1.15), 2)
    aus.append(e)
P['p'] = aus; P['farne'] = 1
json.dump(P, open(f'{W}/pflanzen.json', 'w'), separators=(',', ':'))
print('Farne', vorher, '→', sum(1 for e in aus if e[2] == fi))
