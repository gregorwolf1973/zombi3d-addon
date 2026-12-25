#!/usr/bin/env python3
"""Bodendaten der 3D-Welt: Untergrund-Raster (1 m) und Straßenlinien/Laternen/Zebrastreifen.
Aufruf:  PYTHONPATH=<Ordner mit Pillow> python3 tools/boden_vorbereiten.py [Weltordner] [--pruefbild=<datei.png>]
Quellen (lokal, nichts wird geladen):
  Karte des 2D-Spiels (Umgebungsvariable ZOMBI3D_KARTE2D): Straßen, Flächen, Laternen, Zebrastreifen –
    © OpenStreetMap-Mitwirkende (ODbL 1.0); Breiten/Gehwege/Laternen mit © Bayerische Vermessungsverwaltung (CC BY 4.0)
  Weltdaten (Weltordner): meta.json (Lage in UTM32), luftbild_*.jpg (Farben), haeuser_grund.json (Grundrisse), baeume.json
Ergebnis (Weltkoordinaten x = Ost, z = Süd, Meter): boden.bin (n x n Bytes, Zeile 0 = Nord), strassen.json (mit Straßennamen, Parkplätzen, Orten).
Namen: nur Straßennamen aus der Freigabeliste STRASSEN_NAMEN (alles andere bleibt namenlos). Keine Hausnummern, keine Namen von Personen oder Betrieben:
markante Gebäude werden nur als Art und Lage übernommen (Feld `orte`), das Spiel erfindet die Beschriftung selbst (gemeinsam/orte.mjs)."""
import json, math, os, sys
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tn_lesen

HIER = os.path.dirname(os.path.abspath(__file__))
arg = [a for a in sys.argv[1:] if not a.startswith('--')]
WELT = arg[0] if arg else os.environ.get('ZOMBI3D_WELT', os.path.join(HIER, '..', 'zombi3d', 'client', 'welt'))
KARTE = os.environ.get('ZOMBI3D_KARTE2D', os.path.expanduser('~/code/zombies-addon/zombies/client/karten/geretsried2.json'))
CACHE = os.environ.get('ZOMBI3D_QUELLDATEN', os.path.expanduser('~/code/zombies-addon/tools/luftbild/cache'))
OSM_ROH = os.environ.get('ZOMBI3D_OSM_ORTE', os.path.expanduser('~/code/zombi3d-quellen/kartenwahl/osm_roh/osm.json'))   # Mittelpunkte von Läden, Tankstellen usw. (© OpenStreetMap-Mitwirkende, ODbL)
PRUEF = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--pruefbild=')), None)
meta = json.load(open(f'{WELT}/meta.json'))
GR, HALB = meta['groesse'], meta['groesse'] / 2
XW = meta.get('xw', -HALB); ZN = meta.get('zn', -HALB); XE, ZS = XW + GR, ZN + GR   # Rahmen der Karte (seit 0.37.0 nicht mehr um den Ursprung zentriert)
N = int(GR)                      # 1 m je Zelle
GRAS, ASPHALT, SCHOTTER, WALD, HOLZ, BETON = range(6)   # wie gemeinsam/boden.mjs

