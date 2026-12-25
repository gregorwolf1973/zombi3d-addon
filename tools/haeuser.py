"""Gebäude-Aufbau für den Geretsried-3D-Prototyp (wird von vorbereiten.py aufgerufen).
Liest LoD2-CityGML (Ground/Wall/Roof), erzeugt echte Fassaden mit Fensterlöchern + Laibung, Dächer mit Überstand,
Stirnbrett, Untersicht, Dachrinne, Attika, Balkone, Vordächer ... und Instanzlisten (Fenster, Türen, Läden).
Alle Koordinaten lokal: x = Ost, z = Süd, y oben (Ursprung UTM32 E 684710 / N 5305810, Höhe minus ZREF).
Wand-UVs in Metern (Länge entlang der Wand, Höhe über Gebäudegrund).
Danach immer `node tools/wandluecken_schliessen.mjs` laufen lassen: Wandstücke bis 30 cm (w.L > 0.3) fehlen hier, sonst sieht man durch die Hauswand (16.12.).
Danach `node tools/rathaus_bauen.mjs`: Wandöffnungen, Dachfarbe und Fenster des Rathauses (Plan in zombi3d/gemeinsam/rathaus.mjs), sonst passen die Zierteile aus client/rathaus.mjs nicht (16.12.).
Ausgabe seit 0.36.0 je Weltkachel (250 m): kacheln/h_<i>_<j>.bin = Netze der Häuser, deren Mitte in der Kachel liegt (i von West, j von Süd, Nummer i*n+j);
haeuser_inst.bin = alle Fenster, Läden, Türen und Tore der Welt in Bau-Reihenfolge (i_*) samt Kachelnummer (t_*). Format: gemeinsam/binaer.mjs."""
import json, math, os, random, re, struct

KACHEL = 250.0       # m: Kachelbreite (wie meta.kachel, tools/welt_vorbereiten.py)

SAFEHOUSE_ID = os.environ.get('ZOMBI3D_SAFEHOUSE') or 'DEBY_LOD2_4533522'   # Kirche (LoD2-Gebäude-Id), siehe tools/innen_vorbereiten.mjs HALLEN

UEBER = 0.6          # Dachüberstand (m)
DICKE = 0.22         # Dachstärke (m)
SOCKEL = 0.5

PUTZ = [((241, 239, 232), 22), ((238, 226, 198), 20), ((242, 228, 164), 14), ((216, 182, 116), 10),
        ((208, 208, 203), 17), ((234, 204, 200), 17)]   # weiß, creme, hellgelb, ocker, hellgrau, zartrosa
RAHMEN = [(242, 241, 236), (84, 55, 38), (62, 66, 72)]            # weiß, dunkelbraun, anthrazit
LADEN = [(66, 104, 64), (104, 64, 38), (196, 156, 104)]            # grün, braun, naturfarben
TUER = [(104, 64, 40), (236, 234, 228), (64, 68, 74), (60, 92, 70), (120, 40, 36)]
HOLZ = [(150, 108, 70), (108, 74, 48), (176, 138, 96)]
KRIM = os.environ.get('ZOMBI3D_AUSLAND') == '1'   # 25.12. LVL3 Kertsch: bunt gestrichene Privathäuser statt bayerischer (kein Balkon, keine Holzverschalung), Schuppen aus Mauerwerk oder Blech
KRIM_PUTZ = [((226, 168, 158), 13), ((158, 192, 208), 12), ((132, 186, 180), 9), ((230, 202, 132), 14), ((234, 231, 220), 18), ((172, 198, 156), 9), ((214, 198, 168), 12), ((170, 166, 158), 7), ((206, 142, 104), 6)]
KRIM_FEST = {'KRT_105939292': (231, 192, 88), 'KRT_107107291': (224, 176, 140), 'KRT_582318528': (150, 189, 204), 'KRT_110899600': (227, 199, 131), 'KRT_121758726': (215, 205, 178)}   # Lukaskirche, Hotel Meridian, Kindergärten, Schule 7 (Töne so gewählt, dass krimStil weiße Ecken und heilen Putz liefert)
KRIM_RAHMEN = [(242, 241, 236), (242, 241, 236), (70, 116, 170), (74, 128, 92), (112, 74, 50)]
KRIM_LADEN = [(58, 102, 156), (62, 116, 82), (226, 226, 218), (112, 74, 48)]
KRIM_BLECH = [(122, 78, 56), (96, 120, 140), (88, 116, 92), (150, 146, 138), (134, 96, 70), (110, 64, 48)]
BLECH = [(205, 208, 210), (150, 156, 160), (112, 126, 142), (118, 138, 118), (190, 186, 172)]

# ---------------------------------------------------------------- Vektoren
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def mul(a, s): return (a[0] * s, a[1] * s, a[2] * s)
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def vlen(a): return math.sqrt(dot(a, a))
def norm(a):
    l = vlen(a); return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-12 else (0.0, 1.0, 0.0)
def newell(pts):
    nx = ny = nz = 0.0
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1])
    return (nx, ny, nz)
def segdist(p, a, b):
    ab = sub(b, a); l2 = dot(ab, ab)
    t = max(0.0, min(1.0, dot(sub(p, a), ab) / l2)) if l2 > 1e-12 else 0.0
    return vlen(sub(p, add(a, mul(ab, t))))
def segdist2(x, z, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
    t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2)) if l2 > 1e-12 else 0.0
    return math.hypot(x - (ax + dx * t), z - (az + dz * t))
def in_ring(ring, x, z):
    d = False
    for i in range(len(ring)):
        xi, zi = ring[i]; xj, zj = ring[i - 1]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi: d = not d
    return d
def in_poly2(poly, u, v):
    d = False
    for i in range(len(poly)):
        ui, vi = poly[i]; uj, vj = poly[i - 1]
        if (vi > v) != (vj > v) and u < (uj - ui) * (v - vi) / (vj - vi) + ui: d = not d
    return d
def hashf(*a):
    h = 2166136261
    for x in a:
        h = ((h ^ (int(x) & 0xffffffff)) * 16777619) & 0xffffffff
    return h

def triangulieren(ring):
    """ring = [(x,y,z)] -> Dreiecksindizes (Ohrenschneiden in der dominanten Ebene)"""
    n = len(ring)
    if n < 3: return []
    nx, ny, nz = newell(ring)
    ax = max(range(3), key=lambda k: abs((nx, ny, nz)[k]))
    u, v = [k for k in range(3) if k != ax]
    P = [(p[u], p[v]) for p in ring]
    area = sum(P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1] for i in range(n))
    idx = list(range(n))
    if area < 0: idx.reverse()
    tris = []
    def cr(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    def drin(p, a, b, c): return cr(a, b, p) >= -1e-9 and cr(b, c, p) >= -1e-9 and cr(c, a, p) >= -1e-9
    guard = 0
    while len(idx) > 3 and guard < 10000:
        guard += 1; ok = False
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            a, b, c = P[i0], P[i1], P[i2]
            if cr(a, b, c) <= 1e-9: continue
            if any(drin(P[j], a, b, c) for j in idx if j not in (i0, i1, i2) and P[j] not in (a, b, c)): continue
            tris.append((i0, i1, i2)); del idx[k]; ok = True; break
        if not ok: break
    if len(idx) == 3: tris.append(tuple(idx))
    return tris

# ---------------------------------------------------------------- Netz
class Netz:
    def __init__(s, ex=False):
        s.pos = []; s.nrm = []; s.uv = []; s.col = []; s.ex = []; s.idx = []; s.hasex = ex
    def _v(s, p, uv, n, col, ex):
        nn = [int(round(k * 127)) for k in norm(n)]
        base = len(s.pos) // 3
        for q, t in zip(p, uv):
            s.pos.extend(q); s.nrm.extend(nn); s.uv.extend(t); s.col.extend(col)
            if s.hasex: s.ex.extend(ex)
        return base
    def tri(s, p, uv, n, col, ex=None):
        a, b, c = p
        base = s._v(p, uv, n, col, ex)
        s.idx.extend([base, base + 1, base + 2] if dot(cross(sub(b, a), sub(c, a)), n) >= 0 else [base, base + 2, base + 1])
    def quad(s, p, uv, n, col, ex=None):
        base = s._v(p, uv, n, col, ex)
        ok = dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), n) >= 0
        s.idx.extend(base + k for k in ((0, 1, 2, 0, 2, 3) if ok else (0, 2, 1, 0, 3, 2)))
    def n(s): return len(s.idx) // 3

