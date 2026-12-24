#!/usr/bin/env python3
# 24.12.2026 Gregor: „kannst du irgendwie erkennen wo und wie Zäune und Hecken an den Grundstücksgrenzen verlaufen sollten?“ – vorher standen nur kurze Stücke (16 % der Grenzen).
# Schließt die Grenzen der Wohngrundstücke zu durchgehenden Zügen: Flurstücksgrenze für Flurstücksgrenze entscheidet, was dort steht (Hecke, wo das Luftbild eine zeigt; sonst Zaun).
# Quellen (© Bayerische Vermessungsverwaltung, CC BY 4.0), schon ausgewertet in zombies-addon/tools/luftbild/cache/bayern[/koenigsdorf]/auswertung: parzellen.json (Flurstücksgrenzen),
# grenzen_klassifiziert.json (gemessene Hecken/Mauern, Zaun-Vorschläge); dazu tn/shp/Nutzung (tatsächliche Nutzung: Wohnen, Straße, …).
# Aufruf: grenzen_schliessen.py geretsried|koenigsdorf [bild.png cx cz breite] → zombi3d-quellen/grenzen/<karte>.json { laeufe: [{ klasse, pts (UTM), hoehe, seite, sub }] } für tools/zaeune_bauen.mjs
import json, math, os, struct, sys, zlib
import numpy as np
from PIL import Image, ImageDraw

HEIM = os.path.expanduser('~/code/'); CACHE = HEIM + 'zombies-addon/tools/luftbild/cache/bayern/'
KARTE = sys.argv[1]; KOE = KARTE == 'koenigsdorf'
WELT = HEIM + 'zombi3d-addon/zombi3d/client/' + ('welt_koenigsdorf/' if KOE else 'welt/'); AUSW = CACHE + ('koenigsdorf/' if KOE else '') + 'auswertung/'
lies = lambda p: json.load(open(p, encoding='utf-8'))
meta = lies(WELT + 'meta.json'); ME, MN, XW, ZN, G = meta['mitteE'], meta['mitteN'], meta['xw'], meta['zn'], meta['groesse']
R = 0.5; N = int(G / R)
karte = lambda p: (p[0] - ME, MN - p[1])
pix = lambda p: ((p[0] - XW) / R, (p[1] - ZN) / R)
WOHN, STRASSE, GEWERBE = 1, 2, 3   # Nutzung im Raster, 0 = alles andere (Wiese, Wald, Wasser, …)

def nutzung():   # Shapefile ohne Zusatzpaket lesen: nur Flächen, die die Karte berühren
    b = open(CACHE + 'tn/shp/Nutzung.dbf', 'rb').read(); _, kopf, lang = struct.unpack('<IHH', b[4:12]); felder, o = [], 32
    while b[o] != 13: felder.append((b[o:o + 11].split(b'\0')[0].decode(), b[o + 16])); o += 32
    s = open(CACHE + 'tn/shp/Nutzung.shp', 'rb').read(); x = open(CACHE + 'tn/shp/Nutzung.shx', 'rb').read()
    bild = Image.new('L', (N, N)); d = ImageDraw.Draw(bild)
    for i, off in enumerate(np.frombuffer(x[100:], dtype='>i4').reshape(-1, 2)[:, 0] * 2):
        o = int(off) + 8
        if struct.unpack('<i', s[o:o + 4])[0] not in (5, 15, 25): continue
        a, c, e, f = struct.unpack('<4d', s[o + 4:o + 36])
        if e < ME + XW or a > ME + XW + G or f < MN - ZN - G or c > MN - ZN: continue
        q, rec = kopf + i * lang + 1, {}
        for name, l in felder: rec[name] = b[q:q + l].decode('utf8', 'replace').strip(); q += l
        art, bez = rec['nutzart'], rec['bez']
        w = WOHN if art == 'Wohnbaufläche' or art == 'Fläche gemischter Nutzung' else STRASSE if art in ('Straßenverkehr', 'Weg', 'Platz', 'Bahnverkehr') else GEWERBE if art.startswith(('Industrie', 'Fläche besonderer')) else 0
        if not w: continue
        teile, punkte = struct.unpack('<2i', s[o + 36:o + 44]); ab = list(struct.unpack('<%di' % teile, s[o + 44:o + 44 + 4 * teile])) + [punkte]
        pts = np.frombuffer(s[o + 44 + 4 * teile:o + 44 + 4 * teile + 16 * punkte], dtype='<f8').reshape(-1, 2)
        for k in range(teile):
            ring = pts[ab[k]:ab[k + 1]]; fl = np.sum(ring[:-1, 0] * ring[1:, 1] - ring[1:, 0] * ring[:-1, 1])
            d.polygon([pix(karte(p)) for p in ring], fill=w if fl < 0 else 0)   # Shapefile: außen im Uhrzeigersinn, Löcher andersherum
    return np.array(bild)

