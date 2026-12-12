"""Alpenpanorama für die Kulisse (Paket J, 0.99.153): echtes Höhenrelief des Voralpenlandes und der Alpen rund um Geretsried aus Copernicus DEM GLO-30 (30 m), als Streifen 8192 × 256 (RGBA, Spalte = Himmelsrichtung
im Uhrzeigersinn ab Norden, Zeile = Höhenwinkel −1,0° … +10,0°).
Anders als die Bänder-Fassung (0.39.0) wird jede Spalte als Höhenfeld von vorn nach hinten gezeichnet (Voxel-Verfahren, Sichtlinie über das DEM mit Erdkrümmung und Refraktion): Was näher liegt, verdeckt Ferneres genau so wie
im Gelände (vorn dunkle bewaldete Voralpen Blomberg/Herzogstand/Benediktenwand, dahinter Karwendel und Wetterstein mit Zugspitze, ganz hinten Zillertaler/Stubaier). Je Sichtpunkt: Geländeneigung → Fels statt Wald/Schnee,
Schneegrenze mit unregelmäßiger Kante (nur oben, an Steilwänden weniger), Licht aus WSW (Hangschattierung aus der DEM-Neigung), Luftperspektive nach Entfernung und Höhe (je ferner, desto blasser und bläulicher; Gipfel über der Dunstschicht klarer).
Zum Horizont hin durchsichtig (dort liegt der Dunst der Kulisse). Höhenwinkel über dem Horizont sind überhöht (ÜBERHOEHUNG), weil die Alpen aus 30–60 km mit der 60°-Spielkamera sonst flach wirken (Kulisse, kein Messbild). Beobachter: Ursprung der Karte (UTM32 E 684710, N 5305810), Augenhöhe 2 m über Gelände.
Quelle: Copernicus DEM GLO-30 (© DLR e. V. 2010–2014 und © Airbus Defence and Space GmbH 2014–2018, im Auftrag der EU/ESA; frei nutzbar mit Quellenangabe), AWS Open Data copernicus-dem-30m.
Aufruf: PIL_PFAD=<PIL> python3 -I tools/alpen_bauen.py [DEM-Ordner] [Ausgabeordner]   (DEM-Kacheln: Copernicus_DSM_COG_10_N47_00_E011_00_DEM.tif usw.; Speicherdeckel MemoryMax=6G, 8 Prozesse)"""
import json, math, os, sys
from multiprocessing import Pool
sys.path.insert(0, os.environ.get('PIL_PFAD', os.path.expanduser('~/code/ahnen-werkzeuge/pil')))
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HIER = os.path.dirname(os.path.abspath(__file__))
DEM = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/code/zombi3d-quellen/copernicus-dem')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HIER, '..', 'zombi3d', 'client', 'welt', 'kulisse')
EC, NC = 684710.0, 5305810.0
W, H = 8192, 256; W0, W1 = -1.0, 10.0; SS = 2; HS = H * SS; PXG = HS / (W1 - W0)   # SS: Überabtastung in der Höhe (Kantenglättung)
D_AB, D_BIS = 3500.0, 130000.0
R_ERDE = 6371000.0; REFR = 0.13
UEBERHOEHUNG = 3.0   # (2.4 bis 11.12., Gregor: „etwas größer“) Höhenüberhöhung der Ferne; nahe Hügel (unter 8 km) bleiben unverändert, dazwischen glatter Übergang
HAZE = (172, 196, 226)             # Dunstfarbe am Tag (die Kulisse färbt sie zur Tageszeit um)
SONNE = None                        # unten gesetzt
LUFT_LAENGE = 34000.0               # m: e-Fall des Durchblicks