def jitter(rng, c, a=5):
    return tuple(max(0, min(255, int(k + rng.uniform(-a, a)))) for k in c)

# ---------------------------------------------------------------- Wand
class Wand:
    def __init__(s, pts, zg, rings):
        s.zg = zg
        N = newell(pts); s.Np = norm(N)
        nh = (s.Np[0], 0.0, s.Np[2]); s.nhl = vlen(nh)
        s.ok = s.nhl > 0.4
        if not s.ok: return
        s.n = norm(nh)
        # Außenrichtung: Probe außerhalb der Grundrisse des Gebäudes; sonst die CityGML-Orientierung behalten
        c = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts), sum(p[2] for p in pts) / len(pts))
        pa = in_any(rings, c[0] + s.n[0] * 0.25, c[2] + s.n[2] * 0.25)
        pb = in_any(rings, c[0] - s.n[0] * 0.25, c[2] - s.n[2] * 0.25)
        if pa and not pb: s.n = mul(s.n, -1); s.Np = mul(s.Np, -1)
        s.t = (s.n[2], 0.0, -s.n[0])      # nach rechts, vom Betrachter außen gesehen
        s.o = c
        s.pts = pts
        s.poly = [(dot(sub(p, c), s.t), p[1] - zg) for p in pts]
        s.umin = min(p[0] for p in s.poly); s.umax = max(p[0] for p in s.poly)
        s.L = s.umax - s.umin
        vs = [p[1] for p in s.poly]
        s.vmax = max(vs)
        oben = [v for v in vs if v > 0.5]
        s.eave = min(oben) if oben else s.vmax
        s.giebel = (s.vmax - s.eave) > 0.9 and len(oben) >= 3
        s.mitte = (c[0], c[2])
        s.zentrum = (s.umin + s.umax) / 2
        s.cu = dot(sub(c, c), s.t)
    def P(s, u, v, d=0.0):
        y = v + s.zg
        dpl = -s.Np[1] * (y - s.o[1]) / s.nhl
        return (s.o[0] + s.t[0] * u + s.n[0] * (dpl + d), y, s.o[2] + s.t[2] * u + s.n[2] * (dpl + d))
    def world_xz(s, u, d=0.0):
        return (s.o[0] + s.t[0] * u + s.n[0] * d, s.o[2] + s.t[2] * u + s.n[2] * d)

def in_any(rings, x, z):
    return any(in_ring(r, x, z) for r in rings)

def passt(w, u0, u1, v0, v1, mu=0.5, mv=0.35, unten=True):
    """Rechteck mit Rand liegt vollständig in der Wandfläche (Eck- und Kantenproben)"""
    a, b, c, d = u0 - mu, u1 + mu, (v0 - (mv if unten else 0)), v1 + mv
    um, vm = (a + b) / 2, (c + d) / 2
    for p in ((a, c), (b, c), (a, d), (b, d), (um, c), (um, d), (a, vm), (b, vm), (um, vm)):
        if not in_poly2(w.poly, p[0], max(p[1], 0.0) if not unten else p[1]): return False
    return c >= -0.01 or not unten

def ueberlappt(r, liste, rand=0.25):
    for q in liste:
        if r[0] - rand < q[1] and r[1] + rand > q[0] and r[2] - rand < q[3] and r[3] + rand > q[2]: return True
    return False

# Zerlegung der Wandfläche in Trapeze, Löcher für Öffnungen
def zerlegen(poly, rects):
    us = set(round(p[0], 4) for p in poly)
    for r in rects: us.add(round(r[0], 4)); us.add(round(r[1], 4))
    us = sorted(us)
    out = []
    n = len(poly)
    for ua, ub in zip(us, us[1:]):
        if ub - ua < 1e-4: continue
        um = (ua + ub) / 2
        kr = []
        for i in range(n):
            a, b = poly[i], poly[(i + 1) % n]
            if abs(a[0] - b[0]) < 1e-9: continue
            if min(a[0], b[0]) <= um <= max(a[0], b[0]):
                kr.append((a[1] + (um - a[0]) / (b[0] - a[0]) * (b[1] - a[1]), a, b))
        kr.sort(key=lambda c: c[0])
        def fn(c):
            _, a, b = c
            return lambda u: a[1] + (u - a[0]) / (b[0] - a[0]) * (b[1] - a[1])
        rs = sorted([r for r in rects if r[0] - 1e-6 <= um <= r[1] + 1e-6], key=lambda r: r[2])
        for k in range(0, len(kr) - 1, 2):
            low, high = fn(kr[k]), fn(kr[k + 1])
            cur = low
            for r in rs:
                if r[2] < low(um) - 0.01 or r[3] > high(um) + 0.01: continue
                top = (lambda vv: (lambda u: vv))(r[2])
                out.append((ua, ub, cur, top)); cur = (lambda vv: (lambda u: vv))(r[3])
            out.append((ua, ub, cur, high))
    res = []
    for ua, ub, lo, hi in out:
        a0, a1, b0, b1 = lo(ua), lo(ub), hi(ua), hi(ub)
        if (b0 - a0) < 1e-3 and (b1 - a1) < 1e-3: continue
        if (b0 - a0) < -1e-3 or (b1 - a1) < -1e-3: continue
        res.append(((ua, a0), (ub, a1), (ub, b1), (ua, b0)))
    return res

# ---------------------------------------------------------------- Straßen / TN
def lese_strassen(basis, EC, NC):
    segs = []
    for f in ('AX_Strassenachse', 'AX_Fahrbahnachse', 'AX_Fahrwegachse'):
        p = f'{basis}/basisdlm/{f}.gml'
        if not os.path.exists(p): continue
        t = open(p, encoding='utf-8').read()
        for m in re.finditer(r'<gml:posList[^>]*>([^<]*)</gml:posList>', t):
            v = [float(x) for x in m.group(1).split()]
            pts = [(v[i] - EC, -(v[i + 1] - NC)) for i in range(0, len(v) - 1, 2)]
            for a, b in zip(pts, pts[1:]): segs.append((a[0], a[1], b[0], b[1]))
    return segs