def zufall(x, z, saat): return (zlib.crc32(b'%d:%d:%d' % (round(x * 2), round(z * 2), saat)) & 0xffffff) / 0x1000000

tn = nutzung(); grund = lies(WELT + 'haeuser_grund.json'); info = lies(WELT + 'haeuser_info.json')['haeuser']
def flaeche(r): return abs(sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r)))) / 2
# Häuserreihen (Umrisse berühren sich): ein Zaunstil je Reihe; Wohnblocks (große Grundfläche mit 3 und mehr Etagen) haben offene Grünflächen statt Gartenzäune
hausbild = Image.new('I', (N, N)); hd = ImageDraw.Draw(hausbild)
for i, r in enumerate(grund):
    if r and len(r) > 2: hd.polygon([pix(p) for p in r], fill=i + 1, outline=i + 1)
haus = np.array(hausbild)
# Wohnhäuser im 10-m-Raster für „nächstes Wohnhaus“
wg = {}
block = {i for i, h in enumerate(info) if h['kl'] == 'wohn' and grund[i] and h.get('etagen', 1) >= 3 and flaeche(grund[i]) >= 230}
for i, h in enumerate(info):
    if h['kl'] != 'wohn' or not grund[i]: continue
    for a, b in zip(grund[i], grund[i][1:] + grund[i][:1]):
        n = max(1, int(math.dist(a, b) / 1.5))
        for k in range(n):
            x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n; wg.setdefault((int(x // 10), int(z // 10)), []).append((x, z, i))
def naechstes(x, z, weit=26):
    best, bd = -1, weit
    for i in range(int((x - weit) // 10), int((x + weit) // 10) + 1):
        for j in range(int((z - weit) // 10), int((z + weit) // 10) + 1):
            for hx, hz, h in wg.get((i, j), ()):
                d = math.hypot(hx - x, hz - z)
                if d < bd: best, bd = h, d
    return best, bd

def an(feld, x, z):
    i, j = int((x - XW) / R), int((z - ZN) / R)
    return int(feld[j, i]) if 0 <= i < N and 0 <= j < N else 0

# gemessene Hecken und Mauern, Zaun-Vorschläge: Punkte alle 0,4 m im 1-m-Raster
gemessen = {}; laeufe = lies(AUSW + 'grenzen_klassifiziert.json')['laeufe']
for nr, l in enumerate(laeufe):
    p = [karte(q) for q in l['pts']]
    for a, b in zip(p, p[1:]):
        n = max(1, math.ceil(math.dist(a, b) / 0.4))
        for k in range(n + 1): x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n; gemessen.setdefault((int(x // 1), int(z // 1)), []).append((x, z, nr))
benutzt = set()
def messung(x, z, weit=1.8):   # Heckenmitten liegen bis 1,5 m innerhalb der Grenze
    best, bd = None, weit
    for i in (-2, -1, 0, 1, 2):
        for j in (-2, -1, 0, 1, 2):
            for gx, gz, nr in gemessen.get((int(x // 1) + i, int(z // 1) + j), ()):
                d = math.hypot(gx - x, gz - z)
                if d < bd and (d < 0.8 or laeufe[nr]['klasse'] == 'hecke'): best, bd = nr, d
    return best

def abschnitte(p):   # an Ecken über 35° teilen: jede Seite eines Grundstücks entscheidet für sich
    aus, a = [], [p[0]]
    for i in range(1, len(p)):
        a.append(p[i])
        if i + 1 < len(p):
            w1, w2 = math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0])
            if abs((w2 - w1 + math.pi) % (2 * math.pi) - math.pi) > math.radians(35): aus.append(a); a = [p[i]]
    aus.append(a); return aus

belegt = np.zeros((N, N), bool); umfeld = np.zeros((N, N), bool)   # schon vergebene Grenze (Linien liegen im Plan teils doppelt)
aus, bilanz, leer = [], {}, []
def zaehle(k, m): bilanz[k] = bilanz.get(k, 0) + m
linien = [s for l in lies(AUSW + 'parzellen.json')['linien'] for s in abschnitte([karte(q) for q in l])]
# winzige geschlossene Ringe (Verkehrsinseln, Schriftreste im Plan) zählen nicht
winzig = lambda l: math.dist(l[0], l[-1]) < 1.5 and sum(math.dist(a, b) for a, b in zip(l, l[1:])) < 45
weg = {tuple(map(tuple, s)) for l in lies(AUSW + 'parzellen.json')['linien'] if winzig(l) for s in abschnitte([karte(q) for q in l])}
linien = [s for s in linien if tuple(map(tuple, s)) not in weg]
linien.sort(key=lambda s: -sum(math.dist(a, b) for a, b in zip(s, s[1:])))
ANTEIL = {'strasse': 0.95, 'nachbar': 0.93, 'hinten': 0.97}
for s in linien:
    pkt = []
    for a, b in zip(s, s[1:]):
        L = math.dist(a, b); n = max(1, math.ceil(L / 0.5)); u = ((b[0] - a[0]) / (L or 1), (b[1] - a[1]) / (L or 1))
        for k in range(n + (b is s[-1])): pkt.append((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, u))
    if not any(XW < x < XW + G and ZN < z < ZN + G for x, z, _ in pkt) or len(pkt) < 5: continue
    lang = len(pkt) * 0.5; stimmen = {}
    for x, z, u in pkt:
        l, r = an(tn, x - u[1] * 1.4, z + u[0] * 1.4), an(tn, x + u[1] * 1.4, z - u[0] * 1.4); c = tuple(sorted((l, r))); stimmen[c] = stimmen.get(c, 0) + 1
    seiten = max(stimmen, key=stimmen.get)
    lage = None if WOHN not in seiten else 'nachbar' if seiten == (WOHN, WOHN) else 'strasse' if STRASSE in seiten else 'hinten'
    mx, mz, _ = pkt[len(pkt) // 2]; h, hd_ = naechstes(mx, mz)
    m = [messung(x, z) for x, z, _ in pkt]; kl = [laeufe[i]['klasse'] if i is not None else None for i in m]
    frei = [an(haus, x, z) == 0 for x, z, _ in pkt]; nf = sum(frei) or 1
    hecke = sum(k == 'hecke' and f for k, f in zip(kl, frei)); hoehen = [laeufe[i]['hoehe'] for i in m if i is not None and laeufe[i]['klasse'] == 'hecke' and laeufe[i].get('hoehe')]
    hh = float(np.median(hoehen)) if hoehen else 1.5
    offen = lage is None or h < 0 or h in block   # Wohnblock, kein Haus in der Nähe, kein Wohngrundstück: nur was gemessen ist
    if offen: art = [k if k in ('hecke', 'mauer') else None for k in kl]
    elif hecke / nf >= 0.3: art = [k if k == 'mauer' else 'hecke' for k in kl]
    else:
        steht = zufall(mx, mz, 1) < ANTEIL[lage] or sum(k == 'zaun_vorschlag' for k in kl) / nf > 0.5; art = []
        for k in kl: art.append(k if k in ('hecke', 'mauer') else 'zaun' if steht else None)
    # einzelne Lücken und Stummel der Messung glätten: Hecken unter 3 m im Zaunzug werden Zaun, Löcher bis 2 m in einer Hecke schließen sich
    def glatt(wert, kurz, ersatz):
        i = 0
        while i < len(art):
            j = i
            while j < len(art) and art[j] == art[i]: j += 1
            if art[i] == wert and (j - i) * 0.5 < kurz and (i > 0 or j < len(art)):
                e = ersatz(art[i - 1] if i else None, art[j] if j < len(art) else None)
                for k in range(i, j): art[k] = e
            i = j
    glatt(None, 2.0, lambda a, b: a if a == b else None)
    if not offen and hecke / nf < 0.3 and not steht: glatt('hecke', 6.0, lambda a, b: None)   # offenes Grundstück: keine Heckenreste
    if not offen: glatt('hecke', 3.0, lambda a, b: 'zaun' if 'zaun' in (a, b) else 'hecke')
    # Doppelte Linien: schon belegte Strecke über 2 m auslassen
    i = 0
    while i < len(pkt):
        j = i; b0 = an(belegt, pkt[i][0], pkt[i][1])
        while j < len(pkt) and an(belegt, pkt[j][0], pkt[j][1]) == b0: j += 1
        if b0 and (j - i) * 0.5 > 2: art[i:j] = [None] * (j - i)
        i = j
    u = zufall(*(grund[h][0] if h >= 0 else (mx // 22, mz // 22)), 3)
    i = 0
    while i < len(pkt):
        j = i
        while j < len(pkt) and art[j] == art[i]: j += 1
        if art[i] and j - i >= 3:
            p = [pkt[k][:2] for k in range(i, min(j + 1, len(pkt)))]; k = art[i]   # bis zum ersten Punkt des Nachbarabschnitts: keine Fuge
            schlank = [p[0]]   # nur Knicke behalten
            for a in range(1, len(p) - 1):
                x0, z0 = schlank[-1]; dx, dz = p[a + 1][0] - x0, p[a + 1][1] - z0
                if abs((p[a][0] - x0) * dz - (p[a][1] - z0) * dx) / (math.hypot(dx, dz) or 1) > 0.05: schlank.append(p[a])
            schlank.append(p[-1]); hoehe = hh if k == 'hecke' else 1.4 if k == 'mauer' else 1.1 if lage == 'strasse' else 1.2
            aus.append(dict(klasse=k, pts=[[round(x + ME, 2), round(MN - z, 2)] for x, z in schlank], hoehe=round(hoehe, 2), seite=lage or 'sonst', haus=int(h), u=round(u, 4)))
            zaehle(k + ' ' + (lage or 'sonst'), (j - i) * 0.5)
        elif not art[i] and frei[i]: leer.append(([pkt[k][:2] for k in range(i, j)], 'lage' if lage is None else 'fern' if h < 0 else 'block' if h in block else 'doppelt' if an(belegt, *pkt[(i + j) // 2][:2]) else 'zufall'))
        if not art[i] and lage and frei[i]: zaehle('offen ' + ('block' if h in block else lage), (j - i) * 0.5)
        i = j
    for (x, z, _), k in zip(pkt[2:-2], art[2:-2]):
        if k and XW + 3 < x < XW + G - 3 and ZN + 3 < z < ZN + G - 3: a, b = int((x - XW) / R), int((z - ZN) / R); belegt[max(0, b - 1):b + 2, max(0, a - 1):a + 2] = True; umfeld[max(0, b - 5):b + 6, max(0, a - 5):a + 6] = True
# gemessene Hecken/Mauern abseits der Flurstückslinien (Grenze Wohnen/Straße ohne Linie im Plan)
for l in laeufe:
    if l['klasse'] == 'zaun_vorschlag': continue
    p = [karte(q) for q in l['pts']]; fremd = [q for q in p if not an(umfeld, *q)]
    if len(fremd) < len(p) * 0.7 or sum(math.dist(a, b) for a, b in zip(p, p[1:])) < 4: continue
    aus.append(dict(klasse=l['klasse'], pts=l['pts'], hoehe=l.get('hoehe', 1.4), seite=l['seite'], haus=-1, u=0.5)); zaehle(l['klasse'] + ' ohne Linie', l['laenge'])
ziel = HEIM + f'zombi3d-quellen/grenzen/{KARTE}.json'; json.dump(dict(info='tools/grenzen_schliessen.py; Geodaten © Bayerische Vermessungsverwaltung, CC BY 4.0', laeufe=aus), open(ziel, 'w'))
print(KARTE, len(aus), 'Läufe,', len(block), 'Wohnblocks von', sum(h['kl'] == 'wohn' for h in info), '→', ziel)
for k, v in sorted(bilanz.items(), key=lambda e: -e[1]): print(f'  {k:22s} {v / 1000:6.2f} km')

if len(sys.argv) > 5:   # Lageplan zum Ansehen: Häuser grau, Flurstücke rot, Hecke grün, Zaun blau, Mauer schwarz
    cx, cz, b = map(float, sys.argv[3:6]); F = 1400 / b; bild = Image.new('RGB', (1400, 1000), (236, 236, 228)); d = ImageDraw.Draw(bild); t = lambda q: ((q[0] - cx) * F + 700, (q[1] - cz) * F + 500)
    for st in lies(WELT + 'strassen.json')['strassen']:
        q = [t(st['p'][i:i + 2]) for i in range(0, len(st['p']), 2)]; d.line(q, fill=(212, 210, 205), width=max(1, int((st.get('b') or 2) * F)))
    for i, r_ in enumerate(grund):
        if r_ and abs(r_[0][0] - cx) < b and abs(r_[0][1] - cz) < b: d.polygon([t(q) for q in r_], fill=(150, 140, 170) if i in block else (176, 168, 160) if info[i]['kl'] == 'wohn' else (205, 200, 190), outline=(110, 100, 90))
    for l in linien: d.line([t(q) for q in l], fill=(220, 120, 120), width=1)
    for q, g in leer: d.line([t(x) for x in q], fill=dict(lage=(250, 160, 160), fern=(255, 140, 0), block=(170, 120, 220), doppelt=(0, 200, 200), zufall=(255, 0, 0))[g], width=3)
    for l in aus: d.line([t(karte(q)) for q in l['pts']], fill={'hecke': (30, 130, 40), 'zaun': (40, 70, 210), 'mauer': (0, 0, 0)}[l['klasse']], width=6 if l['klasse'] == 'hecke' else 3)
    bild.save(sys.argv[2])
