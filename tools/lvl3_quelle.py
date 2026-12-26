#!/usr/bin/env python3
"""LVL3 Kertsch: Eingangsdaten für die Weltwerkzeuge (welt_vorbereiten.py, boden_vorbereiten.py …) aus OpenStreetMap und Copernicus-Höhen erzeugen.
Die Werkzeuge erwarten bayerische Formate (DGM1, DOP20, LoD2, Basis-DLM, Tatsächliche Nutzung); hier entstehen Dateien gleichen Aufbaus.
Aufruf: ~/.local/opt/chatterbox/venv/bin/python tools/lvl3_quelle.py <roh/osm.json> <cache-Ordner>      (numpy, scipy, Pillow)
Quellen: Karte © OpenStreetMap-Mitwirkende (ODbL); Höhen: Copernicus DEM GLO-30 © DLR e.V. 2010–2014, © Airbus Defence and Space GmbH 2014–2018, bereitgestellt unter COPERNICUS durch die EU und die ESA.
Koordinaten: eigenes ebenes Netz in Metern, Mitte = 500000/5000000 (kein UTM; das Gebiet ist nur 1,5 km groß)."""
import json, math, os, random, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
Image.MAX_IMAGE_PIXELS = None
OSM, CACHE = sys.argv[1], sys.argv[2]
# 26.12. auch für weitere Gebiete (LVL4): GEBIET=<json> ersetzt die Kertscher Werte unten { dem, la, lo, dem_w, dem_n, kennung, bucht, bahn, halle, zufahrt, schiff, wohnblock, terrasse (in den Hang gegrabene Ebene: x0 x1 y0 y1, eingang = Straßenpunkte auf ihrer Höhe, sperr = x0 y0 x1 y1 ohne Wege), raeumen (Gleise, Häuser, Kräne in der Basis weg), hoechstens (Häuserzahl), offen (begehbare Privathäuser) }
GEB = json.load(open(os.environ['GEBIET'])) if os.environ.get('GEBIET') else {}
DEM = os.path.expanduser(GEB.get('dem', '~/code/zombi3d-quellen/copernicus-dem/Copernicus_DSM_COG_10_N45_00_E036_00_DEM.tif')); DEM_W, DEM_N, KENN = GEB.get('dem_w', 36), GEB.get('dem_n', 46), GEB.get('kennung', 'KRT')
LA0, LO0, EC, NC, GR = GEB.get('la', 45.3389), GEB.get('lo', 36.4570), 500000.0, 5000000.0, 1500.0
KY = 111132.0; KX = 111320.0 * math.cos(math.radians(LA0))
RAND = float(os.environ.get('RAND', '0'))      # 24.12.: Streifen um die Karte für die Kulisse (tools/kulisse_bauen.py), z. B. RAND=500 mit eigenem Cache-Ordner; dann ohne Hafendaten und mit 2 statt 5 Pixeln je Meter
GH = GR / 2 + RAND; R = GH + 100     # gerechnet wird mit 100 m Rand
KAI, TIEF = 1.6, -6.0                # m über/unter dem Meer: Kaikante, Hafenbecken
def en(p): return EC + (p['lon'] - LO0) * KX, NC + (p['lat'] - LA0) * KY
def lok(p): e, n = en(p); return e - EC, n - NC   # x Ost, y Nord
def nah(xy, r=R): return any(abs(x) < r and abs(y) < r for x, y in xy)
els = json.load(open(OSM))['elements']; rng = random.Random(3)
W = []                               # (tags, Linienzug [(x, y)], Art outer/inner/way, id)
for e in els:
    t = e.get('tags', {})
    if e.get('geometry'): W.append((t, [lok(p) for p in e['geometry'] if p], 'way', e['id']))
    elif e.get('members') and t:
        # Mehrteilige Flächen: Teilstücke gleicher Rolle zu Ringen verbinden
        for rolle in ('outer', 'inner'):
            st = [[lok(p) for p in m['geometry'] if p] for m in e['members'] if m.get('geometry') and (m.get('role') or 'outer') == rolle]
            while st:
                a = st.pop(0); weiter = True
                while weiter and a[0] != a[-1]:
                    weiter = False
                    for i, b in enumerate(st):
                        if b[0] == a[-1]: a += b[1:]
                        elif b[-1] == a[-1]: a += b[::-1][1:]
                        elif b[-1] == a[0]: a = b[:-1] + a
                        elif b[0] == a[0]: a = b[::-1][:-1] + a
                        else: continue
                        st.pop(i); weiter = True; break
                W.append((t, a, rolle, e['id']))
P = [(e['tags'], lok(e)) for e in els if e['type'] == 'node' and e.get('tags')]
W = [w for w in W if len(w[1]) > 1 and nah(w[1], R + 1500 if w[0].get('natural') == 'coastline' else R)]
# ---------- eigene Basis (erfunden, keine echten Gebäude): Feldhalle als Safehouse und unbefestigter Landestreifen für den A400M im Westen ----------
BAHN = dict(x=-520.0, y=-240.0, w=math.radians(-30), von=-250.0, bis=230.0, breit=36.0) | {k: math.radians(v) if k == 'w' else v for k, v in GEB.get('bahn', {}).items()}; bu, bv = (math.cos(BAHN['w']), math.sin(BAHN['w'])), (-math.sin(BAHN['w']), math.cos(BAHN['w']))   # y nach Norden
bp = lambda u, v: (BAHN['x'] + u * bu[0] + v * bv[0], BAHN['y'] + u * bu[1] + v * bv[1])
HALLE_U, HALLE_V, HALLE_L, HALLE_B = GEB.get('halle', (-100.0, 66.0, 44.0, 24.0))        # Lage im Rahmen der Bahn (u längs, v nach Norden)
rechteck_b = lambda u0, u1, v0, v1: [bp(u0, v0), bp(u1, v0), bp(u1, v1), bp(u0, v1), bp(u0, v0)]
bahn_f = rechteck_b(BAHN['von'], BAHN['bis'], -BAHN['breit'] / 2, BAHN['breit'] / 2); halle_f = rechteck_b(HALLE_U - HALLE_L / 2, HALLE_U + HALLE_L / 2, HALLE_V - HALLE_B / 2, HALLE_V + HALLE_B / 2)
vorfeld_f = rechteck_b(HALLE_U - 34, HALLE_U + 30, BAHN['breit'] / 2 - 1, HALLE_V - HALLE_B / 2 - 3)
def in_basis(p, r=4.0): u, v = (p[0] - BAHN['x']) * bu[0] + (p[1] - BAHN['y']) * bu[1], (p[0] - BAHN['x']) * bv[0] + (p[1] - BAHN['y']) * bv[1]; return BAHN['von'] - r < u < BAHN['bis'] + r and abs(v) < BAHN['breit'] / 2 + r or HALLE_U - 36 - r < u < HALLE_U + 32 + r and 0 < v < HALLE_V + HALLE_B / 2 + 4 + r
def ohne_basis(xy):                   # Wegstücke außerhalb der Basis (alle 2 m abgetastet)
    q = [xy[0]]
    for a, b in zip(xy, xy[1:]): n = max(1, int(math.dist(a, b) / 2)); q += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
    aus, st = [], []
    for p in q:
        if in_basis(p): aus.append(st); st = []
        else: st.append(p)
    return [s for s in aus + [st] if len(s) > 3]
TER = GEB.get('terrasse'); in_ter = lambda p, r=0.0: TER and TER['x0'] - r < p[0] < TER['x1'] + r and TER['y0'] - r < p[1] < TER['y1'] + r
neu = []
for t, xy, art, i in W:
    if TER and t.get('building', 'no') != 'no' and any(in_ter(p, 16) for p in xy): continue
    if TER and t.get('highway'):
        s_ = TER['sperr']; q_ = [xy[0]]; st_ = []
        for a_, b_ in zip(xy, xy[1:]): n_ = max(1, int(math.dist(a_, b_) / 2)); q_ += [(a_[0] + (b_[0] - a_[0]) * k / n_, a_[1] + (b_[1] - a_[1]) * k / n_) for k in range(1, n_ + 1)]
        if any(s_[0] < p[0] < s_[2] and s_[1] < p[1] < s_[3] for p in q_):
            for p in q_ + [None]:
                if p is None or s_[0] < p[0] < s_[2] and s_[1] < p[1] < s_[3]:
                    if len(st_) > 4: neu.append((t, st_[::3] + ([st_[-1]] if (len(st_) - 1) % 3 else []), art, i))
                    st_ = []
                else: st_.append(p)
            continue
    if GEB.get('raeumen') and t.get('building', 'no') != 'no' and sum(in_basis(p, 6) for p in xy) > 0: continue
    if (t.get('highway') in ('path', 'track', 'footway') or GEB.get('raeumen') and (t.get('highway') or t.get('railway'))) and any(in_basis(p, 30) for p in xy): neu += [(t, s, art, i) for s in ohne_basis(xy)]
    else: neu.append((t, xy, art, i))
W = neu + [({'building': 'warehouse', 'basis': 'halle'}, halle_f, 'way', 'BASIS'), ({'highway': 'service'}, [GEB.get('zufahrt', (-640.0, -7.0)), bp(HALLE_U - 40, HALLE_V + 6), bp(HALLE_U - 36, HALLE_V - 18), bp(HALLE_U - 10, HALLE_V - 24), bp(HALLE_U + 6, BAHN['breit'] / 2)], 'way', 'BASISWEG')]
print('Linien/Flächen', len(W), 'Punkte', len(P))

# ---------- Land/Meer (1 m Raster, Norden oben) ----------
N = int(2 * R); M2 = lambda x, y: (x + R, R - y)
def maske(polys, n=N, s=1.0):
    im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im)
    for q in polys: d.polygon([((x + R) * s, (R - y) * s) for x, y in q], fill=1)
    return np.asarray(im).astype(bool)
