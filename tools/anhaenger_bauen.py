#!/usr/bin/env python3
"""13.12.2026 (Gregor): Planenanhänger an den Straßen. Wählt hinter geparkten Autos (behaelter.json „autos“) freie Plätze und schreibt
zombi3d/gemeinsam/anhaenger_daten.mjs (feste Liste, Server UND Client gleich). Angehängt: Deichsel am Heck des Autos; einzeln: 1,5 m Abstand.
Frei heißt: kein Haus, Baum, Zaun, anderes Auto, keine Baustelle (gemeinsam/baustelle_daten.mjs) und kein Bus im Umriss. Deterministisch.
Aufruf: python3 tools/anhaenger_bauen.py"""
import json, math, os, re

HIER = os.path.dirname(os.path.abspath(__file__))
WELT = os.path.join(HIER, '..', 'zombi3d', 'client', 'welt')
ZIEL = os.path.join(HIER, '..', 'zombi3d', 'gemeinsam', 'anhaenger_daten.mjs')
ANZAHL, ANGEHAENGT, ABSTAND = 25, 15, 55.0           # Stück, davon am Auto, Mindestabstand zueinander (m)
L, B = 3.5, 1.75                                       # Anhänger samt Deichsel (gemeinsam/fahrzeuge.mjs anh_*)
ZIVIL = {'opel', 'limousine', 'passat', 'octavia', 'golf'}
LAENGE = {'opel': 4.4, 'limousine': 4.47, 'passat': 4.77, 'octavia': 4.69, 'golf': 4.15, 'sprinter': 5.93, 'bus': 12.0}
FARBEN = ['anh_grau', 'anh_blau', 'anh_gruen', 'anh_grau', 'anh_rot', 'anh_blau']

lies = lambda n: json.load(open(os.path.join(WELT, n)))
meta, bh, grund, baeume, zaeune = lies('meta.json'), lies('behaelter.json'), lies('haeuser_grund.json'), lies('baeume.json'), lies('zaeune.json')
autos = bh['autos']
halb = meta['groesse'] / 2
ringe = [r[0] if r and isinstance(r[0][0], list) else r for r in grund]
bs = open(os.path.join(HIER, '..', 'zombi3d', 'gemeinsam', 'baustelle_daten.mjs')).read()
bs_ringe = [json.loads(m) for m in re.findall(r'"ring":\s*(\[\[.*?\]\])', bs)]

def drin(ring, x, z):
    d = False; j = len(ring) - 1
    for i in range(len(ring)):
        xi, zi = ring[i][:2]; xj, zj = ring[j][:2]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi: d = not d
        j = i
    return d

def ecken(x, z, w, l, b):
    ux, uz = math.sin(w), math.cos(w); qx, qz = uz, -ux
    return [(x + ux * l / 2 * s + qx * b / 2 * t, z + uz * l / 2 * s + qz * b / 2 * t) for s, t in ((1, 1), (1, -1), (-1, -1), (-1, 1))]

def proben(x, z, w):   # Punkte im Umriss (Rand + Mitte), 0,3 m Saum
    ux, uz = math.sin(w), math.cos(w); qx, qz = uz, -ux
    return [(x + ux * a + qx * c, z + uz * a + qz * c) for a in (-L / 2 - 0.3, -L / 4, 0, L / 4, L / 2 + 0.3) for c in (-B / 2 - 0.3, 0, B / 2 + 0.3)]

def seg_abstand(px, pz, s):
    x0, z0, x1, z1 = s[2], s[3], s[4], s[5]; dx, dz = x1 - x0, z1 - z0; l2 = dx * dx + dz * dz or 1e-9
    t = max(0, min(1, ((px - x0) * dx + (pz - z0) * dz) / l2)); return math.hypot(x0 + dx * t - px, z0 + dz * t - pz)

def auto_drin(a, px, pz):
    l = LAENGE.get(a.get('art'), 4.8) + 0.4; ux, uz = math.sin(a['w']), math.cos(a['w'])
    dx, dz = px - a['x'], pz - a['z']; return abs(dx * ux + dz * uz) < l / 2 and abs(dx * uz - dz * ux) < 2.4 / 2 + 0.2

nah = lambda x, z, r, liste: [e for e in liste if abs(e[0] - x) < r and abs(e[1] - z) < r]
def frei(x, z, w, ohne):
    if abs(x) > halb - 30 or abs(z) > halb - 30: return False
    pr = proben(x, z, w)
    for r in ringe:
        if any(abs(p[0] - r[0][0]) < 80 and abs(p[1] - r[0][1]) < 80 for p in pr[:1]) and any(drin(r, *p) for p in pr): return False
    for r in bs_ringe:
        if any(drin(r, *p) for p in pr): return False
    for t in nah(x, z, 6, baeume):
        if any(math.hypot(p[0] - t[0], p[1] - t[1]) < 1.0 for p in pr): return False
    for s in zaeune['l']:
        if abs(s[2] - x) < 8 and abs(s[3] - z) < 8 and any(seg_abstand(p[0], p[1], s) < 0.3 for p in pr): return False
    for k, a in enumerate(autos):
        if k != ohne and abs(a['x'] - x) < 10 and abs(a['z'] - z) < 10 and any(auto_drin(a, *p) for p in pr): return False
    return True

def hash01(i, s):
    h = (i * 2654435761 + s * 40503) & 0xffffffff; h ^= h >> 15; h = (h * 2246822519) & 0xffffffff; h ^= h >> 13; return h / 4294967296

kand = sorted((k for k, a in enumerate(autos) if a.get('art') in ZIVIL), key=lambda k: hash01(k, 7))
liste = []
for k in kand:
    if len(liste) >= ANZAHL: break
    a = autos[k]; ux, uz = math.sin(a['w']), math.cos(a['w'])
    dran = sum(1 for e in liste if e['dran']) < ANGEHAENGT and hash01(k, 3) < 0.7
    hinten = LAENGE[a['art']] / 2 + (0.15 if dran else 1.5) + L / 2
    x, z = a['x'] - ux * hinten, a['z'] - uz * hinten
    if any(math.hypot(x - e['x'], z - e['z']) < ABSTAND for e in liste): continue
    if not frei(x, z, a['w'], k): continue
    w = a['w'] if dran else a['w'] + (hash01(k, 5) - 0.5) * 0.12   # einzeln: leicht schräg abgestellt
    liste.append({'x': round(x, 2), 'z': round(z, 2), 'w': round(w, 4), 'art': FARBEN[len(liste) % len(FARBEN)], 'dran': dran, 'auto': k})

text = ('// 13.12.2026 Planenanhänger an den Straßen – erzeugt von tools/anhaenger_bauen.py, NICHT von Hand ändern. Felder: Mitte x, z; w = Richtung der Deichsel\n'
        '// (wie Autos: vorn = (sin w, cos w)); art = Modell (Planenfarbe); dran = am Auto `auto` (Index in behaelter.json) angehängt.\n'
        'export const ANHAENGER = [\n' + ''.join(f'  {json.dumps(e, separators=(", ", ": "))},\n' for e in liste) + '];\n')
open(ZIEL, 'w').write(text)
print(len(liste), 'Anhänger, davon angehängt', sum(e['dran'] for e in liste), '→', ZIEL)
