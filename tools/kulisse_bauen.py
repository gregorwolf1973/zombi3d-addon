"""Kulisse hinter den Rändern (0.39.0): Gelände, Bodenbild, einfache Hausblöcke und Waldgürtel für die Streifen um die Spielkarte (500 m tief), nicht begehbar.
Eingaben (lokal, nur lesen): Bayern Open Data (CC BY 4.0): DGM1, DOP20 RGB, LoD2 (CityGML), Einzelbaumstandorte, ALKIS Tatsächliche Nutzung (Wald, Gewässer).
Ausgabe: client/welt/kulisse/kulisse.json (Rahmen, Wasserflächen) + k_<i>_<j>.json (Höhen 21×21, Häuser, Bäume) + k_<i>_<j>.jpg (Bodenbild 256 px) je Kachel (250 m) des
2,5-km-Rahmens (Spielkarte in der Mitte; deren 6 × 6 Kacheln entfallen). Rahmen: x −1460 … 1040, z −1340 … 1160 (Norden nur bis z −1190 mit Daten, dahinter wird der Rand fortgesetzt).
24.12.: auch für Königsdorf und Kertsch – ZOMBI3D_WELT=<Weltordner> ZOMBI3D_QUELLDATEN=<Cache mit den Randkacheln>; Rahmen dann 500 m um die Karte aus deren meta.json.
Aufruf: PYTHONPATH=<PIL> python3 -I tools/kulisse_bauen.py [Ausgabeordner]   (PIL: ~/code/ahnen-werkzeuge/pil; mit Speicherdeckel laufen lassen, MemoryMax=4G)"""
import json, math, os, re, struct, sys, random
sys.path.insert(0, os.environ.get('PIL_PFAD', os.path.expanduser('~/code/ahnen-werkzeuge/pil')))
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
from tn_lesen import tn_flaechen

CACHE = os.environ.get('ZOMBI3D_QUELLDATEN', os.path.expanduser('~/code/zombies-addon/tools/luftbild/cache'))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get('ZOMBI3D_WELT') or os.path.join(HIER, '..', 'zombi3d', 'client', 'welt'), 'kulisse'); os.makedirs(OUT, exist_ok=True)
meta = json.load(open(os.path.join(OUT, '..', 'meta.json')))
EC, NC = meta['mitteE'], meta['mitteN']   # Ursprung (UTM32; Kertsch: eigenes ebenes Netz)
ANDERS = EC != 684710.0             # nicht Geretsried
ZREF = meta['zref']
XW, ZN, G = meta['xw'] - 500.0, meta['zn'] - 500.0, meta['groesse'] + 1000.0     # Rahmen der Kulisse (m, Weltmaß)
KA = 250.0; NK = int(G / KA); ZELLE = 12.5; NZ = int(KA / ZELLE)
IX0, IX1, IZ0, IZ1 = meta['xw'], meta['xw'] + meta['groesse'], meta['zn'], meta['zn'] + meta['groesse']   # Spielkarte
def lokal(e, n): return e - EC, -(n - NC)
def utm(x, z): return x + EC, NC - z
_k = [tuple(int(v) for v in f[:-4].split('_')) for f in os.listdir(f'{CACHE}/bayern/dgm1') if f.endswith('.tif')]
E_MIN, E_MAX, N_MIN, N_MAX = min(k[0] for k in _k) * 1000.0, max(k[0] for k in _k) * 1000.0 + 1000, min(k[1] for k in _k) * 1000.0, max(k[1] for k in _k) * 1000.0 + 1000   # Abdeckung DGM1 / DOP20 (Geretsried: 683–686, 5304–5307)

# ---------- DGM1 ----------
dgm = {}
def dgm_px(kx, ky):
    if (kx, ky) not in dgm:
        im = Image.open(f'{CACHE}/bayern/dgm1/{kx}_{ky}.tif'); dgm[(kx, ky)] = (im.size, im.load())
    return dgm[(kx, ky)]