kueste = [xy for t, xy, a, i in W if t.get('natural') == 'coastline']
F = 4; g = (np.arange(N // F) + 0.5) * F - R; X, Y = np.meshgrid(g, -g); best = np.full(X.shape, 1e18); seite = np.zeros(X.shape)
for xy in kueste:                    # Vorzeichen des nächsten Küstenstücks: Land liegt links der Linie
    for (ax, ay), (bx, by) in zip(xy, xy[1:]):
        ex, ey = bx - ax, by - ay; l = ex * ex + ey * ey
        if not l: continue
        t = np.clip(((X - ax) * ex + (Y - ay) * ey) / l, 0, 1); D = (X - ax - ex * t) ** 2 + (Y - ay - ey * t) ** 2; c = ex * (Y - ay) - ey * (X - ax)
        m = D < best - 1e-6; best = np.where(m, D, best); seite = np.where(m, c, seite)
# scharf auf 1 m: grobe Seite + Küstenlinie als Trennung (Gebiete zwischen den Linien nach Mehrheit)
trenn = Image.new('L', (N, N), 0); d = ImageDraw.Draw(trenn)
for xy in kueste: d.line([M2(*p) for p in xy], fill=1, width=2)
tr = np.asarray(trenn).astype(bool); lab, zahl = ndimage.label(~tr); grob = np.kron(seite < 0, np.ones((F, F), bool))
anteil = ndimage.mean(grob, lab, range(1, zahl + 1)) if zahl else []; meer = np.isin(lab, [i + 1 for i, v in enumerate(anteil) if v > 0.5])
meer = ndimage.binary_dilation(meer, iterations=1)
molen = [xy for t, xy, a, i in W if t.get('man_made') in ('pier', 'breakwater', 'quay') and len(xy) > 3 and xy[0] == xy[-1]]
stege = [(xy, float(t.get('width', 0) or 0) or 8.0) for t, xy, a, i in W if t.get('man_made') in ('pier', 'breakwater', 'quay') and not (len(xy) > 3 and xy[0] == xy[-1])]
if GEB:                              # Kaizungen, um die schon die Küstenlinie läuft, sind Land und kein Bauwerk im Wasser
    imwasser = lambda q, zu: (lambda m_: float((m_ & meer).sum()) > 0.5 * float(m_.sum()))(maske([q]) if zu else maske([[(x - 1, y - 1), (x + 1, y - 1), (x + 1, y + 1), (x - 1, y + 1)] for x, y in [(a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8) for a, b in zip(q, q[1:]) for k in range(9)]]))
    molen = [q for q in molen if nah(q) and imwasser(q, True)]; stege = [(q, b) for q, b in stege if nah(q) and imwasser(q, False)]
im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
for q in molen: d.polygon([M2(*p) for p in q], fill=1)
for q, b in stege: d.line([M2(*p) for p in q], fill=1, width=int(round(b)), joint='curve')
mole = np.zeros((N, N), bool)          # Molen und Stege stehen seit Stufe 2 als Bauwerk im Wasser (hafen.json, gemeinsam/hafen.mjs), nicht mehr als Erdwall im Gelände
print('Meer %.1f %%, Molen %d + %d' % (100 * meer.mean(), len(molen), len(stege)))

# ---------- Höhen ----------
dem = Image.open(DEM); w, h = dem.size; pe, pn = (LO0 - DEM_W) * w, (DEM_N - LA0) * h; r = 60
a = np.asarray(dem.crop((int(pe) - r, int(pn) - r, int(pe) + r, int(pn) + r)), dtype=float)
a = ndimage.gaussian_filter(ndimage.percentile_filter(a, 25, size=3), 1.1)   # Oberflächenmodell: Häuser und Bäume herausglätten
gx = (np.arange(N) + 0.5 - R); lon = LO0 + gx / KX; lat = LA0 - gx / KY
spalte = (lon - DEM_W) * w - (int(pe) - r) - 0.5; zeile = (DEM_N - lat) * h - (int(pn) - r) - 0.5
Z, S = np.meshgrid(zeile, spalte, indexing='ij'); H = ndimage.map_coordinates(a, [Z, S], order=3, mode='nearest')
land = ndimage.distance_transform_edt(~meer); H = np.maximum(H, KAI)
H = np.where(land < 60, KAI + (H - KAI) * np.clip((land - 12) / 48, 0, 1), H)            # am Ufer eben auf Kaihöhe
H = np.where(mole, KAI, H); see = ndimage.distance_transform_edt(meer); H = np.where(meer, np.maximum(TIEF, -1.2 - see * 1.6), H)
H = np.where(meer, H, ndimage.gaussian_filter(np.where(meer, KAI, H), 2.0))
XX, YY = np.meshgrid(gx, -gx); bU = (XX - BAHN['x']) * bu[0] + (YY - BAHN['y']) * bu[1]; bV = (XX - BAHN['x']) * bv[0] + (YY - BAHN['y']) * bv[1]
in_b = (bU > BAHN['von']) & (bU < BAHN['bis']) & (abs(bV) < BAHN['breit'] / 2); steig = np.polyfit(bU[in_b], H[in_b], 1); soll = steig[0] * bU + steig[1]   # Bahn und Vorfeld: eine Ebene, 25 m weicher Übergang
abstand = np.minimum(np.hypot(np.maximum(0, np.maximum(BAHN['von'] - bU, bU - BAHN['bis'])), np.maximum(0, abs(bV) - BAHN['breit'] / 2 - 2)), np.hypot(np.maximum(0, abs(bU - HALLE_U) - 38), np.maximum(0, np.maximum(-bV, bV - HALLE_V - HALLE_B / 2 - 6))))
g_ = np.clip(1 - abstand / 25, 0, 1); g_ = g_ * g_ * (3 - 2 * g_); H = H * (1 - g_) + soll * g_; print('Landestreifen: Gefälle %.2f %%, Höhe %.1f m' % (steig[0] * 100, steig[1])); del XX, YY, bU, bV, in_b, soll, abstand, g_
if TER:                              # Steinbruch: Ebene auf Höhe der Zufahrten, bergseits eine steile Wand (rund 58°), talseits eine flache Schüttung
    XX, YY = np.meshgrid(gx, -gx); eb_ = float(np.mean([H[int(R - y), int(x + R)] for x, y in TER['eingang']])); aus_ = np.hypot(np.maximum(0, np.maximum(TER['x0'] - XX, XX - TER['x1'])), np.maximum(0, np.maximum(TER['y0'] - YY, YY - TER['y1'])))
    H = np.where(aus_ < 70, np.minimum(np.maximum(H, eb_ - aus_ * 0.35), eb_ + np.maximum(0, aus_ - 1) * 1.65), H); print('Terrasse: Höhe %.1f m, Wand bis %.1f m' % (eb_, max(float(H[int(R - TER['y1'] - 14), int(x + R)]) for x in np.arange(TER['x0'], TER['x1'], 4)) - eb_)); TER['h'] = eb_; del XX, YY, aus_
print('Höhe', H.min().round(1), H.max().round(1), 'Mitte', H[N // 2, N // 2].round(2))
def km():
    for kx in range(int((EC - R) // 1000), int((EC + R) // 1000) + 1):
        for ky in range(int((NC - R) // 1000), int((NC + R) // 1000) + 1): yield kx, ky
def ausschnitt(A, kx, ky, s=1, fuell=0):   # km-Kachel (1000·s Pixel, Norden oben) aus dem Raster
    n = 1000 * s; aus = np.full((n, n) + A.shape[2:], fuell, A.dtype); x0 = int(round((kx * 1000 - (EC - R)) * s)); y0 = int(round(((NC + R) - (ky * 1000 + 1000)) * s))
    xa, ya, xb, yb = max(0, x0), max(0, y0), min(A.shape[1], x0 + n), min(A.shape[0], y0 + n)
    if xa < xb and ya < yb: aus[ya - y0:yb - y0, xa - x0:xb - x0] = A[ya:yb, xa:xb]
    return aus
for u in ('bayern/dgm1', 'bayern/dop20rgb', 'bayern/basisdlm', 'bayern/tn/shp', 'bayern/einzelbaeume', 'lod2'): os.makedirs(f'{CACHE}/{u}', exist_ok=True)
for kx, ky in km(): Image.fromarray(ausschnitt(H.astype('float32'), kx, ky, 1, KAI)).save(f'{CACHE}/bayern/dgm1/{kx}_{ky}.tif')
def hoehe(x, y): return float(H[min(N - 1, max(0, int(R - y))), min(N - 1, max(0, int(x + R)))])

# ---------- Häuser ----------
def flaeche(q): return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1])) / 2
def rechteck(q):                      # kleinstes umschreibendes Rechteck: (Fläche, Ecken, Länge, Breite)
    b = None
    for (ax, ay), (bx, by) in zip(q, q[1:] + q[:1]):
        l = math.hypot(bx - ax, by - ay)
        if l < 0.5: continue
        ux, uy = (bx - ax) / l, (by - ay) / l; u = [x * ux + y * uy for x, y in q]; v = [-x * uy + y * ux for x, y in q]; f = (max(u) - min(u)) * (max(v) - min(v))
        if b is None or f < b[0]: b = (f, (ux, uy), min(u), max(u), min(v), max(v))
    f, (ux, uy), u0, u1, v0, v1 = b
    if u1 - u0 < v1 - v0: ux, uy, u0, u1, v0, v1 = -uy, ux, v0, v1, -u1, -u0          # u = lange Seite
    e = lambda u, v: (u * ux - v * uy, u * uy + v * ux); return f, [e(u0, v0), e(u1, v0), e(u1, v1), e(u0, v1)], u1 - u0, v1 - v0
def stock(t):
    try: return float(str(t.get('building:levels', '')).split(';')[0])
    except ValueError: return None
IND = [xy for t, xy, a, i in W if (t.get('landuse') in ('industrial', 'port', 'harbour', 'railway', 'commercial') or t.get('industrial')) and len(xy) > 3]
ind = maske(IND) if IND else np.zeros((N, N), bool)
def auf(A, x, y): return bool(A[min(N - 1, max(0, int(R - y))), min(N - 1, max(0, int(x + R)))])
ZAPF = [(sum(p[0] for p in xy) / len(xy), sum(p[1] for p in xy) / len(xy)) for t, xy in [(t, [p]) for t, p in P] + [(t, xy) for t, xy, a, i in W if a != 'inner'] if t.get('amenity') == 'fuel']   # Tankstellen
AMT = [(t.get('amenity') or t.get('building'), xy) for t, xy, a, i in W if a != 'inner' and len(xy) > 3 and t.get('amenity') in ('school', 'kindergarten')] + [(t['amenity'], [(p[0] + 30 * math.cos(w_), p[1] + 30 * math.sin(w_)) for w_ in np.linspace(0, 6.283, 13)]) for t, p in P if t.get('amenity') in ('school', 'kindergarten')]   # 25.12. Schulen und Kindergärten
def in_ring_(x, y, r): return sum((a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(r, r[1:] + r[:1])) % 2 == 1
GARAGE = {'garage', 'garages', 'shed', 'carport', 'hut'}; HOCH = {'apartments', 'residential', 'dormitory', 'hotel'}; haeuser = []
for t, xy, art, idn in W:
    tank = t.get('man_made') in ('storage_tank', 'silo', 'gasometer') and xy[0] == xy[-1]
    if t.get('building', 'no') == 'no' and not tank or art == 'inner' or t.get('building') in ('roof', 'ruins') and len(xy) < 4: continue
    q = [p for i, p in enumerate(xy) if i == 0 or math.dist(p, xy[i - 1]) > 0.15]
    if q[0] == q[-1] or math.dist(q[0], q[-1]) < 0.15: q = q[:-1]
    if len(q) < 3: continue
    if flaeche(q) < 0: q = q[::-1]    # gegen den Uhrzeigersinn
    A = flaeche(q); cx, cy = sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q)
    if A < 9 or abs(cx) > GH + 5 or abs(cy) > GH + 5 or auf(meer, cx, cy): continue
    b, s = t.get('building', 'tank'), stock(t); giebel = False; fr, ecken, L, B = rechteck(q); voll = A / fr
    if GEB.get('wohnblock') and s is None and not tank and b in ('yes', 'apartments', 'residential') and 10 < B < 19 and L > 34 and voll > 0.8 and not auf(ind, cx, cy): s = 9 if A > 900 else 5   # langer, 10–19 m tiefer Riegel außerhalb der Gewerbeflächen: Plattenbau
    if tank: fn, hh = '31001_2523', 23.0 if t.get('man_made') == 'silo' else 12.0 if A > 250 else 9.5   # Tank: gezeichnet von client/hafen.mjs; 25.12. Getreidesilos hoch (Gregors Foto)
    elif b == 'roof' and any(math.dist((cx, cy), z_) < 45 for z_ in ZAPF): fn, hh = '51009_1610', 5.2   # 25.12. freistehendes Tankdach (gemeinsam/tankstellen.mjs DACH)
    elif b in ('church', 'cathedral') and A > 250: fn, hh = '31001_1098', 8.4   # Lukaskirche: umgebauter Offiziersklub; Pilaster, Walmdach und Kuppel zeichnet client/krimbauten.mjs
    elif A > 250 and any(in_ring_(cx, cy, r_) for art_, r_ in AMT): kiga_ = any(art_ == 'kindergarten' and in_ring_(cx, cy, r_) for art_, r_ in AMT); s = s or (2 if kiga_ else 3); fn, hh = '31001_1098', s * 3.2 + 0.6
    elif b == 'hotel' and A > 250: fn, hh = '31001_1098', (s or 5) * 2.9 + 1.2
    elif b in GARAGE or (s is None and A < 40): fn, hh = '51009_2463', 2.7
    elif s and s >= 3 or b in HOCH and A > 250: fn, hh = '31001_1099', (s or 5) * 2.9 + 1.2
    elif b in ('industrial', 'warehouse', 'hangar') or A > 450 and auf(ind, cx, cy): fn, hh = '31001_2112', max(6.5, min(11, 5 + A / 900)) if not s or s < 2 else s * 3.6 + 1
    elif A > 450: fn, hh = '31001_2010', (s or 2) * 3.3 + 1
    elif auf(ind, cx, cy): fn, hh = '31001_2112', (s or 1) * 3.4 + 0.6
    else: fn, hh, giebel = '31001_1000', (s or 1) * 2.8 + 0.5, True
    if giebel and voll > 0.8 and B < 13: q = ecken
    else: giebel = False
    haeuser.append(dict(q=q, A=A, c=(cx, cy), fn=fn, h=hh, g=giebel, B=B, L=L, id=idn, art=b, s=s))
# ---------- 26.12. dicht bebaute Gebiete (GEBIET hoechstens/offen): kleine Häuser ausdünnen (zuerst Schuppen, dann was am engsten steht), nur ein Teil ist begehbar ----------
if GEB.get('hoechstens') and not RAND:
    klein = [B for B in haeuser if B['A'] < 230 and not B['s'] and B['fn'] in ('31001_1000', '51009_2463', '31001_2112') and B['id'] != 'BASIS']; gross_ = len(haeuser) - len(klein); platz_ = max(0, GEB['hoechstens'] - gross_)
    rg_ = random.Random(26); klein.sort(key=lambda B: (B['A'] < 45, rg_.random())); behalten = []; ab_ = 24.0
    while ab_ > 6 and len(behalten) < platz_:      # Mindestabstand schrittweise kleiner, bis die Zahl erreicht ist: gleichmäßig verteilt
        da_ = {id(B) for B in behalten}
        for B in klein:
            if len(behalten) >= platz_: break
            if id(B) in da_ or (B['A'] < 45 and ab_ > 14): continue
            if all(abs(B['c'][0] - o['c'][0]) > ab_ or abs(B['c'][1] - o['c'][1]) > ab_ or math.dist(B['c'], o['c']) > ab_ for o in behalten): behalten.append(B)
        ab_ -= 2.5
    weg_ = {id(B) for B in klein} - {id(B) for B in behalten}; haeuser = [B for B in haeuser if id(B) not in weg_]; print('ausgedünnt: groß', gross_, 'klein', len(klein), '→', len(behalten))
    strasse0_ = [xy for t, xy, a, i in W if t.get('highway') not in (None, 'path', 'footway', 'track', 'steps')]; im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
    for xy in strasse0_: d.line([M2(*p) for p in xy], fill=1, width=1)
    am_ = ndimage.distance_transform_edt(~np.asarray(im).astype(bool)); priv = [B for B in haeuser if B['fn'] == '31001_1000']; offen_ = []
    for B in sorted((B for B in priv if B['A'] > 58 and B['B'] > 6.2), key=lambda B: am_[min(N - 1, int(R - B['c'][1])), min(N - 1, int(B['c'][0] + R))]):
        if len(offen_) < GEB.get('offen', 60) and all(math.dist(B['c'], o['c']) > 34 for o in offen_): offen_.append(B)
    ow_ = {id(B) for B in offen_}
    for B in priv: B['art'] = 'ms'      # Privathaus: Höfe und Dachfarben wie in Kertsch
    json.dump([f"{KENN}_{B['id']}" for B in haeuser if B['fn'] in ('31001_1000', '51009_2463') and id(B) not in ow_], open(os.path.join(CACHE, '..', 'werkzeug', 'zu.json'), 'w')); print('begehbar', len(offen_), 'zu', len(priv) - len(offen_))
# ---------- 25.12. Häuser, die in OSM fehlen (Gregor: „Kertsch sieht langweilig aus“): Umrisse aus Luftbildern (MS_UMRISSE=<umrisse.json>, Microsoft Global ML Building Footprints, ODbL).
# Fast alles sind kleine Privathäuser und Schuppen: Umriss → gedrehtes Rechteck, verwinkelte Umrisse → Haus + niedriger Anbau. Was Straßen, Häuser, Wasser, Basis oder See berührt, bleibt weg.
def weite(xy, tags):
    hw = (tags.get('highway') or '').replace('_link', ''); br = {'trunk': 10, 'primary': 9, 'secondary': 8, 'tertiary': 7, 'residential': 5.5, 'unclassified': 5.5, 'living_street': 5, 'service': 3.5, 'track': 2.6}
    return br.get(hw) or (1.8 if hw else 3.2 if tags.get('railway') in ('rail', 'spur', 'siding') else 0)
def linienmaske(plus, nur=lambda t: True, s=2):
    im = Image.new('L', (N * s, N * s), 0); d = ImageDraw.Draw(im)
    for t, xy, a, i in W:
        b = weite(xy, t)
        if b and t.get('tunnel') != 'yes' and nur(t): d.line([((x + R) * s, (R - y) * s) for x, y in xy], fill=1, width=int(round((b + plus) * s)), joint='curve')
    return np.asarray(im).astype(bool)
# See (Gregor: „kleiner See“, Foto Kerchav-iglasy): der echte liegt unter dem erfundenen Landestreifen, darum steht er in der echten Schilffläche nebenan; dazu ein Tümpel
SEEN = []; seemaske = np.zeros((N, N), bool); schilfmaske = np.zeros((N, N), bool)
def see_anlegen(schilf, wasser, tief, ufer):     # Masken (1 m); Spiegel = tiefster Punkt am Rand des Schilfs − ufer
    global H
    rand_ = schilf & ~ndimage.binary_erosion(schilf, iterations=3); y_ = float(np.percentile(H[rand_], 12)) - ufer; d_in = ndimage.distance_transform_edt(wasser); d_aus = ndimage.distance_transform_edt(~wasser); d_rand = ndimage.distance_transform_edt(schilf)
    boden = np.where(wasser, y_ - np.minimum(tief, 0.12 + d_in * 0.14), y_ + 0.04 + np.minimum(d_aus * 0.02, 0.35)); g = np.clip(d_rand / 9, 0, 1); g = g * g * (3 - 2 * g); H = np.where(schilf | wasser, H * (1 - g) + np.minimum(boden, H) * g, H)
    ys, xs = np.nonzero(schilf | wasser); SEEN.append({'y': round(y_, 2), 'kasten': [int(xs.min() - R), int(ys.min() - R), int(xs.max() + 1 - R), int(ys.max() + 1 - R)]}); seemaske[wasser] = True; schilfmaske[schilf & ~wasser] = True   # Kasten in Spielkoordinaten (z = −y)
if not RAND:
    frei_ = ~ndimage.binary_dilation(linienmaske(5, s=1), iterations=1) & ~ndimage.binary_dilation(maske([bahn_f, halle_f, vorfeld_f]), iterations=22)
    for t, xy, a, i in W:
        if t.get('natural') == 'wetland' and all(abs(sum(p[k] for p in xy) / len(xy)) < GR / 2 - 60 for k in (0, 1)):
            sch = ndimage.binary_opening(maske([xy]) & frei_, iterations=4); lab_, n_ = ndimage.label(sch)
            if not n_: continue
            sch = lab_ == 1 + int(np.argmax(ndimage.sum(sch, lab_, range(1, n_ + 1)))); was = ndimage.binary_opening(ndimage.gaussian_filter(ndimage.distance_transform_edt(sch), 3) > 11, iterations=5); lab_, n_ = ndimage.label(was)
            if not n_: continue
            was = lab_ == 1 + int(np.argmax(ndimage.sum(was, lab_, range(1, n_ + 1)))); yy, xx = np.nonzero(was); mx_, my_ = xx.mean() - 4, yy.mean(); ew_, ev_ = np.linalg.eigh(np.cov(xx, yy)); (ex_, ey_) = ev_[:, 1]
            Yy, Xx = np.mgrid[0:N, 0:N]; u_, v_ = (Xx - mx_) * ex_ + (Yy - my_) * ey_, (Yy - my_) * ex_ - (Xx - mx_) * ey_; bucht = ndimage.zoom(np.random.default_rng(5).normal(0, 1, (N // 16 + 3, N // 16 + 3)), 16, order=3)[:N, :N]   # rundlich mit kleinen Buchten statt der eckigen Schilffläche
            weg_ab = ndimage.distance_transform_edt(~linienmaske(0, s=1)); was = (np.hypot(u_ / 50, v_ / 25) + bucht * 0.1 < 1) & (weg_ab > 9); was = ndimage.binary_opening(was, iterations=3); sch = ndimage.gaussian_filter((sch | (ndimage.distance_transform_edt(~was) < 9)).astype('float32'), 4) > 0.5; sch &= weg_ab > 3
            see_anlegen(sch, was, 1.5, 0.35); print('See %.0f m², Schilf %.0f m²' % (was.sum(), (sch & ~was).sum()), SEEN[-1])
    for kx, ky in km(): Image.fromarray(ausschnitt(H.astype('float32'), kx, ky, 1, KAI)).save(f'{CACHE}/bayern/dgm1/{kx}_{ky}.tif')
def groesstes(M):                     # größtes Rechteck in einer Maske: (Fläche, z0, s0, z1, s1)
    h_ = [0] * M.shape[1]; b_ = (0, 0, 0, 0, 0)
    for z in range(M.shape[0]):
        h_ = [v + 1 if M[z, k] else 0 for k, v in enumerate(h_)]; st = []
        for k, v in enumerate(h_ + [0]):
            s0 = k
            while st and st[-1][1] >= v:
                s0, w_ = st.pop(); f_ = w_ * (k - s0)
                if f_ > b_[0]: b_ = (f_, z - w_ + 1, s0, z + 1, k)
            st.append((s0, v))
    return b_
if os.environ.get('MS_UMRISSE') and not RAND:
    sm = 2; besetzt = Image.new('L', (N * sm, N * sm), 0); d = ImageDraw.Draw(besetzt)
    for B in haeuser: d.polygon([((x + R) * sm, (R - y) * sm) for x, y in B['q']], fill=1)
    fest_ = ndimage.binary_dilation(np.asarray(besetzt).astype(bool), iterations=3) | linienmaske(1.4) | np.kron(ndimage.binary_dilation(meer | seemaske | schilfmaske, iterations=2) | ndimage.binary_dilation(maske([bahn_f, halle_f, vorfeld_f]), iterations=16), np.ones((sm, sm), bool))
    plaetze = [xy for t, xy, a, i in W if t.get('leisure') == 'pitch' and len(xy) > 3]; fest_ |= np.kron(maske(plaetze), np.ones((sm, sm), bool)) if plaetze else False
    def deckt(q):                     # Anteil des Vielecks auf besetztem Grund
        xs, ys = [(x + R) * sm for x, _ in q], [(R - y) * sm for _, y in q]; x0, y0, x1, y1 = int(min(xs)) - 1, int(min(ys)) - 1, int(max(xs)) + 2, int(max(ys)) + 2; im = Image.new('L', (x1 - x0, y1 - y0), 0); ImageDraw.Draw(im).polygon([(x - x0, y - y0) for x, y in zip(xs, ys)], fill=1); m_ = np.asarray(im).astype(bool)
        return float(fest_[y0:y1, x0:x1][m_].mean()) if m_.any() else 1.0, (x0, y0, x1, y1, m_)
    def belegen(r_): x0, y0, x1, y1, m_ = r_; fest_[y0:y1, x0:x1] |= ndimage.binary_dilation(m_, iterations=1)
    def ms_haus(ecken, L, B_, nr, art, h, dach):
        q = ecken if flaeche(ecken) > 0 else ecken[::-1]; d_, r_ = deckt(q)
        if d_ > 0.0: return False
        belegen(r_); haeuser.append(dict(q=q, A=L * B_, c=(sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4), fn=art, h=h, g=dach in ('sattel', 'walm'), walm=dach == 'walm', B=B_, L=L, id=f'M{nr}', art='ms', s=1)); return True
    rm = random.Random(2512); zahl_ms = [0, 0, 0, 0]
    for nr, u_ in enumerate(json.load(open(os.environ['MS_UMRISSE']))):
        q = [(x, -z) for x, z in u_['p'][:-1]]
        if len(q) < 4 or any(abs(c) > GH - 6 for p in q for c in p): continue
        A = abs(flaeche(q))
        if A < 12: continue
        fr, ecken, L, B_ = rechteck(q); (ax, ay), (bx, by), _, (dx_, dy_) = ecken; ux, uy = (bx - ax) / L, (by - ay) / L; vx, vy = (dx_ - ax) / B_, (dy_ - ay) / B_; pkt = lambda u, v: (ax + ux * u + vx * v, ay + uy * u + vy * v)
        def kasten_(u0, v0, u1, v1): return [pkt(u0, v0), pkt(u1, v0), pkt(u1, v1), pkt(u0, v1)]
        def versuch(u0, v0, u1, v1, art, h, dach, k):   # stößt es an, rundum bis 1,2 m schmaler
            for e_ in (0.15, 0.6, 1.2):
                l_, b_ = u1 - u0 - 2 * e_, v1 - v0 - 2 * e_
                if min(l_, b_) < 2.6: return False
                if l_ < b_: ec = [pkt(u0 + e_, v0 + e_), pkt(u0 + e_, v1 - e_), pkt(u1 - e_, v1 - e_), pkt(u1 - e_, v0 + e_)]; l_, b_ = b_, l_
                else: ec = kasten_(u0 + e_, v0 + e_, u1 - e_, v1 - e_)
                if ms_haus(ec, l_, b_, f'{nr}{k}', art, h, dach): return True
            return False
        if A < 42: zahl_ms[0] += versuch(0, 0, L, B_, '51009_2463', rm.uniform(2.3, 2.7), 'flach', ''); continue
        if A > 260:                   # große Häuser: Läden, Schulen, Lager – Umriss wie er ist
            if deckt(q)[0] > 0.02: continue
            q = q if flaeche(q) > 0 else q[::-1]; schule = math.dist((sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q)), (-677, -305)) < 95; in_g = auf(ind, q[0][0], q[0][1])
            belegen(deckt(q)[1]); fn, hh = ('31001_1098', 10.2) if schule and A > 500 else ('31001_2112', max(5.5, min(9, 4.5 + A / 700))) if in_g else ('31001_1098', 6.9) if A > 500 else ('31001_2010', 4.4); haeuser.append(dict(q=q, A=A, c=(sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q)), fn=fn, h=hh, g=False, B=B_, L=L, id=f'M{nr}', art='ms', s=3 if schule else 2)); zahl_ms[3] += 1; continue
        z_ = 0.5; n1, n2 = max(1, int(L / z_)), max(1, int(B_ / z_)); im = Image.new('L', (n1, n2), 0); ImageDraw.Draw(im).polygon([(((x - ax) * ux + (y - ay) * uy) / z_, ((x - ax) * vx + (y - ay) * vy) / z_) for x, y in q], fill=1); M_ = np.asarray(im).astype(bool)
        f1, r0, s0, r1, s1 = groesstes(M_); u0, v0, u1, v1 = s0 * z_, r0 * z_, s1 * z_, r1 * z_
        if v1 - v0 > 11.5: v1 = v0 + 11.5
        if u1 - u0 > 17: u1 = u0 + rm.uniform(13, 17)
        gross = (u1 - u0) * (v1 - v0); dach = rm.choices(('sattel', 'walm'), (55, 45))[0]; hh = rm.uniform(5.7, 6.0) if gross > 75 and rm.random() < 0.13 else rm.uniform(3.0, 3.35)
        if gross < 42: zahl_ms[0] += versuch(0, 0, L, B_, '51009_2463', rm.uniform(2.3, 2.7), 'flach', ''); continue
        if not versuch(u0, v0, u1, v1, '31001_1000', hh, dach, ''): continue
        zahl_ms[1] += 1; M2_ = M_.copy(); M2_[max(0, r0 - 1):r1 + 1, max(0, s0 - 1):s1 + 1] = False; f2, r0, s0, r1, s1 = groesstes(M2_)
        if f2 * z_ * z_ > 13: zahl_ms[2] += versuch(s0 * z_, r0 * z_, s1 * z_, r1 * z_, '51009_2463', rm.uniform(2.3, 2.7), 'flach', 'a')
    print('Umrisse: Schuppen %d, Privathäuser %d, Anbauten %d, große Häuser %d' % tuple(zahl_ms))
    # begehbar: rund 40 Privathäuser nah an Straßen, übers Viertel verteilt; alle übrigen neuen Häuser bleiben zu (tools/innen_vorbereiten.mjs ZOMBI3D_ZU)
    am_weg = ndimage.distance_transform_edt(~linienmaske(0, lambda t: t.get('highway') not in (None, 'path', 'footway', 'track', 'steps'), 1)); neu_ = [B for B in haeuser if B['art'] == 'ms']; offen_ = []
    for B in sorted((B for B in neu_ if B['fn'] == '31001_1000' and B['A'] > 58 and B['B'] > 6.2), key=lambda B: am_weg[min(N - 1, int(R - B['c'][1])), min(N - 1, int(B['c'][0] + R))]):
        if len(offen_) < 44 and am_weg[min(N - 1, int(R - B['c'][1])), min(N - 1, int(B['c'][0] + R))] < 32 and all(math.dist(B["c"], o["c"]) > 37 for o in offen_): offen_.append(B)
    json.dump([f"{KENN}_{B['id']}" for B in neu_ if B not in offen_], open(os.path.join(CACHE, '..', 'werkzeug', 'zu.json'), 'w')); print('begehbar', len(offen_), 'zu', len(neu_) - len(offen_))
# Schilfbüschel (25.12.): gestreutes 1,5-m-Raster in der Schilffläche und bis 1,5 m ins flache Wasser, Lücken als Trampelpfade → werkzeug/schilf.json [[x, z], …] (Spielkoordinaten), gelesen von tools/krim_ausstattung.mjs
if schilfmaske.any():
    rh_ = np.random.default_rng(17); zone_ = (schilfmaske | (seemaske & ndimage.binary_dilation(schilfmaske, iterations=2))) & ~linienmaske(1.2, s=1); weich_ = ndimage.gaussian_filter(rh_.random((N, N)), 5); weich_ = (weich_ - weich_[zone_].min()) / np.ptp(weich_[zone_]); sch_ = []
    for zz_ in np.arange(-R + 0.75, R, 1.5):
        for xx_ in np.arange(-R + 0.75, R, 1.5):
            r_, s_ = int(zz_ + R), int(xx_ + R)
            if zone_[r_, s_] and weich_[r_, s_] > 0.3: q_ = rh_.random(2) - 0.5; sch_.append([round(float(xx_ + q_[0] * 1.3), 1), round(float(zz_ + q_[1] * 1.3), 1)])
    json.dump(sch_, open(os.path.join(CACHE, '..', 'werkzeug', 'schilf.json'), 'w')); print('Schilf', len(sch_), 'Büschel')
# ---------- 25.12. Tankstellen (Gregor: „die eine Tankstelle steht auf einer Wiese“): Asphaltplatz um Dach und Shop bis an die Straße ----------
tankplatz = np.zeros((N, N), bool)
if not RAND:
    strasse_ = linienmaske(0.6, lambda t: t.get('highway') not in (None, 'path', 'footway', 'track', 'steps', 'pedestrian'), 1); gruppen = []
    for B in haeuser:
        if B['fn'] == '51009_1610':
            for g_ in gruppen:
                if math.dist(g_[0]['c'], B['c']) < 45: g_.append(B); break
            else: gruppen.append([B])
    for g_ in gruppen:
        shop = min((B for B in haeuser if B['fn'] != '51009_1610' and B['A'] > 25), key=lambda B: min(math.dist(B['c'], D['c']) for D in g_)); teile = [D['q'] for D in g_] + ([shop['q']] if min(math.dist(shop['c'], D['c']) for D in g_) < 40 else [])
        k_ = maske(teile); fern_ = ndimage.distance_transform_edt(~k_); cx, cy = g_[0]['c']; yy, xx = np.nonzero(strasse_); dd = np.hypot(xx - R - cx, R - yy - cy); nah_ = np.argsort(dd)[:400]; ziel_ = [(xx[i] - R, R - yy[i]) for i in nah_ if dd[i] < 60]
        m_ = fern_ < 9
        if ziel_:                     # Fläche zwischen Dach und Straße mit befestigen (zwei Einfahrten breit)
            im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
            for z_ in ziel_[::12]: d.line([M2(cx, cy), M2(*z_)], fill=1, width=13)
            m_ |= np.asarray(im).astype(bool)
        m_ = ndimage.binary_opening(ndimage.binary_closing(m_, iterations=4), iterations=3); tankplatz |= m_ & ~meer
        print('Tankstelle', [round(v) for v in g_[0]['c']], 'Dächer', len(g_), 'Shop', shop['id'], 'Platz', int(m_.sum()), 'm²')
    json.dump(SEEN, open(os.path.join(CACHE, '..', 'werkzeug', 'seen.json'), 'w'))
def gml_flaeche(art, pts, k): return f'<bldg:{art}Surface gml:id="{k}"><gml:exterior><gml:LinearRing><gml:posList>' + ' '.join(f'{EC + x:.3f} {NC + y:.3f} {z:.3f}' for x, y, z in pts + pts[:1]) + f'</gml:posList></gml:LinearRing></gml:exterior></bldg:{art}Surface>'
kacheln = {}
for B in haeuser:
    q, n = B['q'], len(B['q']); z0 = min(hoehe(*p) for p in q); zm = max(hoehe(*p) for p in q); o = max(z0, zm - 1.0) + B['h']; B['dach'] = o; k = f"{KENN}_{B['id']}"; f = [gml_flaeche('Ground', [(x, y, z0) for x, y in q][::-1], k + '_g')]
    if B.get('walm'):                 # 25.12. Walmdach, flacher (Wellasbest): First um die halbe Breite eingerückt
        a, b, c, d_ = q; first = o + min(2.6, B['B'] / 2 * math.tan(math.radians(25))); t_ = min(0.44, B['B'] / 2 / B['L']); zw = lambda p_, r_, f_: (p_[0] + (r_[0] - p_[0]) * f_, p_[1] + (r_[1] - p_[1]) * f_); ma, mb = ((a[0] + d_[0]) / 2, (a[1] + d_[1]) / 2), ((b[0] + c[0]) / 2, (b[1] + c[1]) / 2); m2, m1 = zw(ma, mb, t_), zw(mb, ma, t_)
        f += [gml_flaeche('Wall', [(*q[i], z0), (*q[(i + 1) % 4], z0), (*q[(i + 1) % 4], o), (*q[i], o)], f'{k}_w{i}') for i in range(4)] + [gml_flaeche('Roof', [(*a, o), (*b, o), (*m1, first), (*m2, first)], k + '_r0'), gml_flaeche('Roof', [(*b, o), (*c, o), (*m1, first)], k + '_r1'),
              gml_flaeche('Roof', [(*c, o), (*d_, o), (*m2, first), (*m1, first)], k + '_r2'), gml_flaeche('Roof', [(*d_, o), (*a, o), (*m2, first)], k + '_r3')]
    elif B['g']:                      # Satteldach über die lange Seite, Neigung rund 30°
        first = o + min(3.6, B['B'] / 2 * math.tan(math.radians(30))); a, b, c, d_ = q; m1 = ((b[0] + c[0]) / 2, (b[1] + c[1]) / 2); m2 = ((d_[0] + a[0]) / 2, (d_[1] + a[1]) / 2)
        f += [gml_flaeche('Wall', [(*a, z0), (*b, z0), (*b, o), (*a, o)], k + '_w0'), gml_flaeche('Wall', [(*b, z0), (*c, z0), (*c, o), (*m1, first), (*b, o)], k + '_w1'),
              gml_flaeche('Wall', [(*c, z0), (*d_, z0), (*d_, o), (*c, o)], k + '_w2'), gml_flaeche('Wall', [(*d_, z0), (*a, z0), (*a, o), (*m2, first), (*d_, o)], k + '_w3'),
              gml_flaeche('Roof', [(*a, o), (*b, o), (*m1, first), (*m2, first)], k + '_r0'), gml_flaeche('Roof', [(*c, o), (*d_, o), (*m2, first), (*m1, first)], k + '_r1')]
    else:
        f += [gml_flaeche('Wall', [(*q[i], z0), (*q[(i + 1) % n], z0), (*q[(i + 1) % n], o), (*q[i], o)], f'{k}_w{i}') for i in range(n)] + [gml_flaeche('Roof', [(x, y, o) for x, y in q], k + '_r')]
    e, nn = int((EC + B['c'][0]) // 2000) * 2, int((NC + B['c'][1]) // 2000) * 2
    kacheln.setdefault((e, nn), []).append(f'<bldg:Building gml:id="{k}"><bldg:function>{B["fn"]}</bldg:function>' + (''.join(f'<gen:stringAttribute name="{n_}"><gen:value>{v_:.2f}</gen:value></gen:stringAttribute>' for n_, v_ in (('HoeheDach', first if B['g'] else o), ('HoeheGrund', z0))) if RAND else '') + ''.join(f) + '</bldg:Building>')
for e in (int((EC - R) // 2000) * 2, int((EC + R) // 2000) * 2):
    for nn in (int((NC - R) // 2000) * 2, int((NC + R) // 2000) * 2): open(f'{CACHE}/lod2/{e}_{nn}.gml', 'w', encoding='utf-8').write('<CityModel>' + '\n'.join(kacheln.get((e, nn), [])) + '</CityModel>')
von = lambda f: sum(1 for B in haeuser if f(B)); print('Häuser', len(haeuser), 'Garagen/Schuppen', von(lambda B: B['fn'].startswith('51')), 'Gewerbe', von(lambda B: B['fn'].startswith('31001_2')), 'ab 5 Stock', von(lambda B: (B['s'] or 0) >= 5 or B['h'] > 14), 'Satteldach', von(lambda B: B['g']))

# ---------- Straßen, Wege, Gleise (Basis-DLM) ----------
BREIT = {'trunk': 10, 'primary': 9, 'secondary': 8, 'tertiary': 7, 'residential': 5.5, 'unclassified': 5.5, 'living_street': 5}
lin = {k: [] for k in ('AX_Strassenachse', 'AX_Fahrwegachse', 'AX_WegPfadSteig', 'AX_Gleis')}; bahn, weg, gleis = [], [], []
for t, xy, art, i in W:
    hw = (t.get('highway') or '').replace('_link', '')
    def dazu(name, **at): lin[name].append(f'<{name} gml:id="K{i}">' + ''.join(f'<{k}>{v}</{k}>' for k, v in at.items()) + '<gml:posList>' + ' '.join(f'{EC + x:.2f} {NC + y:.2f}' for x, y in xy) + f'</gml:posList></{name}>')
    if t.get('tunnel') == 'yes': continue
    if hw in BREIT:
        b = BREIT[hw]; dazu('AX_Strassenachse', besondereVerkehrsbedeutung='1000' if hw in ('trunk', 'primary', 'secondary') else '2001' if hw == 'tertiary' else '2002', breiteDerFahrbahn=b); bahn.append((xy, b))
    elif hw == 'service': dazu('AX_Fahrwegachse', befestigung='1000'); bahn.append((xy, 3.5))
    elif hw == 'track': dazu('AX_Fahrwegachse', befestigung='2000'); weg.append((xy, 2.6))
    elif hw in ('footway', 'path', 'pedestrian', 'steps', 'cycleway'): dazu('AX_WegPfadSteig', art='1103' if hw == 'path' else '1106'); weg.append((xy, 1.8))
    elif t.get('railway') in ('rail', 'spur', 'siding'): dazu('AX_Gleis'); gleis.append((xy, 3.2))
for k, v in lin.items(): open(f'{CACHE}/bayern/basisdlm/{k}.gml', 'w', encoding='utf-8').write('<?xml version="1.0"?>\n<FeatureCollection>\n' + '\n'.join(v) + '\n</FeatureCollection>')
print('Linien', {k: len(v) for k, v in lin.items()})

# ---------- Läden, Tankstellen, Schulen (nur Art und Lage) ----------
ART = {'supermarket': 'supermarket', 'convenience': 'convenience', 'bakery': 'convenience', 'alcohol': 'beverages', 'hardware': 'doityourself', 'doityourself': 'doityourself', 'car_repair': 'tyres', 'electronics': 'convenience', 'clothes': 'convenience', 'second_hand': 'convenience'}; orte = []
for t, xy in [(t, [p]) for t, p in P] + [(t, xy) for t, xy, a, i in W if a != 'inner']:
    tag = {'shop': ART[t['shop']]} if t.get('shop') in ART else {'amenity': t['amenity']} if t.get('amenity') in ('fuel', 'pharmacy', 'school', 'kindergarten', 'place_of_worship') else None
    x, y = sum(p[0] for p in xy) / len(xy), sum(p[1] for p in xy) / len(xy)
    if tag and abs(x) < GR / 2 - 5 and abs(y) < GR / 2 - 5: orte.append({'tags': tag, 'xz': [round(x, 1), round(-y, 1)]})
json.dump({'elements': orte}, open(os.path.join(CACHE, '..', 'werkzeug', 'osm_orte.json'), 'w')); print('Orte', len(orte))

# ---------- Nutzung (Shapefile wie ALKIS TN) ----------
def ring_aus(A):                     # Umrisse einer Maske: Randkanten der Zellen verketten, danach vereinfachen
    A = np.pad(A, 1); H_, B_ = A.shape; nx = {}
    ys, xs = np.nonzero(A)
    for y, x in zip(ys.tolist(), xs.tolist()):
        if not A[y - 1, x]: nx.setdefault((x, y), []).append((x + 1, y))
        if not A[y, x + 1]: nx.setdefault((x + 1, y), []).append((x + 1, y + 1))
        if not A[y + 1, x]: nx.setdefault((x + 1, y + 1), []).append((x, y + 1))
        if not A[y, x - 1]: nx.setdefault((x, y + 1), []).append((x, y))
    aus = []
    while nx:
        s0 = next(iter(nx)); r_ = [s0]; p = s0
        while True:
            z = nx[p]; q = z.pop(); 
            if not z: del nx[p]
            if q == s0: break
            r_.append(q); p = q
        aus.append(r_)
    return aus
def dp(q, tol):                      # Douglas-Peucker
    if len(q) < 3: return q
    (ax, ay), (bx, by) = q[0], q[-1]; l = math.hypot(bx - ax, by - ay) or 1; i, m = 0, 0
    for k in range(1, len(q) - 1):
        d_ = abs((bx - ax) * (ay - q[k][1]) - (ax - q[k][0]) * (by - ay)) / l if (ax, ay) != (bx, by) else math.dist(q[0], q[k])
        if d_ > m: i, m = k, d_
    return dp(q[:i + 1], tol)[:-1] + dp(q[i:], tol) if m > tol else [q[0], q[-1]]
sys.setrecursionlimit(20000); tn = []
for q in ring_aus(meer):
    h_ = len(q) // 2; q = dp(q[:h_ + 1], 0.8)[:-1] + dp(q[h_:] + q[:1], 0.8)[:-1]; q = [(x - 1 - R, R - (y - 1)) for x, y in q]
    if len(q) > 3 and abs(flaeche(q)) > 60: tn.append(('Stehendes Gewässer', 'Meer', GEB.get('bucht', 'Bucht von Kertsch'), q))
def flaechen_tn(M, *was):              # Maske → geglättete Umrisse in der Nutzung
    for q in ring_aus(M):
        h_ = len(q) // 2; q = dp(q[:h_ + 1], 0.9)[:-1] + dp(q[h_:] + q[:1], 0.9)[:-1]; q = [(x - 1 - R, R - (y - 1)) for x, y in q]
        if len(q) > 3 and abs(flaeche(q)) > 60: tn.append((*was, q))
if tankplatz.any(): flaechen_tn(tankplatz, 'Platz', 'Tankstelle', '')
if schilfmaske.any(): flaechen_tn(ndimage.binary_dilation(schilfmaske | seemaske, iterations=1), 'Unland/Vegetationslose Fläche', 'Röhricht', '')
def art_tn(t):
    if t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('grass', 'recreation_ground', 'village_green', 'cemetery', 'meadow') or t.get('natural') in ('grassland', 'heath', 'scrub'): return ('Landwirtschaft', 'Grünland')
    if t.get('landuse') == 'forest' or t.get('natural') == 'wood': return ('Gehölz', '')
    if t.get('leisure') == 'pitch': return ('Sport-, Freizeit- und Erholungsfläche', 'Sportanlage')
    if t.get('leisure') == 'playground': return ('Sport-, Freizeit- und Erholungsfläche', 'Spielplatz')
    if t.get('amenity') == 'parking': return ('Platz', 'Parkplatz')
    if t.get('landuse') in ('industrial', 'port', 'harbour', 'commercial'): return ('Industrie- und Gewerbefläche', 'Industrie und Gewerbe')
    return None
flaechen = [(t, xy) for t, xy, a, i in W if a != 'inner' and len(xy) > 3 and xy[0] == xy[-1]]
for t, xy in flaechen:
    a = art_tn(t)
    if a: tn.append((*a, t.get('name', ''), xy[:-1]))
recs, off = [], 50
felder = [('nutzart', 60), ('bez', 60), ('name', 60)]
with open(f'{CACHE}/bayern/tn/shp/Nutzung.shp', 'wb') as f, open(f'{CACHE}/bayern/tn/shp/Nutzung.shx', 'wb') as x:
    koerper, idx = b'', b''; al = []
    for nr, (_, _, _, q) in enumerate(tn):
        if flaeche(q) > 0: q = q[::-1]   # Außenringe im Uhrzeigersinn
        p = [(EC + a, NC + b) for a, b in q + q[:1]]; al += p; xs = [c[0] for c in p]; ys = [c[1] for c in p]
        i = struct.pack('<i4d2ii', 5, min(xs), min(ys), max(xs), max(ys), 1, len(p), 0) + b''.join(struct.pack('<2d', *c) for c in p)
        idx += struct.pack('>2i', off, len(i) // 2); koerper += struct.pack('>2i', nr + 1, len(i) // 2) + i; off += 4 + len(i) // 2
    bb = (min(c[0] for c in al), min(c[1] for c in al), max(c[0] for c in al), max(c[1] for c in al), 0, 0, 0, 0); kopf = lambda n: struct.pack('>7i', 9994, 0, 0, 0, 0, 0, (100 + n) // 2) + struct.pack('<2i', 1000, 5) + struct.pack('<8d', *bb)
    f.write(kopf(len(koerper)) + koerper); x.write(kopf(len(idx)) + idx)
with open(f'{CACHE}/bayern/tn/shp/Nutzung.dbf', 'wb') as f:
    rl = 1 + sum(l for _, l in felder); f.write(struct.pack('<4BIHH20x', 3, 126, 12, 24, len(tn), 32 + 32 * len(felder) + 1, rl) + b''.join(n.encode().ljust(11, b'\0') + b'C' + b'\0' * 4 + bytes([l]) + b'\0' * 15 for n, l in felder) + b'\r')
    for a, b, c, _ in tn: f.write(b' ' + b''.join(v.encode('utf-8')[:l].decode('utf-8', 'ignore').encode('utf-8').ljust(l) for v, (_, l) in zip((a, b, c), felder)))
print('Nutzung', len(tn), 'Flächen, davon Meer', sum(1 for a in tn if a[1] == 'Meer'))

# ---------- Bäume: eingetragene, dazu Reihen an Wohnstraßen und lockerer Bestand in Höfen und Parks ----------
frei = ~meer & ~mole; im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
for B in haeuser: d.polygon([M2(*p) for p in B['q']], fill=1)
hausm = np.asarray(im).astype(bool); im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
for q, b in bahn + weg + gleis: d.line([M2(*p) for p in q], fill=1, width=int(math.ceil(b)))
fahr = np.asarray(im).astype(bool); platz = ndimage.distance_transform_edt(~(hausm | fahr | meer | mole | seemaske | schilfmaske | tankplatz)); baum = []; gitter = set()
def schneise(p): u, v = (p[0] - BAHN['x']) * bu[0] + (p[1] - BAHN['y']) * bu[1], (p[0] - BAHN['x']) * bv[0] + (p[1] - BAHN['y']) * bv[1]; return BAHN['von'] - 200 < u < BAHN['bis'] + 45 and abs(v) < 36   # 24.12. Flügel und Anflug des A400M (gemeinsam/transportflug.mjs LANDEBAHN.kertsch) frei von Bäumen
def setzen(x, y, h, ab=4):
    if schneise((x, y)): return
    if abs(x) > GH or abs(y) > GH or platz[min(N - 1, int(R - y)), min(N - 1, int(x + R))] < 2.2 or any((int(x // ab) + i, int(y // ab) + j) in gitter for i in (-1, 0, 1) for j in (-1, 0, 1)): return
    gitter.add((int(x // ab), int(y // ab))); baum.append([len(baum), round(EC + x, 1), round(NC + y, 1), 0, round(h, 1)])
for t, (x, y) in P:
    if t.get('natural') == 'tree' and not in_basis((x, y), 14) and not in_ter((x, y), 10): setzen(x, y, rng.uniform(6, 11), 2)
gruen = maske([xy for t, xy in flaechen if t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('forest', 'grass', 'cemetery') or t.get('natural') in ('wood', 'scrub')])
for q, b in bahn:
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        l = math.dist((ax, ay), (bx, by)); u = rng.uniform(0, 9)
        while u < l:
            for s in (-1, 1):
                if rng.random() < 0.42 and not auf(ind, ax, ay): f_ = u / l; o_ = b / 2 + 3; setzen(ax + (bx - ax) * f_ - (by - ay) / l * o_ * s, ay + (by - ay) * f_ + (bx - ax) / l * o_ * s, rng.uniform(5, 10))
            u += 9
for _ in range(int(26000 * (GH / 750) ** 2)):
    x, y = rng.uniform(-GH, GH), rng.uniform(-GH, GH); wsk = 0.6 if auf(gruen, x, y) else 0.03 if auf(ind, x, y) else 0.09
    if rng.random() < wsk and not in_basis((x, y), 14) and not in_ter((x, y), 10): setzen(x, y, rng.uniform(4, 9))
json.dump(baum, open(f'{CACHE}/bayern/einzelbaeume/baeume_gebiet_125046.json', 'w')); print('Bäume', len(baum))

# ---------- Bodenbild (statt Luftbild; es gibt keines unter freier Lizenz): 0,2 m je Pixel ----------
s = 2 if RAND else 5; G = N * s; im = Image.new('RGB', (G, G), (118, 122, 78)); d = ImageDraw.Draw(im); K = lambda q: [((x + R) * s, (R - y) * s) for x, y in q]
FARB = [(('landuse', 'residential'), (112, 118, 76)), (('landuse', 'industrial'), (128, 123, 113)), (('landuse', 'port'), (128, 123, 113)), (('landuse', 'railway'), (112, 104, 94)), (('landuse', 'commercial'), (134, 129, 118)),
        (('natural', 'grassland'), (128, 126, 78)), (('natural', 'scrub'), (104, 108, 66)), (('landuse', 'grass'), (110, 120, 66)), (('leisure', 'park'), (102, 116, 62)), (('landuse', 'cemetery'), (108, 114, 72)), (('natural', 'wood'), (82, 94, 52)), (('landuse', 'forest'), (82, 94, 52)),
        (('natural', 'beach'), (196, 180, 142)), (('natural', 'sand'), (196, 180, 142)), (('leisure', 'pitch'), (118, 112, 84)), (('amenity', 'parking'), (104, 103, 102)), (('place', 'square'), (142, 139, 132))]
for (k, v), c in FARB:
    for t, q in flaechen:
        if t.get(k) == v: d.polygon(K(q), fill=c)
if TER: d.polygon(K([(TER['x0'], TER['y0']), (TER['x1'], TER['y0']), (TER['x1'], TER['y1']), (TER['x0'], TER['y1'])]), fill=(146, 140, 128))
for q in (bahn_f, vorfeld_f): d.polygon(K(q), fill=(150, 147, 140) if GEB else (152, 140, 112))   # festgefahrene Erde/Kies
# 24.12. Hafen: hinter der Kaikante liegt Beton und Asphalt (rund 75 m tief) mit einzelnen verkrauteten Flecken, keine Wiese
if meer.any():
    kd = ndimage.distance_transform_edt(~meer[:N, :N]); g9 = np.random.default_rng(9); fl = ndimage.zoom(g9.normal(0, 1, (N // 14 + 3, N // 14 + 3)), 14, order=1)[:N, :N]; w_ = np.clip(((165 if GEB else 78) - kd) / 10, 0, 1) * (np.where(np.arange(N)[:, None] > R + 330, 1, np.clip((78 - kd) / 10, 0, 1)) if GEB else 1) * np.clip(1.9 - fl, 0.12, 1)
    hell = ndimage.zoom(g9.normal(0, 1, (N // 23 + 3, N // 23 + 3)), 23, order=0)[:N, :N] * 5   # Betonfelder, leicht verschieden hell
    B_ = np.asarray(im).astype('float32'); W_ = np.kron(np.where(meer[:N, :N], 0, w_), np.ones((s, s))).astype('float32')[..., None]; F_ = np.array([137, 134, 126], 'float32') + np.kron(hell, np.ones((s, s))).astype('float32')[..., None]
    im = Image.fromarray(np.clip(B_ * (1 - W_) + F_ * W_, 0, 255).astype('uint8')); d = ImageDraw.Draw(im); del B_, W_, F_
if not RAND:
    hof = random.Random(77)            # Höfe und Beete der Privathäuser: festgetretene Erde, Gemüse, dazwischen Gras
    for B in haeuser:
        if B['art'] != 'ms' or B['fn'] == '51009_2463': continue
        (cx, cy), q = B['c'], B['q']; w_ = math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0])
        for _ in range(3):
            a_, b_, du, dv = hof.uniform(3, 9), hof.uniform(2.5, 6), hof.uniform(-9, 9), hof.uniform(-9, 9); f_ = hof.choice([(150, 138, 112), (138, 126, 100), (112, 96, 74), (104, 116, 66), (92, 108, 58)])
            d.polygon(K([(cx + (du + u) * math.cos(w_) - (dv + v) * math.sin(w_), cy + (du + u) * math.sin(w_) + (dv + v) * math.cos(w_)) for u, v in ((-a_, -b_), (a_, -b_), (a_, b_), (-a_, b_))]), fill=f_)
    for M_, f_ in ((ndimage.binary_dilation(tankplatz, iterations=1), (146, 142, 132)), (tankplatz, (94, 93, 92)), (schilfmaske | seemaske, (112, 104, 72)), (ndimage.binary_dilation(seemaske, iterations=1), (74, 70, 52)), (seemaske, (56, 60, 46))):
        for ring_ in ring_aus(M_): q = dp(ring_[:len(ring_) // 2 + 1], 0.9)[:-1] + dp(ring_[len(ring_) // 2:] + ring_[:1], 0.9)[:-1]; d.polygon([((x - 1) * s, (y - 1) * s) for x, y in q], fill=f_)
def linien(l, c, plus=0):
    for q, b in l:
        d.line(K(q), fill=c, width=max(1, int((b + plus) * s)), joint='curve')
        for p in (q[0], q[-1]): x, y = K([p])[0]; r_ = (b + plus) * s / 2; d.ellipse((x - r_, y - r_, x + r_, y + r_), fill=c)
linien(weg, (150, 143, 128)); linien(gleis, (98, 90, 82)); linien(bahn, (150, 145, 134), 2.4); linien(bahn, (86, 85, 85))
bild = np.asarray(im).astype('float32'); del im, d
gen = np.random.default_rng(3); rausch = sum(np.kron(ndimage.zoom(gen.normal(0, 1, (N // z + 2, N // z + 2)), z, order=1)[:N, :N], np.ones((s, s))) * k for z, k in ((40, 5), (9, 4), (2, 3))).astype('float32'); fein = gen.normal(0, 3.2, (G, G)).astype('float32')
mg = np.kron(meer, np.ones((s, s), bool)); bild += (rausch + fein)[..., None] * np.where(mg, 0.25, 1)[..., None]
tiefe = np.kron(np.clip(see / 40, 0, 1), np.ones((s, s))).astype('float32')[..., None]; wasser = np.array([74, 104, 104], 'float32') * (1 - tiefe) + np.array([40, 70, 84], 'float32') * tiefe
bild = np.where(mg[..., None], wasser + (rausch * 0.4)[..., None], bild); im = Image.fromarray(np.clip(bild, 0, 255).astype('uint8')); del bild, rausch, fein, mg, tiefe, wasser; d = ImageDraw.Draw(im)
DACH = {'flach': [(96, 94, 92), (112, 109, 105), (84, 84, 86), (124, 118, 108)], 'giebel': [(138, 134, 128), (126, 122, 118), (142, 84, 62), (118, 66, 52), (92, 104, 96), (104, 88, 78)], 'halle': [(120, 122, 122), (104, 98, 92), (134, 118, 102)]}
KRIM_DACH = [(134, 132, 128)] * 4 + [(120, 118, 114), (146, 142, 134), (138, 78, 58), (122, 68, 54), (146, 92, 70), (74, 100, 84), (92, 74, 62), (84, 100, 122)]   # 25.12. meist Wellasbest, dazu Ziegel und Blech
for B in haeuser: c = rng.choice(KRIM_DACH if B['g'] else DACH['giebel' if B['g'] else 'halle' if B['fn'].startswith('31001_2') else 'flach']); v = rng.randint(-10, 10); d.polygon(K(B['q']), fill=tuple(min(255, max(0, a + v)) for a in c))
A = np.asarray(im)
# 24.12.: große Farbflächen aus einer Satellitenaufnahme (SENTINEL=<TCI.tif>, Sentinel-2 L2A, 10 m je Pixel, UTM 36N): Das gezeichnete Bild behält Linien und Dächer, seine Farben folgen
# den echten Wiesen, Äckern und Plätzen (geglättet auf 20 m). Quelle: enthält veränderte Copernicus-Sentinel-Daten 2022.
def utm36(lat, lon):
    a_, f_, k0 = 6378137.0, 1 / 298.257223563, 0.9996; e2 = f_ * (2 - f_); ep = e2 / (1 - e2); la, lo = np.radians(lat), np.radians(lon) - math.radians(33)
    n_ = a_ / np.sqrt(1 - e2 * np.sin(la) ** 2); t_ = np.tan(la) ** 2; c_ = ep * np.cos(la) ** 2; A_ = np.cos(la) * lo
    m_ = a_ * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * la - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * np.sin(2 * la) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * np.sin(4 * la) - 35 * e2 ** 3 / 3072 * np.sin(6 * la))
    return 500000 + k0 * n_ * (A_ + (1 - t_ + c_) * A_ ** 3 / 6), k0 * (m_ + n_ * np.tan(la) * (A_ ** 2 / 2 + (5 - t_ + 9 * c_ + 4 * c_ ** 2) * A_ ** 4 / 24))
if os.environ.get('SENTINEL'):
    sat = Image.open(os.environ['SENTINEL']); se, sn = float(os.environ.get('SAT_E', '699960')), float(os.environ.get('SAT_N', '5100000')); n10 = N // 10
    g10 = (np.arange(n10) + 0.5) * 10 - R; X_, Y_ = np.meshgrid(g10, -g10); E_, N_ = utm36(LA0 + Y_ / KY, LO0 + X_ / KX); sp, ze = (E_ - se) / 10 - 0.5, (sn - N_) / 10 - 0.5
    c0, r0 = int(sp.min()) - 3, int(ze.min()) - 3; aus = np.asarray(sat.crop((c0, r0, int(sp.max()) + 4, int(ze.max()) + 4)).convert('RGB')).astype('float32')
    S_ = np.stack([ndimage.map_coordinates(aus[..., k], [ze - r0, sp - c0], order=1, mode='nearest') for k in range(3)], -1)
    land10 = ndimage.binary_erosion(~meer[:n10 * 10, :n10 * 10].reshape(n10, 10, n10, 10).any((1, 3)), iterations=1); L_ = A[:n10 * 10 * s, :n10 * 10 * s].reshape(n10, 10 * s, n10, 10 * s, 3).mean((1, 3), dtype='float32')
    def glatt(B, m, sig=1.6): g_ = ndimage.gaussian_filter(m.astype('float32'), sig) + 1e-3; return np.stack([ndimage.gaussian_filter(B[..., k] * m, sig) / g_ for k in range(3)], -1)
    S_ = glatt(S_, land10); L_ = glatt(L_, land10); S_ *= L_[land10].mean() / S_[land10].mean(); f10 = np.clip((S_ + 6) / (L_ + 6), 0.55, 1.7) ** float(os.environ.get('SAT_KRAFT', '0.8')); print('Satellit: Mittel', S_[land10].mean(0).round(), 'Bild', L_[land10].mean(0).round())
    A = A.copy()
    for r_ in range(0, A.shape[0], 500):   # streifenweise (Speicher)
        z_, q_ = np.meshgrid((np.arange(r_, min(A.shape[0], r_ + 500)) + 0.5) / (10 * s) - 0.5, (np.arange(A.shape[1]) + 0.5) / (10 * s) - 0.5, indexing='ij'); lm = ~np.kron(meer[r_ // s:(r_ + 500 + s - 1) // s], np.ones((s, s), bool))[:z_.shape[0]]
        fk = np.stack([ndimage.map_coordinates(f10[..., k], [z_, q_], order=1, mode='nearest') for k in range(3)], -1); st_ = A[r_:r_ + 500]
        # Farbton nur auf Grün: Straßen, Beton, Gleise und Dächer behalten ihr Grau (sonst werden sie violett), übernehmen aber die Helligkeit
        mx_ = st_.max(-1).astype('float32'); gr_ = np.clip(((mx_ - st_.min(-1)) / np.maximum(mx_, 1) - 0.16) / 0.14, 0, 1)[..., None] * 0.8; hl_ = fk.mean(-1, keepdims=True); fk = np.where(gr_ > 0, hl_ + (fk - hl_) * gr_, hl_ ** 0.6); A[r_:r_ + 500] = np.where(lm[..., None], np.clip(st_ * fk, 0, 255), st_).astype('uint8')
    im = Image.fromarray(A)
for kx, ky in km(): Image.fromarray(ausschnitt(A, kx, ky, s, 128)).save(f'{CACHE}/bayern/dop20rgb/32{kx}_{ky}.tif', compression='tiff_lzw')
im.resize((N, N), Image.LANCZOS).save(os.path.join(CACHE, '..', 'werkzeug', 'vorschau_boden.jpg'), quality=88)
if RAND: sys.exit(0)
# ---------- Hafen (gemeinsam/hafen.mjs): Kaikante, Stege, Molen, Kräne, Tanks, Frachter ----------
G2 = GR / 2 + 20; wz = lambda p: [round(p[0], 1), round(-p[1], 1)]
kai = []
for xy in kueste:                    # nur Stücke in der Karte; Punkte dichter als 1,5 m zusammenfassen
    st = []
    for a, b in zip(xy, xy[1:]):
        if min(max(abs(a[0]), abs(a[1])), max(abs(b[0]), abs(b[1]))) < G2:
            if not st: st = [a]
            if math.dist(st[-1], b) > 1.5: st.append(b)
        elif st: kai.append(st); st = []
    if st: kai.append(st)
def kante(x, y):                     # nächstes Kaistück: (Abstand, Richtung in x/z)
    b_ = None
    for l in kai:
        for a, b in zip(l, l[1:]):
            L_ = math.dist(a, b); t_ = max(0, min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / L_ ** 2)); d_ = math.dist((x, y), (a[0] + (b[0] - a[0]) * t_, a[1] + (b[1] - a[1]) * t_))
            if b_ is None or d_ < b_[0]: b_ = (d_, math.atan2(b[0] - a[0], -(b[1] - a[1])), a, b)
    return b_
kraene = []
for t, (x, y) in P:
    if t.get('man_made') == 'crane' and abs(x) < 745 and abs(y) < 745 and not (GEB.get('raeumen') and in_basis((x, y), 16)): kraene.append([round(x, 1), round(-y, 1), round(kante(x, y)[1], 3)])
sx, sy = GEB.get('schiff', (311.5, -20.0)); k_ = kante(sx, sy); w_ = k_[1]; a, b = k_[2], k_[3]; L_ = math.dist(a, b); t_ = ((sx - a[0]) * (b[0] - a[0]) + (sy - a[1]) * (b[1] - a[1])) / L_ ** 2; q = (a[0] + (b[0] - a[0]) * t_, a[1] + (b[1] - a[1]) * t_)
rx, ry = (b[1] - a[1]) / L_, -(b[0] - a[0]) / L_    # rechts der Küstenlinie = Wasserseite; Rumpf 9,6 m halb breit + 1 m Fender
schiff = {'x': round(q[0] + rx * 10.55, 2), 'z': round(-(q[1] + ry * 10.55), 2), 'w': round(w_, 4)}
hafen = {'bahn': {'x': BAHN['x'], 'z': -BAHN['y'], 'winkel': -BAHN['w'], 'von': BAHN['von'], 'bis': BAHN['bis'], 'breit': BAHN['breit']}, 'kai': [[wz(p) for p in l] for l in kai],
         'stege': [[*wz(a), *wz(b)] for q, _ in stege for a, b in zip(q, q[1:]) if nah([a, b], 760)], 'molen': [[wz(p) for p in q[:-1]] for q in molen if nah(q, 760)], 'kraene': kraene,
         'tanks': [{'id': f"{KENN}_{B['id']}", 'x': round(B['c'][0], 2), 'z': round(-B['c'][1], 2), 'r': round(math.sqrt(B['A'] / math.pi), 2), 'h': B['h'], 'y': round(min(hoehe(*p) for p in B['q']), 2)} for B in haeuser if B['fn'] == '31001_2523'], 'schiff': schiff}
if TER: hafen['terrasse'] = {'x0': TER['x0'], 'x1': TER['x1'], 'z0': -TER['y1'], 'z1': -TER['y0'], 'h': round(TER['h'], 2)}
json.dump(hafen, open(os.path.join(CACHE, '..', 'werkzeug', 'hafen.json'), 'w'), separators=(',', ':')); print('Hafen: Kai', sum(len(l) - 1 for l in kai), 'Stücke, Stege', len(hafen['stege']), 'Molen', len(hafen['molen']), 'Kräne', len(kraene), 'Tanks', len(hafen['tanks']), 'Schiff', schiff)
print('fertig')