def utm_ll(E, N, zone=32):   # UTM (ETRS89/WGS84) → Breite, Länge in Grad
    a, f = 6378137.0, 1 / 298.257222101; e2 = f * (2 - f); ep2 = e2 / (1 - e2); k0 = 0.9996
    x = E - 500000.0; M = N / k0; mu = M / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu) + (151 * e1 ** 3 / 96) * math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * math.sin(8 * mu)
    sn, cs, tn = math.sin(p), math.cos(p), math.tan(p); n1 = a / math.sqrt(1 - e2 * sn ** 2); t1 = tn ** 2; c1 = ep2 * cs ** 2; r1 = a * (1 - e2) / (1 - e2 * sn ** 2) ** 1.5; d = x / (n1 * k0)
    lat = p - (n1 * tn / r1) * (d ** 2 / 2 - (5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4 / 24 + (61 + 90 * t1 + 298 * c1 + 45 * t1 ** 2 - 252 * ep2 - 3 * c1 ** 2) * d ** 6 / 720)
    lon = (d - (1 + 2 * t1 + c1) * d ** 3 / 6 + (5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) * d ** 5 / 120) / cs
    return math.degrees(lat), 6 * zone - 183 + math.degrees(lon)

kacheln = {}
def laden():
    for f in os.listdir(DEM):
        if not f.endswith('_DEM.tif'): continue
        ns, ew = f.split('_')[4], f.split('_')[6]
        lat0 = int(ns[1:]) * (1 if ns[0] == 'N' else -1); lon0 = int(ew[1:]) * (1 if ew[0] == 'E' else -1)
        im = Image.open(os.path.join(DEM, f)); kacheln[(lat0, lon0)] = (im.size, im.load())
def hoehe(lat, lon):   # einfacher Nachbarwert (nur für den Beobachter)
    k = kacheln.get((math.floor(lat), math.floor(lon)))
    if not k: return None
    (w, h), px = k
    return px[min(w - 1, int((lon - math.floor(lon)) * w)), min(h - 1, int((math.floor(lat) + 1 - lat) * h))]

def glatt(a, b, x):
    t = (x - a) / (b - a); t = 0.0 if t < 0 else 1.0 if t > 1 else t
    return t * t * (3 - 2 * t)
def mix(c1, c2, t): return (c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t)
def hasch(i, j):
    n = (i * 374761393 + j * 668265263) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0
def rausch(x, y):   # Wertrauschen 0…1, glatt
    i, j = math.floor(x), math.floor(y); fx, fy = x - i, y - j; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    a, b, c, d = hasch(i, j), hasch(i + 1, j), hasch(i, j + 1), hasch(i + 1, j + 1)
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy

WALD = (28, 46, 44); WALD2 = (40, 58, 46); WIESE = (92, 112, 70); ALM = (102, 106, 82); FELS = (118, 113, 108); FELS2 = (92, 90, 90); SCHNEE = (248, 249, 252)
# Licht aus WSW, 32° hoch (Hänge mit Blick nach Norden, die man vom Vorland sieht, liegen im Schatten; Grate, Ost- und Westflanken im Licht)
SAZ = math.radians(250.0); SEL = math.radians(32.0)
SX, SY, SZ = math.cos(SEL) * math.sin(SAZ), math.cos(SEL) * math.cos(SAZ), math.sin(SEL)
def farbe(alt, steil, nx, ny, d, E, N):
    """Flächenfarbe eines Sichtpunkts: Höhe, Steilheit (Anstieg/Strecke), Hangrichtung, Entfernung, Ort (Rauschen)."""
    r1 = rausch(E / 140.0, N / 140.0); r2 = rausch(E / 600.0 + 7.3, N / 600.0 - 2.1)
    c = mix(WIESE, mix(WALD, WALD2, r1), glatt(650.0, 950.0, alt))
    c = mix(c, mix(ALM, FELS2, r1), glatt(1450.0 + 150 * r2, 1850.0 + 150 * r2, alt))
    c = mix(c, mix(FELS, FELS2, r1 * 0.7), glatt(1700.0, 2300.0, alt) * 0.7)
    fels = glatt(0.75, 1.25, steil) * glatt(900.0, 1500.0, alt) * (0.8 + 0.2 * r1)
    c = mix(c, mix(FELS, FELS2, r1), fels)
    grenze = 1900.0 + 260.0 * (r2 - 0.5) + 110.0 * (rausch(E / 55.0, N / 55.0) - 0.5)
    schnee = glatt(grenze, grenze + 260.0, alt) * (1.0 - 0.8 * glatt(0.95, 1.7, steil))
    c = mix(c, SCHNEE, schnee)
    # Hangschattierung aus der Neigung (nx, ny: Hang steigt nach Osten/Norden an)
    nl = math.sqrt(nx * nx + ny * ny + 1.0); lam = max(0.0, (-nx * SX - ny * SY + SZ) / nl)
    licht = (0.50 + 0.72 * lam, 0.55 + 0.67 * lam, 0.70 + 0.58 * lam) if schnee > 0.5 else (0.38 + 0.82 * lam, 0.43 + 0.74 * lam, 0.56 + 0.62 * lam)   # Schatten bläulich
    c = (min(255.0, c[0] * licht[0]), min(255.0, c[1] * licht[1]), min(255.0, c[2] * licht[2]))
    # Luftperspektive: ferner = blasser und bläulicher; Gipfel über der Dunstschicht etwas klarer
    dunst = (1.0 - math.exp(-d / LUFT_LAENGE)) * (1.0 - 0.38 * glatt(1100.0, 2900.0, alt)); dunst = min(0.93, max(0.3 + 0.1 * glatt(3500.0, 12000.0, d), dunst * 1.08))
    return mix(c, HAZE, dunst)

def spalte(col):
    az = math.radians(360.0 * (col + 0.5) / W); sa, ca = math.sin(az), math.cos(az)
    px_r = [None] * HS; oben = HS   # oben: kleinste schon bemalte Zeile
    d = D_AB; ang_max = -90.0
    mlat = 111320.0; mlon = 111320.0 * math.cos(math.radians(LAT0))
    while d <= D_BIS and oben > 0:
        lat = LAT0 + d * ca / mlat; lon = LON0 + d * sa / mlon
        k = kacheln.get((math.floor(lat), math.floor(lon)))
        if k:
            (w, h), px = k
            fx = (lon - math.floor(lon)) * w - 0.5; fy = (math.floor(lat) + 1 - lat) * h - 0.5
            c0 = max(0, min(w - 2, int(math.floor(fx)))); r0 = max(0, min(h - 2, int(math.floor(fy)))); tx = min(1.0, max(0.0, fx - c0)); ty = min(1.0, max(0.0, fy - r0))
            a, b, cc, dd = px[c0, r0], px[c0 + 1, r0], px[c0, r0 + 1], px[c0 + 1, r0 + 1]
            alt = (a * (1 - tx) + b * tx) * (1 - ty) + (cc * (1 - tx) + dd * tx) * ty
            gx = ((b - a) * (1 - ty) + (dd - cc) * ty) / (mlon / w); gy = -((cc - a) * (1 - tx) + (dd - b) * tx) / (mlat / h)   # nach Osten bzw. Norden
            dh = alt - H0 - (d * d / (2 * R_ERDE)) * (1 - REFR)
            if dh > 0: dh *= 1.0 + (UEBERHOEHUNG - 1.0) * glatt(9000.0, 45000.0, d)
            we = math.degrees(math.atan2(dh, d))
            zeile = int(math.floor((W1 - we) * PXG))
            if zeile < oben:
                E = EC + d * sa; N = NC + d * ca
                f = farbe(alt, math.hypot(gx, gy), gx, gy, d, E, N)
                a_ = 1.0
                for y in range(max(0, zeile), oben):
                    wink = W1 - (y + 0.5) / PXG
                    if wink < -0.45: break
                    al = 1.0 if wink > 0.5 else max(0.0, (wink + 0.45) / 0.95)
                    px_r[y] = (f[0], f[1], f[2], al)
                oben = max(0, zeile)
        d += max(28.0, d * 0.0028)
    # Überabtastung zusammenfassen (Deckkraft gewichtet)
    aus = []
    for y in range(H):
        s = [px_r[y * SS + i] for i in range(SS)]; al = sum(p[3] if p else 0.0 for p in s) / SS
        if al <= 0: aus.append((0, 0, 0, 0)); continue
        r = sum(p[0] * p[3] for p in s if p) / (al * SS); g = sum(p[1] * p[3] for p in s if p) / (al * SS); bb = sum(p[2] * p[3] for p in s if p) / (al * SS)
        aus.append((int(r), int(g), int(bb), int(al * 255)))
    return col, aus

def start():
    global LAT0, LON0, H0
    laden(); LAT0, LON0 = utm_ll(EC, NC); H0 = (hoehe(LAT0, LON0) or 600.0) + 2.0
def sp(col): return spalte(col)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    start(); print('DEM-Kacheln', sorted(kacheln), 'Beobachter', round(LAT0, 4), round(LON0, 4), 'Höhe', round(H0))
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); px = img.load(); hoechster = (-9, 0, 0)
    with Pool(int(os.environ.get('PROZESSE', 8)), initializer=start) as p:
        for i, (col, aus) in enumerate(p.imap_unordered(sp, range(W), chunksize=16)):
            for y, v in enumerate(aus): px[col, y] = v
            if i % 1024 == 0: print(i, flush=True)
    img.save(os.path.join(OUT, 'alpen.png'), optimize=True)
    img.resize((2048, 128), Image.LANCZOS).save(os.path.join(OUT, 'alpen_klein.png'), optimize=True)   # Sparmodus (Tablet/Handy): 1 MB statt 8 MB Grafikspeicher
    # höchster sichtbarer Winkel (für die Beschreibung): oberste nicht durchsichtige Zeile
    top = None
    for col in range(W):
        for y in range(H):
            if px[col, y][3] > 200:
                wk = W1 - y * (W1 - W0) / H
                if top is None or wk > top[0]: top = (wk, col * 360.0 / W)
                break
    json.dump({'breite': W, 'hoehe': H, 'winkelUnten': W0, 'winkelOben': W1, 'ueberhoehung': UEBERHOEHUNG, 'beobachterHoehe': round(H0), 'hoechster': {'winkel': round(top[0], 2), 'richtung': round(top[1], 1)},
               'quelle': 'Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 und © Airbus Defence and Space GmbH 2014-2018, im Auftrag der EU und ESA)'}, open(os.path.join(OUT, 'alpen.json'), 'w'))
    print('alpen.png fertig', os.path.getsize(os.path.join(OUT, 'alpen.png')) // 1024, 'KB', 'höchster', top)