def utm32(lat, lon):             # WGS84 -> UTM32N (EPSG:25832)
    a = 6378137.0; f = 1 / 298.257222101; k0 = 0.9996; e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    phi = math.radians(lat); lam = math.radians(lon - 9)
    nn = a / math.sqrt(1 - e2 * math.sin(phi) ** 2); T = math.tan(phi) ** 2; C = ep2 * math.cos(phi) ** 2; A = lam * math.cos(phi)
    e4 = e2 * e2; e6 = e4 * e2
    M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi)
             + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi) - (35 * e6 / 3072) * math.sin(6 * phi))
    x = k0 * nn * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
    y = k0 * (M + nn * math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    return x, y

K = json.load(open(KARTE))
sued, west, nord, ost = K['bbox']; MPK = K['meterProKachel']; B, H = K['breite'], K['hoehe']
PXK = 32.0                       # Spielpixel je Kachel (8 px/m, 4 m)
def utm_kachel(tx, ty):
    return utm32(nord - ty * MPK / 110540, west + tx * MPK / (111320 * math.cos(math.radians((sued + nord) / 2))))
_o, _x, _y = utm_kachel(0, 0), utm_kachel(B, 0), utm_kachel(0, H)
AX = ((_x[0] - _o[0]) / B, (_y[0] - _o[0]) / H); AY = ((_x[1] - _o[1]) / B, (_y[1] - _o[1]) / H)
def welt(tx, ty):                # Kachel der 2D-Karte -> Welt (x Ost, z Süd)
    e = _o[0] + AX[0] * tx + AX[1] * ty; n = _o[1] + AY[0] * tx + AY[1] * ty
    return e - meta['mitteE'], -(n - meta['mitteN'])
def richtung(dx, dy):
    x = AX[0] * dx + AX[1] * dy; z = -(AY[0] * dx + AY[1] * dy); l = math.hypot(x, z) or 1
    return x / l, z / l
def punkte(flach, teiler=1.0): return [welt(flach[i] / teiler, flach[i + 1] / teiler) for i in range(0, len(flach) - 1, 2)]
def zahl(v, ersatz):
    try: return float(str(v).split()[0].replace(',', '.'))
    except (TypeError, ValueError, IndexError): return ersatz

# ---------- Straßen ----------
# Nur diese Straßennamen kommen ins Spiel (neue Welt: Liste bewusst ergänzen)
STRASSEN_NAMEN = {'Böhmerwaldstraße', 'Dompfaffenweg', 'Elbestraße', 'Geltinger Weg', 'Johannisplatz', 'Meisenweg', 'Rabenweg', 'Rotkehlchenweg',
                  'Schlesische Straße', 'Siebenbürger Straße', 'Sperlingstraße', 'Starleiten',
                  'Egerlandstraße', 'Blumenstraße'}   # 0.37.0: die beiden größeren Sammelstraßen (tertiary) der größeren Karte dazu
VORGABE = {'primary': 7.5, 'secondary': 6.5, 'tertiary': 6.0, 'residential': 5.0, 'unclassified': 5.0, 'living_street': 4.5, 'service': 3.5,
           'pedestrian': 4.0, 'cycleway': 2.0, 'footway': 1.6, 'path': 1.4, 'track': 2.6}
BELAG = {'footway': BETON, 'pedestrian': BETON, 'path': SCHOTTER, 'track': SCHOTTER, 'rail': SCHOTTER}   # alles andere Asphalt
strassen = []
for s in K['strassen']:
    t = s['t']; b = zahl(s.get('breite'), VORGABE.get(t, 3.0))
    if not 0.8 <= b <= 20: b = VORGABE.get(t, 3.0)
    strassen.append({'t': t, 'b': round(b, 1), 'gl': zahl(s.get('gl'), 0), 'gr': zahl(s.get('gr'), 0), 'p': punkte(s['p']), 'n': s.get('n') if s.get('n') in STRASSEN_NAMEN else None})


# ---------- Ergänzung außerhalb der 2D-Karte (0.37.0) ----------
# Die Karte des 2D-Spiels deckt den Ausschnitt nicht ganz ab (im Osten fehlen rund 220 m). Dort kommen Straßen, Wege, Gleise aus dem Basis-DLM und Flächen
# (Wald, Parkplätze, Sport, Gewässer) aus der ALKIS-Nutzung (beides © Bayerische Vermessungsverwaltung, CC BY 4.0, lokaler Cache). Innerhalb der 2D-Karte bleibt alles wie bisher.
def welt_en(E, N): return (E - meta['mitteE'], -(N - meta['mitteN']))
POLY2D = [welt(0, 0), welt(B, 0), welt(B, H), welt(0, H)]
def im_poly(p, poly):
    d = False; j = len(poly) - 1
    for i in range(len(poly)):
        (xi, zi), (xj, zj) = poly[i], poly[j]
        if (zi > p[1]) != (zj > p[1]) and p[0] < (xj - xi) * (p[1] - zi) / (zj - zi) + xi: d = not d
        j = i
    return d
def aussen(p): return not im_poly(p, POLY2D)
def stuecke_aussen(pts):      # Teile eines Linienzugs, deren Strecken außerhalb der 2D-Karte liegen (mit einem Punkt Überlapp)
    aus, lauf = [], []
    for a, b in zip(pts, pts[1:]):
        if aussen(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)):
            if not lauf: lauf = [a]
            lauf.append(b)
        elif lauf: aus.append(lauf); lauf = []
    if lauf: aus.append(lauf)
    return [l for l in aus if len(l) >= 2]
