#!/usr/bin/env python3
"""Erzeugt daten/ aus den amtlichen Rohdaten (Bayerische Vermessungsverwaltung, CC BY 4.0).
Aufruf:  PYTHONPATH=<Ordner mit Pillow> python3 tools/welt_vorbereiten.py [Ausgabeordner]
Quelldaten (Bayern-Open-Data-Cache): Umgebungsvariable ZOMBI3D_QUELLDATEN
Ausschnitt: quadratisch um die Kartenmitte (UTM32 / EPSG:25832), Kantenlänge ZOMBI3D_GROESSE (Vorgabe 500 m, Vielfaches der Kachelbreite 250 m),
Ursprung ZOMBI3D_MITTE="E,N" (Vorgabe 684710,5305810; die Weltkoordinaten x/z zählen von hier), Südwestecke des Ausschnitts ZOMBI3D_SW="E,N"
(Vorgabe: Ursprung − Größe/2, d. h. der Ursprung liegt in der Mitte; seit 0.37.0 kann der Ursprung außermittig liegen). Kachel (i, j): i von West, j von Süd."""
import json, math, os, re, struct, sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

CACHE = os.environ.get('ZOMBI3D_QUELLDATEN', os.path.expanduser('~/code/zombies-addon/tools/luftbild/cache'))
HIER = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('ZOMBI3D_WELT', os.path.join(HIER, '..', 'zombi3d', 'client', 'welt')); os.makedirs(OUT, exist_ok=True)

KACHEL = 250.0
GR = float(os.environ.get('ZOMBI3D_GROESSE', '500'))
NK = int(round(GR / KACHEL))     # Kacheln je Seite
assert NK >= 1 and abs(NK * KACHEL - GR) < 1e-6, 'ZOMBI3D_GROESSE muss ein Vielfaches von 250 sein'
EC, NC = (float(v) for v in os.environ.get('ZOMBI3D_MITTE', '684710,5305810').split(','))
E0, N0 = (float(v) for v in os.environ['ZOMBI3D_SW'].split(',')) if os.environ.get('ZOMBI3D_SW') else (EC - GR / 2, NC - GR / 2)   # Südwestecke des Ausschnitts
XW, ZN = E0 - EC, -(N0 + GR - NC)   # Westrand (x) und Nordrand (z) im Weltmaß
RAST = 2.0                       # Höhenraster in m
NH = int(GR / RAST) + 1          # Stützstellen je Seite
RAND = 50.0                      # Luftbild-Rand zum Abtasten der Dachfarben

def lokal(e, n): return e - EC, -(n - NC)   # x = Ost, z = Süd (Norden = -z), rechtshändig mit y oben

# ---------- DGM1 -> 2 m Raster ----------
dgm = {}
def dgm_bild(kx, ky):
    if (kx, ky) not in dgm:
        im = Image.open(f'{CACHE}/bayern/dgm1/{kx}_{ky}.tif'); dgm[(kx, ky)] = (im.size, im.load())
    return dgm[(kx, ky)]
