#!/usr/bin/env python3
# 13.12.2026 Industriegleis Geretsried (rostig, stillgelegt) aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL 1.0) → Eintrag „gleise“ in
# zombi3d/client/welt/ausstattung.json: Linien [x0, z0, x1, z1, …] in Spielkoordinaten (UTM32 wie tools/haeuser.py). Die Karte aus dem 2D-Spiel kennt
# das Gleis nicht (nur 300 m Bett ganz im Westen aus dem Basis-DLM). Bahnübergänge, Schilder (201/151) und flache Schienen in der Fahrbahn rechnet
# gemeinsam/strassenausstattung.mjs aus den Schnittpunkten mit den Straßen; gezeichnet von client/gleise.mjs.
# Aufruf: python3 tools/gleise_bauen.py [overpass.json]   (Abfrage: way["railway"~"^(rail|disused|abandoned)$"] im Weltausschnitt, out geom)
import json, math, os, sys

WURZEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
WELT = os.path.join(WURZEL, 'zombi3d/client/welt')
ROH = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/code/zombi3d-quellen/lorenzareal/osm_gleise_welt.json')


def utm32(lat, lon):   # wie tools/solar_bauen.py
    a = 6378137.0; f = 1 / 298.257222101; k0 = 0.9996; e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    phi = math.radians(lat); lam = math.radians(lon) - math.radians(9)
    N = a / math.sqrt(1 - e2 * math.sin(phi) ** 2); T = math.tan(phi) ** 2; C = ep2 * math.cos(phi) ** 2; A = lam * math.cos(phi)
    e4 = e2 * e2; e6 = e4 * e2
    M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi)
             + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi) - (35 * e6 / 3072) * math.sin(6 * phi))
    E = 500000 + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120)
    Nn = k0 * (M + N * math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    return E, Nn


meta = json.load(open(os.path.join(WELT, 'meta.json')))
X0, Z0, G, RAND = meta['xw'], meta['zn'], meta['groesse'], 30


def spiel(p):
    E, N = utm32(p['lat'], p['lon']); return (round(E - meta['mitteE'], 2), round(-(N - meta['mitteN']), 2))


drin = lambda q: X0 - RAND <= q[0] <= X0 + G + RAND and Z0 - RAND <= q[1] <= Z0 + G + RAND
wege = []
for e in json.load(open(ROH))['elements']:
    if e['type'] != 'way' or e.get('tags', {}).get('railway') not in ('rail', 'disused', 'abandoned'): continue
    P = [spiel(p) for p in e['geometry']]
    stueck = []   # in Stücke innerhalb des (erweiterten) Ausschnitts teilen, je einen Punkt außerhalb dazunehmen
    for i, q in enumerate(P):
        if drin(q) or (i + 1 < len(P) and drin(P[i + 1])) or (i > 0 and drin(P[i - 1])): stueck.append(q)
        elif stueck: wege.append(stueck); stueck = []
    if len(stueck) >= 2: wege.append(stueck)
wege = [w for w in wege if len(w) >= 2]

# Wege an Knoten mit genau zwei Enden verbinden (glatte Bögen über die OSM-Teilung hinweg)
def schluessel(q): return (round(q[0], 1), round(q[1], 1))
while True:
    enden = {}
    for i, w in enumerate(wege):
        for k in (0, -1): enden.setdefault(schluessel(w[k]), []).append((i, k))
    paar = next(((v[0], v[1]) for v in enden.values() if len(v) == 2 and v[0][0] != v[1][0]), None)
    if not paar: break
    (i, ki), (j, kj) = paar
    a = wege[i] if ki == -1 else wege[i][::-1]; b = wege[j] if kj == 0 else wege[j][::-1]
    wege[i] = a + b[1:]; del wege[j]

aus_pfad = os.path.join(WELT, 'ausstattung.json')
aus = json.load(open(aus_pfad))
aus['gleise'] = [[v for q in w for v in q] for w in wege]
q = aus.get('quelle', '')
if 'Gleise' not in q: aus['quelle'] = q + '; Gleise: OpenStreetMap (ODbL 1.0)'
json.dump(aus, open(aus_pfad, 'w'), ensure_ascii=False, separators=(',', ':'))
laenge = sum(math.dist(w[i], w[i + 1]) for w in wege for i in range(len(w) - 1))
print('gleise:', len(wege), 'Linien,', round(laenge), 'm')