ERG_FLAECHEN = []             # {a, p (Welt)} – zusätzlich zu den Flächen der 2D-Karte
ERG_WASSER = []               # Gewässerflächen und -linien (für die Karte)
n_erg = {'strassen': 0, 'flaechen': 0, 'gleis': 0}
def dlm_strasse(t, b, p):
    for st in stuecke_aussen([welt_en(*q) for q in p]):
        strassen.append({'t': t, 'b': b, 'gl': 0, 'gr': 0, 'p': st, 'n': None}); n_erg['strassen'] += 1
for o in tn_lesen.dlm_linien(CACHE, 'AX_Strassenachse'):
    bv = o.get('besondereVerkehrsbedeutung', ''); t = 'primary' if bv == '1000' else 'tertiary' if bv == '2001' else 'residential'
    b = zahl(o.get('breiteDerFahrbahn'), VORGABE[t]); dlm_strasse(t, b if 2.5 <= b <= 16 else VORGABE[t], o['p'])
for o in tn_lesen.dlm_linien(CACHE, 'AX_Fahrbahnachse'): dlm_strasse('secondary', zahl(o.get('breiteDerFahrbahn'), 7.0), o['p'])
for o in tn_lesen.dlm_linien(CACHE, 'AX_Fahrwegachse'): dlm_strasse('track' if o.get('befestigung') == '2000' else 'service', 3.5 if o.get('befestigung') != '2000' else 2.6, o['p'])
for o in tn_lesen.dlm_linien(CACHE, 'AX_WegPfadSteig'): dlm_strasse('path' if o.get('art') == '1103' else 'footway', 1.6, o['p'])
for o in tn_lesen.dlm_linien(CACHE, 'AX_Gleis'):          # Bahn: Schotterbett (die Gleise zeichnet das Luftbild; im gezeichneten Boden nur das Bett)
    for st in stuecke_aussen([welt_en(*q) for q in o['p']]): strassen.append({'t': 'rail', 'b': 3.2, 'gl': 0, 'gr': 0, 'p': st, 'n': None}); n_erg['gleis'] += 1
for o in tn_lesen.dlm_linien(CACHE, 'AX_Gewaesserachse'):
    for st in stuecke_aussen([welt_en(*q) for q in o['p']]): ERG_WASSER.append({'linie': [[round(v, 1) for q in st for v in q]], 'b': zahl(o.get('breiteDesGewaessers'), 3)})
