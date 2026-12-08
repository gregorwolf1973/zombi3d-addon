"""Alpenpanorama für die Kulisse (0.39.0): Silhouetten der Berge rund um Geretsried aus dem echten Höhenmodell Copernicus DEM GLO-30 (30 m), als Streifen 4096 × 256 (RGBA, Spalte = Himmelsrichtung
im Uhrzeigersinn ab Norden, Zeile = Höhenwinkel −1,5° … +8,5°). Fünf Entfernungsbänder (0,5–6, 6–15, 15–32, 32–60, 60–120 km), von hinten nach vorn gemalt, je ferner desto mehr Dunst; Schnee und Fels
nach Höhe; zum Horizont hin durchsichtig (dort liegt der Dunst der Kulisse). Beobachter: Ursprung der Karte (UTM32 E 684710, N 5305810), Augenhöhe 2 m über Gelände.
Quelle: Copernicus DEM GLO-30 (© DLR e. V. 2010–2014 und © Airbus Defence and Space GmbH 2014–2018, im Auftrag der EU/ESA; frei nutzbar mit Quellenangabe), AWS Open Data copernicus-dem-30m.
Aufruf: PIL_PFAD=<PIL> python3 -I tools/alpen_bauen.py [DEM-Ordner] [Ausgabeordner]   (DEM-Kacheln: Copernicus_DSM_COG_10_N47_00_E011_00_DEM.tif usw.; Speicherdeckel MemoryMax=3G)"""
import json, math, os, sys
sys.path.insert(0, os.environ.get('PIL_PFAD', os.path.expanduser('~/code/ahnen-werkzeuge/pil')))
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
HIER = os.path.dirname(os.path.abspath(__file__))
DEM = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/code/zombi3d-quellen/copernicus-dem')
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HIER, '..', 'zombi3d', 'client', 'welt', 'kulisse'); os.makedirs(OUT, exist_ok=True)
EC, NC = 684710.0, 5305810.0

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
for f in os.listdir(DEM):
    if not f.endswith('_DEM.tif'): continue
    ns, ew = f.split('_')[4], f.split('_')[6]
    lat0 = int(ns[1:]) * (1 if ns[0] == 'N' else -1); lon0 = int(ew[1:]) * (1 if ew[0] == 'E' else -1)
    im = Image.open(os.path.join(DEM, f)); kacheln[(lat0, lon0)] = (im.size, im.load())
print('DEM-Kacheln', sorted(kacheln))
def hoehe(lat, lon):
    k = kacheln.get((math.floor(lat), math.floor(lon)))
    if not k: return None
    (w, h), px = k
    c = min(w - 1, int((lon - math.floor(lon)) * w)); r = min(h - 1, int((math.floor(lat) + 1 - lat) * h))
    return px[c, r]
lat0, lon0 = utm_ll(EC, NC); h0 = (hoehe(lat0, lon0) or 600.0) + 2.0
print('Beobachter', round(lat0, 4), round(lon0, 4), 'Höhe', round(h0))
W, H = 4096, 256; W0, W1 = -1.5, 12.5; PXG = H / (W1 - W0)
BAENDER = [(500, 6000, 0.10), (6000, 15000, 0.24), (15000, 32000, 0.42), (32000, 60000, 0.60), (60000, 120000, 0.78)]
HAZE = (176, 198, 226); R_ERDE = 6371000.0; REFR = 0.13
def schritt(d): return 40 if d < 6000 else 80 if d < 15000 else 120 if d < 40000 else 220
img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); px = img.load()
mlat = 111320.0; mlon = 111320.0 * math.cos(math.radians(lat0))
def farbe(alt, haze):
    if alt > 2250: c = (238, 240, 244)       # Schnee und Firn
    elif alt > 1750: c = (150, 150, 152)     # Fels
    elif alt > 1100: c = (62, 84, 70)        # Nadelwald
    elif alt > 700: c = (78, 104, 70)        # Bergwald und Almen
    else: c = (96, 120, 78)                  # Vorland
    return tuple(int(c[k] * (1 - haze) + HAZE[k] * haze) for k in range(3))
ruecken = [[None] * len(BAENDER) for _ in range(W)]
hoechster = (0, 0)
for col in range(W):
    az = math.radians(360.0 * col / W); sa, ca = math.sin(az), math.cos(az)
    for b, (d0, d1, _) in enumerate(BAENDER):
        beste = None; d = d0
        while d <= d1:
            lat = lat0 + d * ca / mlat; lon = lon0 + d * sa / mlon; h = hoehe(lat, lon)
            if h is not None:
                ang = math.degrees(math.atan2(h - h0 - (d * d / (2 * R_ERDE)) * (1 - REFR), d))
                if beste is None or ang > beste[0]: beste = (ang, h, d)
            d += schritt(d)
        ruecken[col][b] = beste
        if beste and beste[0] > hoechster[0]: hoechster = (beste[0], beste[1], beste[2], col * 360.0 / W)
print('höchster Winkel', hoechster)
for b in range(len(BAENDER)):   # Rücken über drei Spalten glätten (Rasterstufen der Abtastung)
    wk = [ruecken[c][b] for c in range(W)]
    for c in range(W):
        n = [wk[(c + k) % W] for k in (-2, -1, 0, 1, 2) if wk[(c + k) % W]]
        if n and wk[c]: ruecken[c][b] = (sum(x[0] for x in n) / len(n), wk[c][1], wk[c][2])
UEBERHOEHUNG = [1.0, 1.2, 2.2, 3.2, 3.8]    # Höhenwinkel der ferneren Bänder werden gestreckt (aus 50 km wirken die Alpen sonst flach; Kulisse, kein Messbild)
for b in range(len(BAENDER) - 1, -1, -1):          # von hinten nach vorn, "über" gemischt
    haze = BAENDER[b][2]; ue = UEBERHOEHUNG[b]
    for col in range(W):
        r = ruecken[col][b]
        if not r: continue
        ang = r[0] * ue if r[0] > 0 else r[0]
        if ang < 0.0: continue
        zeile0 = int(round((W1 - ang) * PXG))
        for y in range(max(0, zeile0), H):
            wink = W1 - y / PXG
            if wink < -0.35: break
            tief = max(0.0, ang - wink) / ue; alt = r[1] - math.tan(math.radians(tief)) * r[2]
            c = farbe(alt, haze); a = (1.0 if wink > 0.55 else max(0.0, (wink + 0.35) / 0.9)) * (1.0 if y > zeile0 else 0.85)   # zum Horizont hin im Dunst verschwinden; die oberste Zeile weich
            o = px[col, y]; oa = o[3] / 255.0; na = a + oa * (1 - a)
            if na <= 0: continue
            px[col, y] = tuple(int((c[k] * a + o[k] * oa * (1 - a)) / na) for k in range(3)) + (int(na * 255),)
img.save(os.path.join(OUT, 'alpen.png'), optimize=True)
json.dump({'breite': W, 'hoehe': H, 'winkelUnten': W0, 'winkelOben': W1, 'beobachterHoehe': round(h0), 'hoechster': {'winkel': round(hoechster[0], 2), 'hoehe': round(hoechster[1]), 'abstandKm': round(hoechster[2] / 1000, 1), 'richtung': round(hoechster[3], 1)},
           'quelle': 'Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 und © Airbus Defence and Space GmbH 2014-2018, im Auftrag der EU und ESA)'}, open(os.path.join(OUT, 'alpen.json'), 'w'))
print('alpen.png fertig', os.path.getsize(os.path.join(OUT, 'alpen.png')) // 1024, 'KB')