def dgm_pix(E, N):
    kx, ky = int(E // 1000), int(N // 1000)
    (w, h), px = dgm_bild(kx, ky)
    c = min(max(int(E - kx * 1000), 0), w - 1); r = min(max(int((ky * 1000 + 1000) - N), 0), h - 1)
    return px[c, r]
def dgm_hoehe(E, N):  # bilinear zwischen Pixelmitten
    fe, fn = E - 0.5, N - 0.5
    e0, n0 = math.floor(fe), math.floor(fn)
    te, tn = fe - e0, fn - n0
    c = lambda a, b: dgm_pix(a + 0.5, b + 0.5)
    return ((c(e0, n0) * (1 - te) + c(e0 + 1, n0) * te) * (1 - tn) +
            (c(e0, n0 + 1) * (1 - te) + c(e0 + 1, n0 + 1) * te) * tn)

print('DGM ...')
grid = []
for j in range(NH):
    N = N0 + GR - j * RAST          # Zeile 0 = Nord
    for i in range(NH):
        grid.append(dgm_hoehe(E0 + i * RAST, N))
zmin, zmax = min(grid), max(grid)
ZREF = round(dgm_hoehe(EC, NC), 2)   # Bezugshöhe: am Ursprung
print('Höhe', zmin, zmax, 'ZREF', ZREF)
with open(f'{OUT}/hoehe.bin', 'wb') as f:
    f.write(struct.pack(f'<{len(grid)}f', *[g - ZREF for g in grid]))

# ---------- Luftbild-Mosaik, je Kachel ein 2048-px-JPG (nah) und ein 512-px-JPG (fern, Eckkarte) ----------
print('Luftbild ...')
PXM = 5  # px je m
KLEIN = 512
mos_w = int((GR + 2 * RAND) * PXM)
mos = Image.new('RGB', (mos_w, mos_w))
mE0, mNtop = E0 - RAND, N0 + GR + RAND
for kx in range(int(mE0 // 1000), int((E0 + GR + RAND) // 1000) + 1):
    for ky in range(int((N0 - RAND) // 1000), int((N0 + GR + RAND) // 1000) + 1):
        p = f'{CACHE}/bayern/dop20rgb/32{kx}_{ky}.tif'
        if not os.path.exists(p): continue
        im = Image.open(p)
        # Überlappung der Kachel (km-Rechteck) mit dem Mosaikfenster
        e_a, e_b = max(mE0, kx * 1000), min(mE0 + mos_w / PXM, kx * 1000 + 1000)
        n_a, n_b = max(mNtop - mos_w / PXM, ky * 1000), min(mNtop, ky * 1000 + 1000)
        if e_a >= e_b or n_a >= n_b: continue
        box = (int(round((e_a - kx * 1000) * PXM)), int(round((ky * 1000 + 1000 - n_b) * PXM)),
               int(round((e_b - kx * 1000) * PXM)), int(round((ky * 1000 + 1000 - n_a) * PXM)))
        mos.paste(im.convert('RGB').crop(box), (int(round((e_a - mE0) * PXM)), int(round((mNtop - n_b) * PXM))))
mpx = mos.load()
for i in range(NK):
    for j in range(NK):
        e_a, n_b = E0 + i * KACHEL, N0 + (j + 1) * KACHEL
        x0, y0 = int((e_a - mE0) * PXM), int((mNtop - n_b) * PXM)
        aus = mos.crop((x0, y0, x0 + int(KACHEL * PXM), y0 + int(KACHEL * PXM))).resize((2048, 2048), Image.LANCZOS)
        aus.save(f'{OUT}/luftbild_{i}_{j}.jpg', quality=85, optimize=True)
        aus.resize((KLEIN, KLEIN), Image.LANCZOS).save(f'{OUT}/luftbild_{i}_{j}_klein.jpg', quality=82, optimize=True)

def dachfarbe(E, N):
    xs = int((E - mE0) * PXM); ys = int((mNtop - N) * PXM)
    r = g = b = n = 0
    for dx in range(-3, 4):
        for dy in range(-3, 4):
            x, y = xs + dx, ys + dy
            if 0 <= x < mos_w and 0 <= y < mos_w:
                p = mpx[x, y]; r += p[0]; g += p[1]; b += p[2]; n += 1
    return (r // n, g // n, b // n) if n else (150, 90, 70)

# ---------- LoD2 -> Häuser (Fassaden, Dächer, Fenster ...) siehe haeuser.py ----------
sys.path.insert(0, HIER)
import haeuser
def gelaende(x, z):   # Höhe relativ ZREF aus dem 2-m-Raster (wie im Browser)
    fc = min(max((x - XW) / RAST, 0), NH - 1.001); fr = min(max((z - ZN) / RAST, 0), NH - 1.001)
    c, r = int(fc), int(fr); tc, tr = fc - c, fr - r; i = r * NH + c
    return ((grid[i] * (1 - tc) + grid[i + 1] * tc) * (1 - tr) + (grid[i + NH] * (1 - tc) + grid[i + NH + 1] * tc) * tr) - ZREF
nh, ntri = haeuser.bauen(CACHE, E0, N0, GR, EC, NC, ZREF, dachfarbe, OUT, gelaende)
for alt in ('haeuser_pos.bin', 'haeuser_col.bin', 'haeuser.bin'):
    if os.path.exists(f'{OUT}/{alt}'): os.remove(f'{OUT}/{alt}')

# ---------- Bäume ----------
bl = json.load(open(f'{CACHE}/bayern/einzelbaeume/baeume_gebiet_125046.json'))
bm = []
for fid, e, n, dz, h in bl:
    if E0 - 5 <= e <= E0 + GR + 5 and N0 - 5 <= n <= N0 + GR + 5:
        x, z = lokal(e, n); bm.append([round(x, 1), round(z, 1), round(h, 1)])
json.dump(bm, open(f'{OUT}/baeume.json', 'w'), separators=(',', ':'))
print('Bäume', len(bm))

json.dump({'e0': E0, 'n0': N0, 'xw': XW, 'zn': ZN, 'groesse': GR, 'kachel': KACHEL, 'mitteE': EC, 'mitteN': NC, 'raster': RAST, 'nh': NH, 'zref': ZREF,
           'hmin': zmin - ZREF, 'hmax': zmax - ZREF, 'dreiecke': ntri, 'gebaeude': nh,
           **({'meer': {'y': round(float(os.environ['ZOMBI3D_MEER']) - ZREF, 2)}} if os.environ.get('ZOMBI3D_MEER') else {}),   # Wasserspiegel (gemeinsam/meer.mjs)
           **({'seen': [{**q_, 'y': round(q_['y'] - ZREF, 2)} for q_ in json.load(open(os.environ['ZOMBI3D_SEEN']))]} if os.environ.get('ZOMBI3D_SEEN') else {}),   # 25.12. kleine Seen mit eigenem Spiegel (gemeinsam/meer.mjs)
           **({'nadel': float(os.environ['ZOMBI3D_NADEL'])} if os.environ.get('ZOMBI3D_NADEL') else {}), 'quelle': os.environ.get('ZOMBI3D_QUELLE') or 'Geodaten © Bayerische Vermessungsverwaltung, CC BY 4.0'}, open(f'{OUT}/meta.json', 'w'), indent=1)
print('fertig')