TN_ART = {'Wald': 'wald', 'Gehölz': 'wald', 'Landwirtschaft': 'acker', 'Unland/Vegetationslose Fläche': None}
for f in tn_lesen.tn_flaechen(CACHE, meta['e0'] - 60, meta['n0'] - 60, meta['e0'] + GR + 60, meta['n0'] + GR + 60):
    art = TN_ART.get(f['nutzart'], 'x')
    if f['nutzart'].startswith('Sport') : art = 'spielplatz' if 'Spielplatz' in f['bez'] else 'sport' if 'Sportanlage' in f['bez'] else 'gruen'
    elif f['nutzart'] == 'Platz' and f['bez'] == 'Parkplatz': art = 'parkplatz'
    elif f['nutzart'] == 'Platz' and f['bez'] == 'Tankstelle': art = 'tankplatz'   # 25.12. Kertsch: Asphalt ohne Parkreihen
    elif f['bez'] == 'Röhricht': art = 'roehricht'
    elif f['nutzart'] == 'Landwirtschaft' and f['bez'] == 'Grünland': art = 'gruen'
    elif f['nutzart'] in ('Fließgewässer', 'Stehendes Gewässer'):
        for r in f['ringe']:
            q = [welt_en(*c) for c in r]
            if aussen((sum(c[0] for c in q) / len(q), sum(c[1] for c in q) / len(q))): ERG_WASSER.append({'flaeche': [round(v, 1) for c in q for v in c]})
        continue
    if art in ('x', None): continue
    for r in f['ringe']:
        q = [welt_en(*c) for c in r]
        if len(q) > 3 and aussen((sum(c[0] for c in q) / len(q), sum(c[1] for c in q) / len(q))): ERG_FLAECHEN.append({'a': art, 'p': q}); n_erg['flaechen'] += 1
print('Ergänzung außerhalb der 2D-Karte:', n_erg, 'Gewässer', len(ERG_WASSER))
FLAECHEN = [{'a': f['a'], 'p': punkte(f['p'])} for f in K['flaechen']] + ERG_FLAECHEN