def dgm_h(E, N):
    E = min(max(E, E_MIN + 1), E_MAX - 1); N = min(max(N, N_MIN + 1), N_MAX - 1)   # außerhalb der Daten: Randwert
    kx, ky = int(E // 1000), int(N // 1000); (w, h), px = dgm_px(kx, ky)
    fe, fn = E - kx * 1000 - 0.5, (ky * 1000 + 1000) - N - 0.5
    c0, r0 = int(math.floor(fe)), int(math.floor(fn)); te, tn = fe - c0, fn - r0
    g = lambda c, r: px[min(max(c, 0), w - 1), min(max(r, 0), h - 1)]
    return ((g(c0, r0) * (1 - te) + g(c0 + 1, r0) * te) * (1 - tn) + (g(c0, r0 + 1) * (1 - te) + g(c0 + 1, r0 + 1) * te) * tn) - ZREF

# ---------- Bodenbilder aus DOP20 ----------
TEX = 256
print('Bodenbilder ...')
bilder = {}
for i in range(NK):
    for j in range(NK):
        x0, z0 = XW + i * KA, ZN + j * KA     # j von Norden gezählt (nur hier; in den Dateinamen nach kachelListe von Süden – siehe unten `jS`)
        if IX0 <= x0 and x0 + KA <= IX1 and IZ0 <= z0 and z0 + KA <= IZ1: continue
        bilder[(i, j)] = Image.new('RGB', (TEX, TEX), (70, 90, 60))
for kx in range(int(E_MIN // 1000), int(E_MAX // 1000)):
    for ky in range(int(N_MIN // 1000), int(N_MAX // 1000)):
        p = f'{CACHE}/bayern/dop20rgb/32{kx}_{ky}.tif'
        if not os.path.exists(p): continue
        im = Image.open(p).convert('RGB'); w, h = im.size; PM = w / 1000   # 5 px/m (Kertsch 2)
        for (i, j), tile in bilder.items():
            x0, z0 = XW + i * KA, ZN + j * KA
            E0, N1 = utm(x0, z0)          # NW-Ecke der Kachel
            E1, N0 = E0 + KA, N1 - KA
            ea, eb = max(E0, kx * 1000), min(E1, kx * 1000 + 1000); na, nb = max(N0, ky * 1000), min(N1, ky * 1000 + 1000)
            if ea >= eb or na >= nb: continue
            box = (int(round((ea - kx * 1000) * PM)), int(round((ky * 1000 + 1000 - nb) * PM)), int(round((eb - kx * 1000) * PM)), int(round((ky * 1000 + 1000 - na) * PM)))
            teil = im.crop(box); zw, zh = max(1, int(round((eb - ea) / KA * TEX))), max(1, int(round((nb - na) / KA * TEX)))
            tile.paste(teil.resize((zw, zh), Image.LANCZOS), (int(round((ea - E0) / KA * TEX)), int(round((N1 - nb) / KA * TEX))))
        del im
# Lücken (Norden, außerhalb der Daten): die letzte gefüllte Bildzeile nach oben fortsetzen
for (i, j), tile in bilder.items():   # Norden: wo das Luftbild fehlt (N > 5307000), die letzte Bildzeile fortsetzen
    N1 = utm(0, ZN + j * KA)[1]
    if N1 > N_MAX:
        fehl = int(math.ceil((N1 - N_MAX) / KA * TEX))
        if fehl < TEX:
            zeile = tile.crop((0, fehl, TEX, fehl + 1)).resize((TEX, fehl)); tile.paste(zeile, (0, 0))

# ---------- Häuser aus LoD2 ----------
print('LoD2 ...')
rx = re.compile(r'<bldg:Building gml:id="[^"]*">(.*?)</bldg:Building>', re.S)
def attr(txt, name):
    m = re.search(r'name="%s">\s*<gen:value>([^<]+)</gen:value>' % name, txt); return float(m.group(1)) if m else None
haeuser = []
RX0, RX1, RZ0, RZ1 = XW - 5, XW + G + 5, ZN - 5, ZN + G + 5
for f in sorted(os.listdir(f'{CACHE}/lod2')):
    if not f.endswith('.gml'): continue
    e0, n0 = (int(v) * 1000 for v in f[:-4].split('_'))
    if not (e0 + 2000 > EC + XW and e0 < EC + XW + G and n0 + 2000 > NC - (ZN + G) and n0 < NC - ZN): continue   # Kachel liegt ganz außerhalb des Rahmens
    t = open(f'{CACHE}/lod2/{f}', encoding='utf-8').read()
    for m in rx.finditer(t):
        b = m.group(1); hd, hg = attr(b, 'HoeheDach'), attr(b, 'HoeheGrund')
        if hd is None or hg is None: continue
        gm = re.search(r'<bldg:GroundSurface[^>]*>.*?<gml:posList[^>]*>([^<]+)</gml:posList>', b, re.S)
        if not gm: continue
        v = [float(c) for c in gm.group(1).split()]; pts = [lokal(v[k], v[k + 1]) for k in range(0, len(v) - 2, 3)]
        if len(pts) < 4: continue
        cx = sum(p[0] for p in pts) / len(pts); cz = sum(p[1] for p in pts) / len(pts)
        if not (RX0 <= cx <= RX1 and RZ0 <= cz <= RZ1): continue
        if IX0 <= cx <= IX1 and IZ0 <= cz <= IZ1: continue        # innerhalb der Spielkarte gibt es die richtigen Häuser
        if abs(hd - hg) < 2.0: continue
        haeuser.append((pts[:-1], hg - ZREF, hd - ZREF))
    del t
print('Häuser', len(haeuser))

def flaeche(r): return abs(sum(r[k][0] * r[(k + 1) % len(r)][1] - r[(k + 1) % len(r)][0] * r[k][1] for k in range(len(r)))) / 2
def vereinfache(r, tol=0.6):
    # Punkte entfernen, die (fast) auf der Verbindung der Nachbarn liegen
    r = list(r)
    ok = True
    while ok and len(r) > 4:
        ok = False
        for k in range(len(r)):
            a, b, c = r[k - 1], r[k], r[(k + 1) % len(r)]; dx, dz = c[0] - a[0], c[1] - a[1]; l = math.hypot(dx, dz) or 1
            if abs((b[0] - a[0]) * dz - (b[1] - a[1]) * dx) / l < tol: del r[k]; ok = True; break
    return r
def dachfarbe(x, z):
    E, N = utm(x, z); kx, ky = int(E // 1000), int(N // 1000)
    return None
# Dachfarbe: Mittel aus dem Bodenbild der Kachel am Grundriss-Schwerpunkt (3×3 Punkte)
def bild_farbe(x, z):
    i, j = int((x - XW) // KA), int((z - ZN) // KA)
    t = bilder.get((i, j)); 
    if t is None: return (150, 90, 70)
    px = t.load(); u = int((x - (XW + i * KA)) / KA * TEX); v = int((z - (ZN + j * KA)) / KA * TEX); r = g = b = n = 0
    for du in (-2, 0, 2):
        for dv in (-2, 0, 2):
            p = px[min(max(u + du, 0), TEX - 1), min(max(v + dv, 0), TEX - 1)]; r += p[0]; g += p[1]; b += p[2]; n += 1
    return (r // n, g // n, b // n)

# ---------- Wald und Gewässer (ALKIS Tatsächliche Nutzung) ----------
print('ALKIS ...')
flaechen = tn_flaechen(CACHE, utm(XW, 0)[0] - 10, utm(0, ZN + G)[1] - 10, utm(XW + G, 0)[0] + 10, utm(0, ZN)[1] + 10)
wald = []; wasser = []
for fl in flaechen:
    ringe = [[lokal(e, n) for e, n in r] for r in fl['ringe']]
    if fl['nutzart'] in ('Wald', 'Gehölz'): wald.append(ringe[0])
    elif fl['bez'] == 'Meer' and meta.get('meer'): continue   # Kertsch: das Meer zeichnet client/meer.mjs
    elif 'gewässer' in fl['nutzart'].lower() or 'gewaesser' in fl['nutzart'].lower(): wasser.append([[round(p[0], 1), round(p[1], 1)] for p in ringe[0]])
print('Wald', len(wald), 'Wasser', len(wasser))
def im_ring(r, x, z):
    d = False
    for a in range(len(r)):
        b = a - 1; xi, zi = r[a]; xj, zj = r[b]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi: d = not d
    return d
einzel = json.load(open(f'{CACHE}/bayern/einzelbaeume/baeume_gebiet_125046.json'))
EB = [(lokal(e, n), h) for _, e, n, dh, h in einzel]
print('Einzelbäume', len(EB))

# ---------- je Kachel schreiben ----------
rnd = random.Random(39)
EXT = (min(q[1] for q in einzel) - 30, min(q[2] for q in einzel) - 30, max(q[1] for q in einzel) + 30, max(q[2] for q in einzel) + 30) if ANDERS else (E_MIN + 600, N_MIN + 800, 685400.0, 5306900.0)   # Abdeckung der Einzelbäume
tiles = []
for (i, j), tile in sorted(bilder.items()):
    x0, z0 = XW + i * KA, ZN + j * KA
    h = [[round(dgm_h(*utm(x0 + a * ZELLE, z0 + b * ZELLE)), 2) for a in range(NZ + 1)] for b in range(NZ + 1)]
    hs = [h[b][a] for b in range(NZ + 1) for a in range(NZ + 1)]
    # Häuser dieser Kachel
    hs_ = []
    for ring, hg, hd in haeuser:
        cx = sum(p[0] for p in ring) / len(ring); cz = sum(p[1] for p in ring) / len(ring)
        if not (x0 <= cx < x0 + KA and z0 <= cz < z0 + KA): continue
        r = vereinfache(ring)
        if len(r) > 14: continue
        a = flaeche(r)
        if a < 25: continue
        hohe = hd - hg
        # Dachform: Walmdach/Satteldach nur bei annähernd rechteckigem Grundriss (kleinstes umschließendes Rechteck gefüllt) – sonst flach
        best = None
        for k in range(len(r)):
            dx, dz = r[(k + 1) % len(r)][0] - r[k][0], r[(k + 1) % len(r)][1] - r[k][1]; l = math.hypot(dx, dz) or 1; ux, uz = dx / l, dz / l
            us = [(p[0] - r[0][0]) * ux + (p[1] - r[0][1]) * uz for p in r]; vs = [-(p[0] - r[0][0]) * uz + (p[1] - r[0][1]) * ux for p in r]
            ar = (max(us) - min(us)) * (max(vs) - min(vs))
            if best is None or ar < best[0]: best = (ar, ux, uz)
        fuell = a / best[0] if best and best[0] > 0 else 0
        forst = 0.0
        if a < 450 and fuell > 0.8 and hohe > 5.5: forst = 1.0; traufe = hg + max(2.6, hohe * 0.62)
        else: traufe = hd - 0.4
        c = bild_farbe(cx, cz)
        dach = c if (c[0] > c[1] + 8) else (150, 84, 66) if forst else (130, 130, 132)   # Rottöne aus dem Luftbild, sonst Ziegelrot (Satteldach) bzw. Grau (Flachdach)
        wand = rnd.choice([(236, 232, 220), (224, 214, 190), (232, 226, 206), (200, 196, 188), (222, 205, 196)])
        hs_.append({'r': [[round(p[0], 1), round(p[1], 1)] for p in r], 'g': round(hg, 1), 't': round(traufe, 1), 'f': round(hd, 1), 'k': 1 if forst else 0, 'd': list(dach), 'w': list(wand), 'u': [round(best[1], 3), round(best[2], 3)] if best else [1, 0]})
    # Bäume: Einzelbaumstandorte (wo es sie gibt), sonst gestreut im Wald
    inEXT = utm(x0, z0)[0] >= EXT[0] and utm(x0 + KA, z0)[0] <= EXT[2] and utm(0, z0)[1] <= EXT[3] and utm(0, z0 + KA)[1] >= EXT[1]
    baeume = []
    if inEXT:
        kand = [(p, hh) for p, hh in EB if x0 <= p[0] < x0 + KA and z0 <= p[1] < z0 + KA]
        rnd.shuffle(kand); raster = {}
        for p, hh in kand:   # ausdünnen: höchstens ein Baum je 4,5 × 4,5 m
            s = (int(p[0] // 4.5), int(p[1] // 4.5))
            if s in raster: continue
            raster[s] = 1; baeume.append([round(p[0], 1), round(p[1], 1), round(hh, 1)])
    else:
        for r in wald:
            xs = [p[0] for p in r]; zs = [p[1] for p in r]
            if max(xs) < x0 or min(xs) > x0 + KA or max(zs) < z0 or min(zs) > z0 + KA: continue
            for _ in range(int(flaeche(r) / 38 * min(1.0, 1.0)) + 1):
                x = rnd.uniform(max(min(xs), x0), min(max(xs), x0 + KA)); z = rnd.uniform(max(min(zs), z0), min(max(zs), z0 + KA))
                if x0 <= x < x0 + KA and z0 <= z < z0 + KA and im_ring(r, x, z): baeume.append([round(x, 1), round(z, 1), round(rnd.uniform(14, 28), 1)])
                if len(baeume) > 900: break
    if len(baeume) > 900: rnd.shuffle(baeume); baeume = baeume[:900]
    # Nummer wie kachelListe: i von Westen, jS von Süden
    jS = NK - 1 - j
    tile.save(os.path.join(OUT, f'k_{i}_{jS}.jpg'), quality=70, optimize=True)
    json.dump({'i': i, 'j': jS, 'h': h, 'haeuser': hs_, 'baeume': baeume}, open(os.path.join(OUT, f'k_{i}_{jS}.json'), 'w'), separators=(',', ':'))
    tiles.append([i, jS])
# grobes Höhenraster des ganzen Rahmens (25 m; am Meer 12,5 m) für die Wasserflächen
GR = 12.5 if meta.get('meer') else 25.0; NGR = int(G / GR) + 1
hoehe = [round(dgm_h(*utm(XW + a * GR, ZN + b * GR)), 1) for b in range(NGR) for a in range(NGR)]
json.dump({'xw': XW, 'zn': ZN, 'groesse': G, 'kachel': KA, 'zelle': ZELLE, 'zref': ZREF, 'kacheln': tiles, 'wasser': wasser, 'hoehe': {'zelle': GR, 'n': NGR, 'h': hoehe},
           'quelle': meta['quelle'] if ANDERS and 'OpenStreetMap' in meta['quelle'] else 'Geodaten © Bayerische Vermessungsverwaltung, CC BY 4.0 (DGM1, DOP20, LoD2, Einzelbaumstandorte, ALKIS Tatsächliche Nutzung)'}, open(os.path.join(OUT, 'kulisse.json'), 'w'), separators=(',', ':'))
print('Kacheln', len(tiles), 'fertig')