def nächster_strassenpunkt(segs, x, z):
    best = (1e9, None)
    for ax, az, bx, bz in segs:
        dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2)) if l2 > 1e-12 else 0.0
        qx, qz = ax + dx * t, az + dz * t; d = math.hypot(x - qx, z - qz)
        if d < best[0]: best = (d, (qx, qz, dx, dz))
    return best

def lese_tn(basis, E0, N0, GR, rand=60):
    """ALKIS Tatsächliche Nutzung: Polygone im Ausschnitt -> [(nutzart, bez, ringe)]"""
    pfad = f'{basis}/tn/shp/Nutzung'
    if not os.path.exists(pfad + '.shp'): return []
    shp = open(pfad + '.shp', 'rb').read(); shx = open(pfad + '.shx', 'rb').read()
    dbf = open(pfad + '.dbf', 'rb')
    n, hl, rl = struct.unpack('<IHH', open(pfad + '.dbf', 'rb').read(12)[4:12])
    felder = []; hd = open(pfad + '.dbf', 'rb').read(hl); i = 32; off = 1
    while hd[i] != 0x0d:
        nm = hd[i:i + 11].split(b'\0')[0].decode(); ln = hd[i + 16]; felder.append((nm, off, ln)); off += ln; i += 32
    fo = {nm: (o, l) for nm, o, l in felder}
    res = []
    for k in range((len(shx) - 100) // 8):
        o, _ = struct.unpack('>ii', shx[100 + k * 8:108 + k * 8]); o *= 2
        typ = struct.unpack('<i', shp[o + 8:o + 12])[0]
        if typ != 5: continue
        x0, y0, x1, y1 = struct.unpack('<4d', shp[o + 12:o + 44])
        if x1 < E0 - rand or x0 > E0 + GR + rand or y1 < N0 - rand or y0 > N0 + GR + rand: continue
        np_, npt = struct.unpack('<2i', shp[o + 44:o + 52])
        parts = struct.unpack(f'<{np_}i', shp[o + 52:o + 52 + 4 * np_])
        po = o + 52 + 4 * np_
        pts = struct.unpack(f'<{2 * npt}d', shp[po:po + 16 * npt])
        ringe = []
        for a in range(np_):
            s0 = parts[a]; s1 = parts[a + 1] if a + 1 < np_ else npt
            ringe.append([(pts[2 * j], pts[2 * j + 1]) for j in range(s0, s1)])
        dbf.seek(hl + k * rl)
        rec = dbf.read(rl)
        g = lambda nm: rec[fo[nm][0]:fo[nm][0] + fo[nm][1]].decode('utf-8', 'replace').strip()
        res.append((g('nutzart'), g('bez'), ringe))
    return res

# ---------------------------------------------------------------- Hauptfunktion
def lod2_dateien(E0, N0, GR):
    """LoD2-Kacheln (2 x 2 km, Name = Südwestecke in km), die den Ausschnitt berühren. Reihenfolge fest (Ost vor West, Süd vor Nord):
    sie bestimmt die Haus-Nummern."""
    es = range(int((E0 + GR) // 2000) * 2, int(E0 // 2000) * 2 - 1, -2)
    ns = range(int(N0 // 2000) * 2, int((N0 + GR) // 2000) * 2 + 1, 2)
    return [f'{e}_{n}.gml' for e in es for n in ns]

def bauen(CACHE, E0, N0, GR, EC, NC, ZREF, dachfarbe, OUT, gelaende, log=print):
    def lokal(e, n): return e - EC, -(n - NC)
    segs = lese_strassen(f'{CACHE}/bayern', EC, NC)
    tn = lese_tn(f'{CACHE}/bayern', E0, N0, GR)
    gew_tn = [(r, a) for a, b, ringe in tn if a.startswith('Industrie') or b.startswith('Industrie') for r in ringe[:1] for a in [a]]
    log('Straßensegmente', len(segs), 'TN-Objekte', len(tn))

    re_geb = re.compile(r'<bldg:Building .*?</bldg:Building>', re.S)
    re_bs = re.compile(r'<bldg:(Ground|Wall|Roof|OuterCeiling|OuterFloor|Closure)Surface .*?</bldg:\1Surface>', re.S)
    re_pl = re.compile(r'<gml:exterior>\s*<gml:LinearRing>\s*<gml:posList>([^<]*)</gml:posList>')
    re_id = re.compile(r'gml:id="([^"]+)"')
    re_fn = re.compile(r'<bldg:function>(.*?)</bldg:function>')
    geb = []
    for gml in lod2_dateien(E0, N0, GR):
        txt = open(f'{CACHE}/lod2/{gml}', encoding='utf-8').read()
        for m in re_geb.finditer(txt):
            b = m.group(0)
            fl = []
            for s in re_bs.finditer(b):
                for pl in re_pl.finditer(s.group(0)):
                    v = [float(x) for x in pl.group(1).split()]
                    pts = [(v[k], v[k + 1], v[k + 2]) for k in range(0, len(v) - 2, 3)]
                    if len(pts) > 1 and pts[0] == pts[-1]: pts = pts[:-1]
                    if len(pts) >= 3: fl.append((s.group(1), pts))
            gr = [p for t, p in fl if t == 'Ground']
            if not gr: continue
            allp = [q for t, p in fl for q in p]
            if max(q[0] for q in allp) < E0 or min(q[0] for q in allp) > E0 + GR or max(q[1] for q in allp) < N0 or min(q[1] for q in allp) > N0 + GR: continue
            fm = re_fn.search(b); fn = fm.group(1) if fm else ''
            idm = re_id.search(b)
            geb.append(dict(id=idm.group(1) if idm else str(len(geb)), fn=fn, fl=fl, gr=gr))
        del txt

    # Grundrisse (lokal) und Raster zum schnellen Nachbarschaftstest
    CELLG = 16.0
    gitter = {}
    for bi, B in enumerate(geb):
        B['rings'] = [[lokal(q[0], q[1]) for q in g] for g in B['gr']]
        xs = [p[0] for r in B['rings'] for p in r]; zs = [p[1] for r in B['rings'] for p in r]
        B['bb'] = (min(xs), max(xs), min(zs), max(zs))
        for cx in range(int((B['bb'][0] - 2) // CELLG), int((B['bb'][1] + 2) // CELLG) + 1):
            for cz in range(int((B['bb'][2] - 2) // CELLG), int((B['bb'][3] + 2) // CELLG) + 1):
                gitter.setdefault((cx, cz), []).append(bi)
    def belegt(x, z, tol=0.0):
        for bi in gitter.get((int(x // CELLG), int(z // CELLG)), ()):
            B = geb[bi]; bb = B['bb']
            if x < bb[0] - tol or x > bb[1] + tol or z < bb[2] - tol or z > bb[3] + tol: continue
            for r in B['rings']:
                if in_ring(r, x, z): return True
                if tol and any(segdist2(x, z, r[i - 1][0], r[i - 1][1], r[i][0], r[i][1]) < tol for i in range(len(r))): return True
        return False

    NK = int(round(GR / KACHEL))
    netze = {}                                   # Kachelnummer -> (Wand, Dach, Flachdach, Holz, Metall)
    inst = {k: [] for k in ('fenster', 'laden', 'tuer', 'tor')}
    inst_kachel = {k: [] for k in inst}
    info = []
    stat = dict(wohn=0, garage=0, neben=0, gewerbe=0, bay=0, fenster=0, balkon=0, tueren=0, tore=0)

    for B in geb:
        rng = random.Random(hashf(*[int(c * 10) for c in B['bb']]))
        rings = B['rings']
        zg = min(q[2] for g in B['gr'] for q in g) - ZREF
        # lokale Punkte
        flaechen = []
        for t, pts in B['fl']:
            if t == 'Ground': continue
            P = []
            for q in pts:
                x, z = lokal(q[0], q[1]); y = q[2] - ZREF
                if t == 'Wall' and y <= zg + 0.05: y -= 1.2
                P.append((x, y, z))
            flaechen.append((t, P))
        area = 0.0
        for r in rings:
            area += abs(sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r)))) / 2
        cx = sum(p[0] for r in rings for p in r) / sum(len(r) for r in rings)
        cz = sum(p[1] for r in rings for p in r) / sum(len(r) for r in rings)
        XW, ZS = E0 - EC, -(N0 - NC)                 # Westrand (x) und Südrand (z) der Karte; der Ursprung muss nicht in der Mitte liegen
        kn = min(NK - 1, max(0, int((cx - XW) // KACHEL))) * NK + min(NK - 1, max(0, int((ZS - cz) // KACHEL)))
        if kn not in netze: netze[kn] = (Netz(True), Netz(), Netz(), Netz(), Netz())
        W, RZ, RF, HZ, MT = netze[kn]
        vorher = {k: len(v) for k, v in inst.items()}
        walls = []
        for t, P in flaechen:
            if t == 'Wall':
                w = Wand(P, zg, rings)
                if w.ok and w.L > 0.3: walls.append(w)
        roofs = [P for t, P in flaechen if t != 'Wall']
        if not roofs or not walls: continue
        for w in walls:   # Gelände höher als Gebäudegrund: Geschossebenen anheben
            hw = max(gelaende(*w.world_xz(w.umin + (k / 4) * w.L, 0.4)) for k in range(5))
            w.shift = max(0.0, min(1.5, hw - zg - 0.1))
        # ---- Klassifikation
        f = B['fn'].split('_')[-1] if B['fn'] else ''
        flach = all(norm(newell(P))[1] > 0.96 or norm(newell(P))[1] < -0.96 for P in roofs)
        in_gew = any(in_ring([lokal(a, b) for a, b in r], cx, cz) for r, _ in gew_tn)
        block = B['fn'] in ('31001_1099', '31001_1098')              # LVL3 Kertsch (tools/lvl3_quelle.py): Plattenbau – Wohnhaus trotz großer Fläche und Flachdach
        if block: kl = 'wohn'
        elif f in ('2463', '2461', '2460', '2462'): kl = 'garage'
        elif B['fn'].startswith('51009') or B['fn'].startswith('53') or f in ('2523', '2513'): kl = 'neben'
        elif f.startswith('2') and f not in ('2463',) and area > 150: kl = 'gewerbe'
        elif area > 600 or (flach and area > 300) or (in_gew and area > 200): kl = 'gewerbe'
        elif area < 45 or (max(w.eave for w in walls) < 3.2 and area < 90): kl = 'garage' if area < 60 else 'neben'
        elif f.startswith('2') and area < 150: kl = 'neben'
        else: kl = 'wohn'
        eavemax = max(w.eave for w in walls)
        if kl == 'wohn' and eavemax < 2.9: kl = 'neben'
        bay = kl == 'wohn' and rng.random() < 0.40 and area < 260 and eavemax < 9.5
        if KRIM: bay = False
        # ---- Farben
        PZ = KRIM_PUTZ if KRIM and not block else PUTZ
        r = rng.random() * sum(wt for _, wt in PZ); acc = 0
        for c, wt in PZ:
            acc += wt
            if r <= acc: putz = c; break
        if block: putz = rng.choice([(206, 200, 186), (196, 194, 188), (214, 206, 184), (188, 190, 190)])
        putz = jitter(rng, putz, 4)
        if KRIM: putz = KRIM_FEST.get(B['id'], putz)
        rahmen = RAHMEN[0] if rng.random() < 0.5 else rng.choice(RAHMEN)
        ladenf = rng.choice(LADEN); holzf = rng.choice(HOLZ) if bay or kl in ('neben', 'garage') else (HOLZ[0] if rng.random() < .5 else HOLZ[1])
        tuerf = rng.choice(TUER)
        if KRIM and kl != 'gewerbe': rahmen = rng.choice(KRIM_RAHMEN); ladenf = rng.choice(KRIM_LADEN); tuerf = ladenf if rng.random() < 0.5 else tuerf
        laeden = bay or KRIM and kl == 'wohn' and not block and rng.random() < 0.38   # hölzerne Fensterläden, blau, grün oder weiß gestrichen
        wmat = 0; wcol = putz
        if kl in ('neben', 'garage') and rng.random() < 0.5: wmat = 1; wcol = jitter(rng, holzf, 6)
        if KRIM and kl in ('neben', 'garage'):   # Schuppen: ein Drittel Blech, wenige aus Brettern
            q_ = rng.random(); wmat = 2 if q_ < 0.34 else 1 if q_ < 0.48 else 0; wcol = jitter(rng, rng.choice(KRIM_BLECH), 5) if wmat == 2 else jitter(rng, holzf, 6) if wmat == 1 else putz
        if kl == 'gewerbe' and rng.random() < 0.55: wmat = 2; wcol = jitter(rng, rng.choice(BLECH), 4)
        if kl == 'gewerbe' and wmat == 0: wcol = jitter(rng, rng.choice(PUTZ[0:1] + PUTZ[4:5])[0], 4)
        if bay: stat['bay'] += 1
        stat[{'wohn': 'wohn', 'garage': 'garage', 'neben': 'neben', 'gewerbe': 'gewerbe'}[kl]] += 1
        # ---- Straße: Zielwand
        dstr, q = nächster_strassenpunkt(segs, cx, cz)
        tuerwand = None
        if q is not None:
            kand = []
            for w in walls:
                if w.L < (3.0 if kl in ('wohn', 'neben') else 2.8): continue
                px, pz = w.world_xz(w.zentrum, 1.5)
                sc = math.hypot(px - q[0], pz - q[1]) - 0.02 * w.L
                kand.append((sc, id(w), w))
            kand.sort(key=lambda k: k[:2])
        else: kand = []
        offen = {id(w): [] for w in walls}     # Öffnungsrechtecke je Wand
        zus = {id(w): [] for w in walls}       # zusätzliche Bauteile
        def frei_aussen(w, u0, u1, d=0.5):
            for uu in (u0, (u0 + u1) / 2, u1):
                x, z = w.world_xz(uu, d)
                if belegt(x, z, 0.3): return False
            return True

        # ---- Haustür / Garagentor / Rolltor
        haupt = None
        for sc, _, w in kand:
            if kl == 'wohn':
                for uc in sorted([w.zentrum + rng.uniform(-0.6, 0.6) + off for off in (0, 1.5, -1.5, 3.0, -3.0)], key=lambda u: 0):
                    sill = max(0.12, min(1.3, gelaende(*w.world_xz(uc, 0.9)) - zg + 0.06))
                    r0 = (uc - 0.55, uc + 0.55, sill, sill + 2.1)
                    if passt(w, *r0, mu=0.5, mv=0.3, unten=False) and frei_aussen(w, r0[0], r0[1], 0.9):
                        haupt = (w, uc, sill); break
            elif kl == 'garage' or kl == 'gewerbe':
                if w.eave < 2.3: continue
                breite = 2.5 if kl == 'garage' else 4.0
                if w.L < breite + 1.0: continue
                hoch = min(2.1 if kl == 'garage' else 4.0, w.eave - 0.45)
                uc = w.zentrum
                if kl == 'gewerbe' and w.L > 9: uc = w.zentrum - min(1.5, w.L * 0.1)
                sill = max(0.0, min(1.0, gelaende(*w.world_xz(uc, 0.9)) - zg + 0.02))
                r0 = (uc - breite / 2, uc + breite / 2, sill, sill + hoch)
                if hoch >= 2.0 and passt(w, *r0, mu=0.35, mv=0.25, unten=False) and frei_aussen(w, r0[0], r0[1], 0.9):
                    haupt = (w, uc, breite, hoch, sill); break
            if haupt: break
        door = None
        if haupt and kl == 'wohn':
            w, uc, sill = haupt
            o = (uc - 0.55, uc + 0.55, sill, sill + 2.1)
            offen[id(w)].append(o + (0.12,))
            p = w.P(uc, sill, 0)
            inst['tuer'].append(p + (math.atan2(w.n[0], w.n[2]), 1.1, 2.1) + tuerf)
            door = (w, uc); stat['tueren'] += 1
            zus[id(w)].append(('stufe', uc, sill))
            if rng.random() < 0.75 or bay: zus[id(w)].append(('vordach', uc, sill))
        elif haupt and kl in ('garage', 'gewerbe'):
            w, uc, breite, hoch, sill = haupt
            offen[id(w)].append((uc - breite / 2, uc + breite / 2, sill, sill + hoch, 0.15))
            p = w.P(uc, sill, 0)
            gf = rng.choice([(238, 236, 230), (150, 154, 158), (104, 64, 40), (236, 234, 228)]) if kl == 'garage' else rng.choice([(130, 136, 142), (92, 110, 130), (150, 60, 52), (96, 116, 96)])
            inst['tor'].append(p + (math.atan2(w.n[0], w.n[2]), breite, hoch) + gf); stat['tore'] += 1
            if kl == 'gewerbe' and w.L > 14.0:
                uc2 = uc + 6.0
                if uc2 + 2.4 < w.umax - 1.0 and passt(w, uc2 - 2.0, uc2 + 2.0, sill, sill + hoch, 0.35, 0.25, False) and frei_aussen(w, uc2 - 2, uc2 + 2, 0.9):
                    offen[id(w)].append((uc2 - 2.0, uc2 + 2.0, sill, sill + hoch, 0.15))
                    inst['tor'].append(w.P(uc2, sill, 0) + (math.atan2(w.n[0], w.n[2]), 4.0, hoch) + gf); stat['tore'] += 1
            if kl == 'gewerbe' and w.L > 7.5:   # Personentür neben dem Tor
                us = uc + breite / 2 + 1.4
                sl2 = max(0.12, min(1.2, sill + 0.1))
                if us + 0.9 < w.umax - 0.6 and passt(w, us - 0.5, us + 0.5, sl2, sl2 + 2.1, 0.35, 0.3, False):
                    offen[id(w)].append((us - 0.5, us + 0.5, sl2, sl2 + 2.1, 0.12))
                    inst['tuer'].append(w.P(us, sl2, 0) + (math.atan2(w.n[0], w.n[2]), 1.1, 2.1) + (80, 84, 90))
                    zus[id(w)].append(('stufe', us, sl2)); stat['tueren'] += 1
            door = (w, uc)

        # ---- Balkon (bayerisch, ab 2 Geschossen, Giebelseite)
        balkon = None
        if bay:
            giebel = sorted([w for w in walls if w.giebel and w.L >= 5.2 and w.eave >= 5.0 and w is not (haupt[0] if haupt else None)], key=lambda w: -w.L)
            for w in giebel:
                uc = w.zentrum
                tuer_r = (uc - 0.6, uc + 0.6, 2.85 + w.shift, 4.95 + w.shift)
                bw = min(4.2, w.L - 1.2)
                if passt(w, *tuer_r, mu=0.45, mv=0.3) and frei_aussen(w, uc - bw / 2, uc + bw / 2, 1.0) and frei_aussen(w, uc - bw / 2, uc + bw / 2, 1.5):
                    balkon = (w, uc, bw); break
            if balkon:
                w, uc, bw = balkon
                offen[id(w)].append(tuer_r + (0.12,))
                inst['tuer'].append(w.P(uc, 2.85 + w.shift, 0) + (math.atan2(w.n[0], w.n[2]), 1.2, 2.1) + (rahmen if rahmen != RAHMEN[0] else (236, 234, 228)) + ())
                zus[id(w)].append(('balkon', uc, bw)); stat['balkon'] += 1

        # ---- Fenster
        for w in walls:
            fenster = []
            ol = offen[id(w)]
            if kl in ('neben', 'garage'): pass
            elif kl == 'wohn':
                if w.L < 2.2 or w.eave < 2.9: pass
                else:
                    pitch = rng.uniform(2.9, 3.2)
                    nax = int((w.L - 2.0) // pitch) + 1
                    if balkon and balkon[0] is w and nax % 2 == 0: nax = max(1, nax - 1)
                    fw = 1.1 if rng.random() < 0.7 else 0.95
                    for k in range(nax):
                        uc = w.zentrum + (k - (nax - 1) / 2) * pitch
                        for row in range(16 if block else 5):   # LVL3: Plattenbauten bis 9 Stockwerke
                            vb = row * 2.8 + w.shift
                            reg = (uc - fw / 2, uc + fw / 2, vb + 0.9, vb + 2.25)
                            if passt(w, *reg, mu=0.5, mv=0.35):
                                if not ueberlappt(reg, ol, 0.3) and frei_aussen(w, reg[0], reg[1], 0.5):
                                    fenster.append((uc, reg[2], fw, 1.35, False, row))
                                    ol.append(reg + (0.15,))
                                continue
                            for dv in (0.7, 0.45, 0.2):   # Giebel: kleines Fenster
                                sm = (uc - 0.38, uc + 0.38, vb + dv, vb + dv + 0.95)
                                if w.giebel and passt(w, *sm, mu=0.45, mv=0.3) and not ueberlappt(sm, ol, 0.3) and frei_aussen(w, sm[0], sm[1], 0.5):
                                    fenster.append((uc, sm[2], 0.76, 0.95, True, row)); ol.append(sm + (0.15,)); break
                            break
            elif kl == 'gewerbe':
                if w.L >= 4.0 and w.eave >= 3.4:
                    bh = 1.2
                    v0 = 2.7 if w.eave >= 5.2 else max(1.0, w.eave - 0.6 - bh - 0.3)
                    v0 = min(v0, w.eave - 0.6 - bh)
                    n = int((w.L - 2.0) // 2.0)
                    for k in range(n):
                        uc = w.umin + 1.0 + 1.0 + k * 2.0
                        reg = (uc - 0.8, uc + 0.8, v0, v0 + bh)
                        if passt(w, *reg, mu=0.25, mv=0.3) and not ueberlappt(reg, ol, 0.6) and frei_aussen(w, reg[0], reg[1], 0.5):
                            fenster.append((uc, v0, 1.6, bh, False, 0)); ol.append(reg + (0.15,))
            for (uc, v0, fw, fh, klein, row) in fenster:
                p = w.P(uc, v0, 0)
                inst['fenster'].append(p + (math.atan2(w.n[0], w.n[2]), fw, fh) + rahmen + (1.0 if klein else 0.0,))
                stat['fenster'] += 1
                if laeden and not klein and kl == 'wohn':
                    for sg in (-1, 1):
                        uu = uc + sg * (fw / 2 + 0.28 + 0.2)
                        r_ = (uu - 0.27, uu + 0.27, v0 - 0.05, v0 + fh + 0.05)
                        if passt(w, *r_, mu=0.15, mv=0.1) and not ueberlappt(r_, [o for o in ol if (o[0], o[1]) != (uc - fw / 2, uc + fw / 2)], 0.05) and frei_aussen(w, r_[0], r_[1], 0.5):
                            inst['laden'].append(w.P(uu, v0 - 0.05, 0.0) + (math.atan2(w.n[0], w.n[2]), 0.54, fh + 0.1) + ladenf)

        # ================= Wand-Netz
        for w in walls:
            wmat_w = wmat
            if bay and w.giebel and wmat == 0: wmat_w = 3
            def ex(rev=0): return (w.umin, w.umax, w.eave, wmat_w + 10 * rev)
            col = wcol if wmat_w != 3 else putz
            rects = [o[:4] for o in offen[id(w)]]
            zq = zerlegen(w.poly, rects)
            pa_ = abs(sum(w.poly[i][0] * w.poly[(i + 1) % len(w.poly)][1] - w.poly[(i + 1) % len(w.poly)][0] * w.poly[i][1] for i in range(len(w.poly)))) / 2
            qa_ = sum(abs(sum(q[i][0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * q[i][1] for i in range(4))) / 2 for q in zq) + sum((r[1] - r[0]) * (r[3] - r[2]) for r in rects)
            if abs(pa_ - qa_) > 0.03 * pa_ + 0.05:
                stat['wandfehler'] = stat.get('wandfehler', 0) + 1
                if stat['wandfehler'] < 6: log('WAND-FEHLER', B['id'], kl, 'Polygon', round(pa_, 1), 'Zerlegung', round(qa_, 1), 'Ecken', len(w.poly), 'Rechtecke', len(rects))
            for q4 in zq:
                p3 = [w.P(u, v, 0) for u, v in q4]
                W.quad(p3, [(u, v) for u, v in q4], w.Np, col, ex())
            # Laibung
            for o in offen[id(w)]:
                u0, u1, v0, v1, tf = o
                for (ua, va, ub, vb, nrm_) in ((u0, v0, u0, v1, w.t), (u1, v0, u1, v1, mul(w.t, -1)), (u0, v0, u1, v0, (0, 1, 0)), (u0, v1, u1, v1, (0, -1, 0))):
                    pa_, pb_ = w.P(ua, va, 0), w.P(ub, vb, 0); pa2, pb2 = w.P(ua, va, -tf), w.P(ub, vb, -tf)
                    W.quad([pa_, pb_, pb2, pa2], [(0, va), (0, vb), (tf, vb), (tf, va)] if ua == ub else [(ua, 0), (ub, 0), (ub, tf), (ua, tf)], nrm_, putz if wmat_w != 2 else (200, 200, 200), ex(1))
            # Zusatzbauteile
            for z in zus[id(w)]:
                if z[0] == 'stufe':
                    uc = z[1]; u0, u1 = uc - 0.85, uc + 0.85
                    for (a, b, nn_) in (((u0, 0), (u1, 0), w.n),):
                        pass
                    boxw(W, w, u0, u1, -1.0, z[2], 0.0, 0.75, putz, ex(), flaechen=(1, 0, 1, 1, 1, 0))
                elif z[0] == 'vordach':
                    uc = z[1]
                    sl = z[2]
                    boxw(HZ, w, uc - 0.95, uc + 0.95, sl + 2.33, sl + 2.43, -0.02, 1.05, holzf, None)
                    boxw(HZ, w, uc - 0.95, uc - 0.87, sl + 2.08, sl + 2.33, 0.9, 0.98, holzf, None)
                    boxw(HZ, w, uc + 0.87, uc + 0.95, sl + 2.08, sl + 2.33, 0.9, 0.98, holzf, None)
                elif z[0] == 'balkon':
                    balkon_bauen(HZ, w, z[1], z[2], holzf, 2.8 + w.shift)
        # ================= Dach-Netz
        dach_bauen(RZ, RF, HZ, MT, W, flaechen, walls, zg, dachfarbe, rng, kl, flach, putz, wmat, wcol, bay, holzf, lokal_zurueck=(EC, NC), area=area)
        door_w = None
        if door:
            w, uc = door
            door_w = [round(w.world_xz(uc, 0.0)[0], 2), round(zg, 2) , round(w.world_xz(uc, 0.0)[1], 2), round(w.n[0], 3), round(w.n[2], 3)]
        info.append(dict(id=B['id'], kl=kl, bay=bay, x=round(cx, 1), z=round(cz, 1), area=round(area), etagen=int(max(1, round((eavemax - 0.4) / 2.8))), tuer=door_w,
                         balkon=([round(balkon[0].world_xz(balkon[1])[0], 2), round(balkon[0].world_xz(balkon[1])[1], 2), round(balkon[0].n[0], 3), round(balkon[0].n[2], 3)] if balkon else None), zg=round(zg, 2), fn=B['fn']))
        for k, v in inst.items(): inst_kachel[k] += [kn] * (len(v) - vorher[k])

    json.dump([[[round(c, 2) for c in p] for p in r] for B in geb for r in B['rings']], open(f'{OUT}/haeuser_grund.json', 'w'), separators=(',', ':'))
    # Startpunkt: Safehouse ist die Kirche (Etappe S1, 0.7.0); die Spieler starten im Innern (innen.json, plan.lager), hier nur der Straßenpunkt vor der Haustür
    best = next((i for i in range(len(info)) if info[i]['id'] == SAFEHOUSE_ID), None)
    if best is None: best = min(range(len(info)), key=lambda i: math.hypot(info[i]['x'], info[i]['z']))   # Rückfall: Haus nahe der Kartenmitte
    sh = info[best]
    d, q = nächster_strassenpunkt(segs, sh['x'], sh['z'])
    start = dict(haus=sh['id'], hx=sh['x'], hz=sh['z'], abstand=round(d, 1))
    if q: start.update(sx=round(q[0], 2), sz=round(q[1], 2), rx=round(q[2], 3), rz=round(q[3], 3))
    summe = [sum(n[m].n() for n in netze.values()) for m in range(5)]
    log('Wände', summe[0], 'Dach', summe[1], 'flach', summe[2], 'Holz', summe[3], 'Metall', summe[4], 'Instanzen', {k: len(v) for k, v in inst.items()}, stat)
    schreiben(OUT, NK, netze, inst, inst_kachel)
    json.dump(dict(haeuser=info, start=start, stat=stat), open(f'{OUT}/haeuser_info.json', 'w'), separators=(',', ':'))
    return len(geb), sum(summe)

# ---------------------------------------------------------------- Kästen
def boxw(M, w, u0, u1, v0, v1, d0, d1, col, ex, flaechen=(1, 1, 1, 1, 1, 1), uvmode='frei', zg=0.0):
    """Quader im Wandrahmen: u (t), v (hoch), d (nach außen). flaechen = (außen, innen/hinten, links, rechts, oben, unten)"""
    P = lambda u, v, d: w.P(u, v, d)
    c = lambda a, b, c_: P(a, b, c_)
    t, n = w.t, w.n
    fl = [(0, (u0, v0, d1), (u1, v0, d1), (u1, v1, d1), (u0, v1, d1), n),
          (1, (u1, v0, d0), (u0, v0, d0), (u0, v1, d0), (u1, v1, d0), mul(n, -1)),
          (2, (u0, v0, d0), (u0, v0, d1), (u0, v1, d1), (u0, v1, d0), mul(t, -1)),
          (3, (u1, v0, d1), (u1, v0, d0), (u1, v1, d0), (u1, v1, d1), t),
          (4, (u0, v1, d1), (u1, v1, d1), (u1, v1, d0), (u0, v1, d0), (0, 1, 0)),
          (5, (u0, v0, d0), (u1, v0, d0), (u1, v0, d1), (u0, v0, d1), (0, -1, 0))]
    for k, a, b, c2, d, nn in fl:
        if not flaechen[k]: continue
        p = [P(*a), P(*b), P(*c2), P(*d)]
        if k in (0, 1): uv = [(a[0], a[1]), (b[0], b[1]), (c2[0], c2[1]), (d[0], d[1])]
        elif k in (2, 3): uv = [(a[2], a[1]), (b[2], b[1]), (c2[2], c2[1]), (d[2], d[1])]
        else: uv = [(a[0], a[2]), (b[0], b[2]), (c2[0], c2[2]), (d[0], d[2])]
        M.quad(p, uv, nn, col, ex)

def balkon_bauen(M, w, uc, bw, col, vf=2.8):
    u0, u1 = uc - bw / 2, uc + bw / 2
    tief = 1.35
    dk = tuple(max(0, k - 25) for k in col)
    boxw(M, w, u0, u1, vf - 0.08, vf + 0.0, 0.0, tief, col, None)                 # Boden
    for uu in (u0 + 0.5, uc, u1 - 0.5):                                              # Balkenköpfe unter dem Boden
        boxw(M, w, uu - 0.07, uu + 0.07, vf - 0.3, vf - 0.08, 0.0, tief - 0.05, dk, None)
    pf = 0.08
    for uu in (u0 + pf / 2, u1 - pf / 2):                                           # Eckpfosten
        boxw(M, w, uu - pf / 2, uu + pf / 2, vf, vf + 1.08, tief - 0.1, tief, col, None)
    boxw(M, w, u0, u1, vf + 1.0, vf + 1.08, tief - 0.1, tief, col, None)           # Handlauf vorn
    for sg, uu in ((0, u0), (1, u1 - 0.06)):                                         # Handlauf seitlich
        boxw(M, w, uu, uu + 0.06, vf + 1.0, vf + 1.08, 0.0, tief - 0.1, col, None)
    boxw(M, w, u0, u1, vf + 0.0, vf + 0.06, tief - 0.1, tief, dk, None)
    k = int(bw / 0.13)
    for i in range(1, k):                                                            # Staketen vorn
        uu = u0 + i * bw / k
        boxw(M, w, uu - 0.02, uu + 0.02, vf + 0.06, vf + 1.0, tief - 0.07, tief - 0.03, col, None, flaechen=(1, 0, 1, 1, 0, 0))
    ks = int((tief - 0.1) / 0.13)
    for sg in (0, 1):
        for i in range(1, ks):
            dd = i * (tief - 0.1) / ks
            uu = u0 + 0.03 if sg == 0 else u1 - 0.03
            boxw(M, w, uu - 0.02, uu + 0.02, vf + 0.06, vf + 1.0, dd - 0.02, dd + 0.02, col, None, flaechen=(0, 0, 1, 1, 0, 0))

# ---------------------------------------------------------------- Dach
def sd_edge(pa, pb, qa, qb, tol=0.12):
    return (segdist(pa, qa, qb) < tol and segdist(pb, qa, qb) < tol) or (segdist(qa, pa, pb) < tol and segdist(qb, pa, pb) < tol)

def dach_bauen(RZ, RF, HZ, MT, W, flaechen, walls, zg, dachfarbe, rng, kl, flach, putz, wmat, wcol, bay, holzf, lokal_zurueck, area):
    EC, NC = lokal_zurueck
    roofs = [P for t, P in flaechen if t != 'Wall']
    wallp = [P for t, P in flaechen if t == 'Wall']
    wedges = []
    for P in wallp:
        cy = sum(p[1] for p in P) / len(P)
        for i in range(len(P)): wedges.append((P[i], P[(i + 1) % len(P)], cy))
    redges = [[(P[i], P[(i + 1) % len(P)]) for i in range(len(P))] for P in roofs]
    ueber = UEBER if kl in ('wohn', 'gewerbe') else 0.4
    helle = (236, 233, 226)
    unterf = helle if (rng.random() < 0.5 and not bay) else holzf
    for k, P in enumerate(roofs):
        N = norm(newell(P))
        if N[1] < 0: N = mul(N, -1)
        if abs(N[1]) < 0.05:   # senkrechte „Dachfläche“: von der Gebäudemitte weg
            pass
        steil = N[1] < 0.96
        # Kantenklassen
        ext = []
        stuetz = []
        for (A, Bp) in redges[k]:
            inner = any(sd_edge(A, Bp, C, D) for j in range(len(roofs)) if j != k for C, D in redges[j])
            mid = mul(add(A, Bp), 0.5)
            sup = (not inner) and any(sd_edge(A, Bp, C, D) and cy < mid[1] - 0.03 for C, D, cy in wedges)
            stuetz.append(sup)
            ext.append(sup and steil)
        # Farbe
        cxm = sum(p[0] for p in P) / len(P); czm = sum(p[2] for p in P) / len(P)
        fr = dachfarbe(cxm + EC, -czm + NC)
        # Basis der Dachebene
        a_ax = norm(cross((0, 1, 0), N)) if abs(N[1]) < 0.999 else (1, 0, 0)
        s_ax = cross(N, a_ax)
        p0 = P[0]
        P2 = [(dot(sub(p, p0), a_ax), dot(sub(p, p0), s_ax)) for p in P]
        n = len(P)
        area2 = sum(P2[i][0] * P2[(i + 1) % n][1] - P2[(i + 1) % n][0] * P2[i][1] for i in range(n))
        sg = 1.0 if area2 > 0 else -1.0
        outs = []; dirs = []
        for i in range(n):
            a, b = P2[i], P2[(i + 1) % n]; dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy) or 1e-9
            d = (dx / L, dy / L); dirs.append(d); outs.append((d[1] * sg, -d[0] * sg))
        eo = [ueber if ext[i] else 0.0 for i in range(n)]
        NP2 = []
        for i in range(n):
            p = P2[i]; e1, e2 = eo[i - 1], eo[i]; o1, o2 = outs[i - 1], outs[i]; d1, d2 = dirs[i - 1], dirs[i]
            A1 = (p[0] + o1[0] * e1, p[1] + o1[1] * e1); A2 = (p[0] + o2[0] * e2, p[1] + o2[1] * e2)
            cr_ = d1[0] * d2[1] - d1[1] * d2[0]
            if abs(cr_) < 1e-3: q_ = A1 if e1 > 0 else A2
            else:
                t_ = ((A2[0] - A1[0]) * d2[1] - (A2[1] - A1[1]) * d2[0]) / cr_
                q_ = (A1[0] + d1[0] * t_, A1[1] + d1[1] * t_)
            if math.hypot(q_[0] - p[0], q_[1] - p[1]) > ueber * 4.5: q_ = (p[0] + o1[0] * e1 + o2[0] * e2, p[1] + o1[1] * e1 + o2[1] * e2)
            NP2.append(q_)
        P3 = [add(add(p0, mul(a_ax, q[0])), mul(s_ax, q[1])) for q in NP2]
        uv = [(q[0], q[1]) for q in NP2]
        # Oberfläche
        l_ = 0.299 * fr[0] + 0.587 * fr[1] + 0.114 * fr[2]
        if steil:
            sc = max(0.0, min(1.0, (min(max(l_, 70), 135)) / max(l_, 1)))
            tint = tuple(int(min(255, c * sc * 1.0)) for c in fr)
            sat = 0.78; g_ = sum(tint) / 3
            tint = tuple(int(g_ + (c - g_) * sat) for c in tint)
            M = RZ
        else:
            if kl == 'gewerbe' and wmat == 2: tint = tuple(int(c * 0.8) for c in wcol)
            else: tint = jitter(rng, (178, 174, 166), 6)
            M = RF
        for a, b, c in triangulieren(P3):
            M.tri((P3[a], P3[b], P3[c]), (uv[a], uv[b], uv[c]), N, tint)
        # Dicke, Untersicht, Stirnbrett, Rinne
        if steil and any(ext):
            U3 = [sub(p, mul(N, DICKE)) for p in P3]
            for a, b, c in triangulieren(U3):
                HZ.tri((U3[a], U3[b], U3[c]), (uv[a], uv[b], uv[c]), mul(N, -1), unterf)
            for i in range(n):
                if not ext[i]: continue
                A, Bq = P3[i], P3[(i + 1) % n]; UA, UB = U3[i], U3[(i + 1) % n]
                o3 = add(mul(a_ax, outs[i][0]), mul(s_ax, outs[i][1]))
                L = vlen(sub(Bq, A))
                HZ.quad([A, Bq, UB, UA], [(0, 0), (L, 0), (L, DICKE), (0, DICKE)], o3, holzf if unterf != helle else helle)
                # Dachrinne an Traufen (waagerechte Kante)
                if abs(Bq[1] - A[1]) < 0.06 * L:
                    oh = norm((o3[0], 0, o3[2]))
                    gc = (130, 134, 138) if rng.random() < 0.6 else (96, 70, 52)
                    yb = UA[1]
                    def Gp(p, dh, dv): return (p[0] + oh[0] * dh, yb + dv, p[2] + oh[2] * dh)
                    for (h0, v0_, h1, v1_, nn_) in ((0.12, -0.04, 0.12, 0.08, oh), (0.0, 0.08, 0.12, 0.08, (0, 1, 0)), (0.0, -0.04, 0.12, -0.04, (0, -1, 0)), (0.0, -0.04, 0.0, 0.08, (-oh[0], 0, -oh[2]))):
                        MT.quad([Gp(UA, h0, v0_), Gp(UB, h0, v0_), Gp(UB, h1, v1_), Gp(UA, h1, v1_)], [(0, 0), (L, 0), (L, 0.12), (0, 0.12)], nn_, gc)
        # Attika bei Flachdach
        if not steil:
            for i in range(n):
                if not stuetz[i]: continue
                A, Bq = P[i], P[(i + 1) % n]
                o3 = add(mul(a_ax, outs[i][0]), mul(s_ax, outs[i][1]))
                oh = norm((o3[0], 0, o3[2])); inn = mul(oh, -1)
                L = vlen(sub(Bq, A)); H = 0.42; T = 0.22
                A2_, B2_ = add(A, mul(inn, T)), add(Bq, mul(inn, T))
                up = lambda p, h: (p[0], p[1] + h, p[2])
                # Außenseite: Wandnetz (Putz, nahtlos)
                exw = (0.0, L, 0.0, wmat)
                W.quad([A, Bq, up(Bq, H), up(A, H)], [(0, A[1] - zg), (L, Bq[1] - zg), (L, Bq[1] - zg + H), (0, A[1] - zg + H)], oh, wcol if wmat != 3 else putz, (0.0, L, 99.0, wmat))
                cg = (150, 154, 158)
                MT.quad([up(A, H), up(Bq, H), up(B2_, H), up(A2_, H)], [(0, 0), (L, 0), (L, T), (0, T)], (0, 1, 0), cg)
                MT.quad([up(A2_, H), up(B2_, H), B2_, A2_], [(0, 0), (L, 0), (L, H), (0, H)], inn, cg)
        # Giebel-Wandspitzen sind Teil der Wand; Dachflächen-Rückseite braucht keine Fläche

# ---------------------------------------------------------------- Ausgabe
def binaer(pfad, arr, schritt={}):
    """arr = { name: (Typ, Bytes) } -> Datei im Format von gemeinsam/binaer.mjs; schritt = Werte je Instanz"""
    hdr = {}; off = 0; teile = []
    for k, (dt, b) in arr.items():
        pad = (-len(b)) % 4
        hdr[k] = [dt, off, len(b)]; teile.append(b + b'\0' * pad); off += len(b) + pad
    for k, n in schritt.items(): hdr[k].append(n)
    hj = json.dumps(hdr, separators=(',', ':')).encode()
    hj += b' ' * ((-len(hj)) % 4)
    with open(pfad, 'wb') as f:
        f.write(struct.pack('<I', len(hj))); f.write(hj); f.write(b''.join(teile))

def schreiben(OUT, NK, netze, inst, inst_kachel):
    os.makedirs(f'{OUT}/kacheln', exist_ok=True)
    for alt in os.listdir(f'{OUT}/kacheln'):
        if alt.startswith('h_'): os.remove(f'{OUT}/kacheln/{alt}')
    for i in range(NK):
        for j in range(NK):
            arr = {}
            for name, M in zip(('wand', 'dach', 'flach', 'holz', 'metall'), netze.get(i * NK + j, ())):
                if not M.idx: continue
                arr[name + '_idx'] = ('u4', struct.pack(f'<{len(M.idx)}I', *M.idx))
                arr[name + '_pos'] = ('f4', struct.pack(f'<{len(M.pos)}f', *M.pos))
                arr[name + '_nrm'] = ('i1', struct.pack(f'<{len(M.nrm)}b', *M.nrm))
                arr[name + '_uv'] = ('f4', struct.pack(f'<{len(M.uv)}f', *M.uv))
                arr[name + '_col'] = ('u1', bytes(M.col))
                if M.hasex: arr[name + '_ex'] = ('f4', struct.pack(f'<{len(M.ex)}f', *M.ex))
            binaer(f'{OUT}/kacheln/h_{i}_{j}.bin', arr)
    arr = {}; schritt = {}
    for k, v in inst.items():
        flach = [w for x in v for w in x]
        arr['i_' + k] = ('f4', struct.pack(f'<{len(flach)}f', *flach)); schritt['i_' + k] = len(v[0]) if v else 0
        arr['t_' + k] = ('u2', struct.pack(f'<{len(v)}H', *inst_kachel[k]))
    binaer(f'{OUT}/haeuser_inst.bin', arr, schritt)