RAND = 8
def drin(p): return XW - RAND <= p[0] <= XE + RAND and ZN - RAND <= p[1] <= ZS + RAND
def innen_karte(p, r=0): return XW + r <= p[0] <= XE - r and ZN + r <= p[1] <= ZS - r
def abschnitte(p):               # Linienzug auf die Welt zuschneiden (Strecken, die den Ausschnitt berühren)
    aus, lauf = [], []
    for a, b in zip(p, p[1:]):
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) // 2))
        if any(drin((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) for i in range(n + 1)):
            if not lauf: lauf = [a]
            lauf.append(b)
        elif lauf: aus.append(lauf); lauf = []
    if lauf: aus.append(lauf)
    return aus

# ---------- Grundfarbe aus dem Luftbild ----------
KA = meta['kachel']; NK = int(round(GR / KA)); MOS = Image.new('RGB', (N, N))
for i in range(NK):
    for j in range(NK):          # j = 0 südliche Reihe
        im = Image.open(f'{WELT}/luftbild_{i}_{j}.jpg').convert('RGB').resize((int(KA), int(KA)), Image.BOX)
        MOS.paste(im, (int(i * KA), int(GR - (j + 1) * KA)))
mp = MOS.load()
def farbklasse(r, g, b):
    hell = (r + g + b) / 3; mx, mn = max(r, g, b), min(r, g, b); satt = (mx - mn) / mx if mx else 0
    if g >= r + 3 and g >= b - 6 and satt > 0.08: return GRAS
    if hell < 62: return None                                   # Schatten: Nachbarn entscheiden
    if satt < 0.13: return BETON                                # grau: befestigt
    if r >= g >= b: return SCHOTTER if hell > 105 else WALD     # beige: Kies; dunkelbraun: Erde/Waldboden
    if g > r: return GRAS
    return BETON
roh = [[farbklasse(*mp[x, y]) for x in range(N)] for y in range(N)]
gitter = Image.new('L', (N, N), GRAS); gp = gitter.load()
for y in range(N):               # Mehrheit der 5x5-Umgebung gegen Sprenkel
    for x in range(N):
        z = [0] * 6
        for yy in range(max(0, y - 2), min(N, y + 3)):
            for xx in range(max(0, x - 2), min(N, x + 3)):
                k = roh[yy][xx]
                if k is not None: z[k] += 2 if (xx, yy) == (x, y) else 1
        gp[x, y] = max(range(6), key=z.__getitem__) if any(z) else GRAS

# ---------- Flächen, Wege, Straßen, Grundrisse darübermalen ----------
S = 4                            # Zeichnen mit 4 Teilpunkten je Meter, dann Zellmitte
def px(p, s=1): return ((p[0] - XW) * s, (p[1] - ZN) * s)
def maske():
    m = Image.new('L', (N * S, N * S), 0); return m, ImageDraw.Draw(m)
def malen(m, klasse, nur=None):
    klein = m.resize((N, N), Image.BOX).point(lambda v: 255 if v >= 110 else 0).load()
    for y in range(N):
        for x in range(N):
            if klein[x, y] and (nur is None or gp[x, y] in nur): gp[x, y] = klasse
FLAECHE = {'wald': (WALD, None), 'acker': (WALD, None), 'parkplatz': (ASPHALT, None), 'tankplatz': (ASPHALT, None), 'roehricht': (SCHOTTER, None), 'gruen': (GRAS, (WALD, SCHOTTER)),
           'sport': (GRAS, (WALD, SCHOTTER)), 'spielplatz': (SCHOTTER, None)}
for art, (kl, nur) in FLAECHE.items():
    m, d = maske()
    for f in FLAECHEN:
        if f['a'] == art: d.polygon([px(p, S) for p in f['p']], fill=255)
    malen(m, kl, nur)
# Dichter Baumbestand (mindestens 2 hohe Einzelbäume im Umkreis von 7 m) auf Grün: Waldboden
zahl_b = {}
for x, z, h, *_ in json.load(open(f'{WELT}/baeume.json')):   # (nach pflanzen_platzieren steht ggf. ein vierter Wert, der Stammradius)
    if h < 8: continue
    cx, cy = int(x - XW), int(z - ZN)
    for yy in range(cy - 7, cy + 8):
        for xx in range(cx - 7, cx + 8):
            if 0 <= xx < N and 0 <= yy < N and (xx + .5 + XW - x) ** 2 + (yy + .5 + ZN - z) ** 2 <= 49: zahl_b[xx, yy] = zahl_b.get((xx, yy), 0) + 1
for k, v in zahl_b.items():
    if v >= 2 and gp[k] == GRAS: gp[k] = WALD

def linien(m_d, p, breite):
    m, d = m_d; q = [px(v, S) for v in p]; w = max(1, int(round(breite * S))); r = w / 2
    d.line(q, fill=255, width=w, joint='curve')
    for x, y in q: d.ellipse((x - r, y - r, x + r, y + r), fill=255)
for kl in (SCHOTTER, BETON):
    md = maske()
    for s in strassen:
        if BELAG.get(s['t']) == kl: linien(md, s['p'], max(1.2, s['b']))
    if kl == BETON:              # Gehwege neben der Fahrbahn
        for s in strassen:
            if s['gl'] or s['gr']:
                for seite, g in ((-1, s['gl']), (1, s['gr'])):
                    if not g: continue
                    for a, b in zip(s['p'], s['p'][1:]):
                        l = math.hypot(b[0] - a[0], b[1] - a[1])
                        if not l: continue
                        nx, nz = -(b[1] - a[1]) / l * seite, (b[0] - a[0]) / l * seite; v = s['b'] / 2 + g / 2
                        linien(md, [(a[0] + nx * v, a[1] + nz * v), (b[0] + nx * v, b[1] + nz * v)], g)
    malen(md[0], kl)
md = maske()
for s in strassen:
    if s['t'] not in BELAG: linien(md, s['p'], s['b'])
malen(md[0], ASPHALT)
grund = json.load(open(f'{WELT}/haeuser_grund.json'))
m, d = maske()
for ring in grund:
    d.polygon([px(p, S) for p in ring], fill=255)
malen(m, BETON)

open(f'{WELT}/boden.bin', 'wb').write(gitter.tobytes())
aus = {'quelle': '© OpenStreetMap-Mitwirkende (ODbL 1.0); © Bayerische Vermessungsverwaltung (CC BY 4.0)',
       'strassen': [{'t': s['t'], 'b': s['b'], 'gl': s['gl'], 'gr': s['gr'], **({'n': s['n']} if s['n'] else {}), 'p': [round(v, 1) for q in a for v in q]} for s in strassen for a in abschnitte(s['p'])],
       'laternen': [], 'zebra': [], 'parken': [], 'orte': []}
for f in FLAECHEN:               # Parkplätze als Vielecke (der gezeichnete Boden zeichnet sie mit glatten Kanten)
    p = f['p']
    if f['a'] == 'parkplatz' and any(drin(q) for q in p): aus['parken'].append([round(v, 1) for q in p for v in q])
aus['wasser'] = ERG_WASSER

# ---------- Markante Gebäude: nur Art und Mitte (keine Namen) ----------
def ort_art(g):
    s, a, n = g.get('shop'), g.get('amenity'), g.get('name', '')
    if a == 'place_of_worship': return 'kirche'
    if a == 'kindergarten': return 'kinderhaus'
    if a == 'nursing_home': return 'heim'
    if a == 'veterinary': return 'tierarzt'
    if a == 'gambling': return 'spielhalle'
    if s == 'supermarket': return 'markt'
    if a == 'fuel': return 'tankstelle'
    if a == 'school': return 'schule'
    if a == 'pharmacy': return 'apotheke'
    if a == 'doctors': return 'arzt'
    if a == 'fire_station': return 'feuerwehr'
    if a == 'townhall': return 'rathaus'
    if s == 'convenience': return 'laden'
    if s == 'beverages': return 'getraenke'
    if s == 'doityourself' or 'Baustoffe' in n: return 'baustoffe'
    if s == 'tyres': return 'reifen'
    if 'Sanitätshaus' in n: return 'sanitaet'
    if 'Hochregallager' in n: return 'lager'
    return None
funde = []
for g in K['gebaeude']:
    art = ort_art(g)
    if not art or not g.get('umriss'): continue
    u = punkte(g['umriss'])
    x, z = sum(p[0] for p in u) / len(u), sum(p[1] for p in u) / len(u)
    if innen_karte((x, z), 3): funde.append((-g.get('flaeche', 0), art, round(x, 1), round(z, 1)))
# Mittelpunkte aus den OSM-Daten der Kartenwahl (Läden, Tankstellen, Schulen …): nur Art und Lage, keine Namen
if os.path.exists(OSM_ROH):
    for el in json.load(open(OSM_ROH))['elements']:
        t = el.get('tags', {}); art = ort_art(t)
        if art and 'xz' in el: funde.append((0, art, *el['xz'])); continue   # LVL3: schon in Weltkoordinaten (tools/lvl3_quelle.py)
        c = el if 'lat' in el else el.get('center')   # Knoten: lat/lon, Flächen: center
        if not art or not c: continue
        e, n = utm32(c['lat'], c['lon']); x, z = welt_en(e, n)
        if innen_karte((x, z), 3): funde.append((0, art, round(x, 1), round(z, 1)))   # (gleiche Art im Umkreis von 80 m: das Gebäude der 2D-Karte mit Fläche geht vor)
for _, art, x, z in sorted(funde):   # je Art nur das größte Gebäude im Umkreis von 80 m
    if not any(o['art'] == art and math.hypot(o['x'] - x, o['z'] - z) < 80 for o in aus['orte']): aus['orte'].append({'art': art, 'x': x, 'z': z})
for l in K.get('laternen', []):
    p = welt(l['x'] / PXK, l['y'] / PXK)
    if innen_karte(p):
        nx, nz = richtung(l['nx'], l['ny']); aus['laternen'].append([round(p[0], 1), round(p[1], 1), round(nx, 3), round(nz, 3)])
for l in K.get('zebra', []):
    p = welt(l['x'] / PXK, l['y'] / PXK)
    if innen_karte(p):
        ux, uz = richtung(l['ux'], l['uy']); aus['zebra'].append([round(p[0], 1), round(p[1], 1), round(ux, 3), round(uz, 3), round(l['l'] / 8, 1)])
json.dump(aus, open(f'{WELT}/strassen.json', 'w'), separators=(',', ':'), ensure_ascii=False)

# ---------- Ausrichtung prüfen: Grundrisse der 2D-Karte (amtliche Hausumringe) gegen die der 3D-Welt ----------
def hausmaske(ringe):
    m = Image.new('L', (N, N), 0); d = ImageDraw.Draw(m)
    for r in ringe: d.polygon([px(p) for p in r], fill=255)
    return bytes(m.point(lambda v: 1 if v else 0).tobytes())
a = hausmaske(grund)
zwei = [punkte(g['umriss']) for g in K['gebaeude'] if g.get('umriss')]
def deckung(dx, dz):
    b = hausmaske([[(x + dx, z + dz) for x, z in r] for r in zwei if any(drin(p) for p in r)])
    s = sum(1 for u, v in zip(a, b) if u and v); o = sum(1 for u, v in zip(a, b) if u or v)
    return s / max(1, o)
werte = {(dx, dz): deckung(dx, dz) for dx in range(-3, 4) for dz in range(-3, 4)}
best = max(werte, key=werte.get)
anteil = [gitter.tobytes().count(bytes([i])) / (N * N) for i in range(6)]
print(f'Ausrichtung: Deckung Grundrisse {werte[(0, 0)]:.3f}, beste Verschiebung {best} m ({werte[best]:.3f})')
print('Anteile gras/asphalt/schotter/wald/holz/beton:', ' '.join(f'{v:.1%}' for v in anteil))
print('Straßenstücke', len(aus['strassen']), 'Laternen', len(aus['laternen']), 'Zebra', len(aus['zebra']), 'Parkplätze', len(aus['parken']))
print('Straßennamen', len({s['n'] for s in aus['strassen'] if 'n' in s}), 'Orte', ' '.join(o['art'] for o in aus['orte']))
if PRUEF:                        # Raster halb durchsichtig über dem Luftbild, dazu Straßenlinien und Laternen
    F = 3
    bild = Image.new('RGB', (N * F, N * F))
    for i in range(NK):
        for j in range(NK):
            bild.paste(Image.open(f'{WELT}/luftbild_{i}_{j}.jpg').convert('RGB').resize((int(KA) * F, int(KA) * F), Image.LANCZOS), (int(i * KA) * F, int(GR - (j + 1) * KA) * F))
    farben = [(60, 200, 60), (40, 40, 220), (240, 200, 60), (130, 70, 20), (200, 120, 40), (230, 80, 200)]
    over = Image.new('RGB', (N, N)); op = over.load(); gp2 = gitter.load()
    for y in range(N):
        for x in range(N): op[x, y] = farben[gp2[x, y]]
    mix = Image.blend(bild, over.resize((N * F, N * F), Image.NEAREST), 0.42); d = ImageDraw.Draw(mix)
    for s in aus['strassen']:
        d.line([px((s['p'][k], s['p'][k + 1]), F) for k in range(0, len(s['p']), 2)], fill=(255, 255, 255), width=1)
    for x, z, *_ in aus['laternen']:
        u, v = px((x, z), F); d.ellipse((u - 3, v - 3, u + 3, v + 3), fill=(255, 0, 0), outline=(255, 255, 255))
    x0 = 6
    for nm, f in zip(['Gras', 'Asphalt', 'Schotter', 'Waldboden', 'Holz', 'Beton/Fliesen'], farben):
        d.rectangle((x0, 6, x0 + 14, 20), fill=f); d.rectangle((x0 + 18, 5, x0 + 22 + 7 * len(nm), 21), fill=(0, 0, 0)); d.text((x0 + 21, 8), nm, fill=(255, 255, 255)); x0 += 34 + 7 * len(nm)
    mix.save(PRUEF, quality=85)
