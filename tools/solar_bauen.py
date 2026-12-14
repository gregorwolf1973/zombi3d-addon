#!/usr/bin/env python3
"""Solarmodule auf den Häusern: erzeugt NUR zombi3d/client/welt/solar.bin (die Welt wird nicht neu gebaut).
Aufruf:  python3 tools/solar_bauen.py [Weltordner]      (Quelldaten wie tools/welt_vorbereiten.py: ZOMBI3D_QUELLDATEN)
Liest die LoD2-Dachflächen (gleiche Dateien, gleiche Umrechnung wie tools/haeuser.py), die Haus-Liste welt/haeuser_info.json und welt/meta.json.

Auswahl fest per Hash der Haus-Id (kein Zufall): Wohn- und Gewerbehäuser ab 50 m², nicht das Safehouse; ca. 15 % werden gewählt (ANTEIL). Dazu
zwei echte Anlagen nach OpenStreetMap (FORCIERT), die immer Module bekommen, sobald sie im Spielgebiet liegen.
  - Schrägdach: die am meisten nach Süden zeigende Fläche (flacher als 63°), Module 1,0 x 1,7 m (hochkant, 1,7 m den Hang hinab), 12 cm über der Dachhaut,
    0,45 m Rand zu First/Traufe/Ortgang; nur volle Module, die ganz in der Fläche liegen und nicht unter einer höheren anderen Dachfläche (Gauben, Anbauten).
  - Flachdach: Reihen im Weltraster (Süden = +z), 15° nach Süden geneigt, Reihenabstand 3,2 m, 0,9 m Rand (Attika).
Ausgabe (gemeinsam/binaer.mjs): m = Float32 je Modul (x, y, z, yaw, neigung, n = Module je Lauf), t = Uint16 Kachelnummer (i*NK+j) je Modul, h = Uint8 Art (0 Schrägdach, 1 Flachdach).
Lokale Koordinaten: x = Ost, z = Süd, y oben (Höhe minus ZREF). yaw = atan2(fx, fz) der Blickrichtung (Süden = 0), neigung = Dachneigung bzw. 15°."""
import json, math, os, re, struct, sys

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import haeuser as H

CACHE = os.environ.get('ZOMBI3D_QUELLDATEN', os.path.expanduser('~/code/zombies-addon/tools/luftbild/cache'))
WELT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HIER, '..', 'zombi3d', 'client', 'welt')

ANTEIL = 0.15            # Anteil der Wohn-/Gewerbehäuser, die per Hash gewählt werden; ergibt ca. 16 % mit Modulen (jedes 5. bis 8. Haus)
MIN_FLAECHE = 50.0       # m² Grundfläche
MB, ML = 1.0, 1.7        # Modul Breite x Länge (m)
LUECKE = 0.03
RAND_SCHRAEG = 0.45
ABSTAND_DACH = 0.12      # m über der Dachhaut (Unterkante)
DICKE = 0.04
NEIGUNG_FLACH = math.radians(15)
REIHE = 3.2              # Reihenabstand Flachdach (m)
RAND_FLACH = 0.9
MIN_MODULE = 4
MAX_JE_HAUS = 700
FORCIERT = [   # (Name, Breite, Länge, kW, Modulfläche m²) nach OpenStreetMap
    ('Saegewerk Harrer', 47.8862556, 11.4831368, 38, 200),
    ('Schulzentrum EWO3', 47.8680218, 11.4722587, 171, 900),
]

def utm32(lat, lon):
    a = 6378137.0; f = 1 / 298.257222101; k0 = 0.9996; e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    phi = math.radians(lat); lam = math.radians(lon) - math.radians(9)
    N = a / math.sqrt(1 - e2 * math.sin(phi) ** 2); T = math.tan(phi) ** 2; C = ep2 * math.cos(phi) ** 2; A = lam * math.cos(phi)
    e4 = e2 * e2; e6 = e4 * e2
    M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi)
             + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi) - (35 * e6 / 3072) * math.sin(6 * phi))
    E = 500000 + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120)
    Nn = k0 * (M + N * math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    return E, Nn

def fnv(s):
    h = 2166136261
    for c in s.encode(): h = ((h ^ c) * 16777619) & 0xffffffff
    h ^= h >> 15; h = (h * 2246822519) & 0xffffffff; h ^= h >> 13
    return h / 4294967296.0

# ---------------------------------------------------------------- Dachflächen lesen (wie haeuser.bauen)
def dachflaechen(gewaehlt, meta):
    E0, N0, GR, EC, NC, ZREF = meta['e0'], meta['n0'], meta['groesse'], meta['mitteE'], meta['mitteN'], meta['zref']
    re_geb = re.compile(r'<bldg:Building .*?</bldg:Building>', re.S)
    re_bs = re.compile(r'<bldg:RoofSurface .*?</bldg:RoofSurface>', re.S)
    re_pl = re.compile(r'<gml:exterior>\s*<gml:LinearRing>\s*<gml:posList>([^<]*)</gml:posList>')
    re_id = re.compile(r'gml:id="([^"]+)"')
    aus = {}
    for gml in H.lod2_dateien(E0, N0, GR):
        txt = open(f'{CACHE}/lod2/{gml}', encoding='utf-8').read()
        for m in re_geb.finditer(txt):
            b = m.group(0); idm = re_id.search(b)
            if not idm or idm.group(1) not in gewaehlt or idm.group(1) in aus: continue
            fl = []
            for s in re_bs.finditer(b):
                for pl in re_pl.finditer(s.group(0)):
                    v = [float(x) for x in pl.group(1).split()]
                    pts = [(v[k] - EC, v[k + 2] - ZREF, -(v[k + 1] - NC)) for k in range(0, len(v) - 2, 3)]
                    if len(pts) > 1 and pts[0] == pts[-1]: pts = pts[:-1]
                    if len(pts) >= 3: fl.append(pts)
            aus[idm.group(1)] = fl
        del txt
    return aus

# ---------------------------------------------------------------- Geometrie
def ebene(P):
    """Normale (nach oben), Fläche (Betrag) und Höhe an (x, z)"""
    n = H.norm(H.newell(P))
    if n[1] < 0: n = H.mul(n, -1)
    p0 = P[0]
    def hoehe(x, z): return p0[1] - (n[0] * (x - p0[0]) + n[2] * (z - p0[2])) / n[1] if n[1] > 1e-6 else p0[1]
    return n, hoehe

def im_poly(poly, x, y): return H.in_poly2(poly, x, y)

def rechteck_drin(poly, cx, cy, hb, hl, m):
    """Rechteck (Mitte, Halbmaße) um m erweitert liegt ganz im Polygon: Randproben innen, keine Polygonecke im Rechteck"""
    a, b, c, d = cx - hb - m, cx + hb + m, cy - hl - m, cy + hl + m
    pr = []
    nx = max(2, int((b - a) / 0.5)); ny = max(2, int((d - c) / 0.5))
    for i in range(nx + 1): t = a + (b - a) * i / nx; pr += [(t, c), (t, d)]
    for j in range(ny + 1): t = c + (d - c) * j / ny; pr += [(a, t), (b, t)]
    pr.append((cx, cy))
    if not all(im_poly(poly, *p) for p in pr): return False
    return not any(a < p[0] < b and c < p[1] < d for p in poly)

def frei_von_anderen(ecken, andere, h_fn, ueber=0.05, hoch=0.0):
    """Keine andere (höhere) Dachfläche des Hauses unter den Modul-Proben: ecken = [(x, z, y_modul)]"""
    for (poly_xz, hf) in andere:
        for (x, z, y) in ecken:
            if im_poly(poly_xz, x, z) and hf(x, z) > y - ueber: return False
    return True

def laeufe(mods, yaw, ne):
    """Module (x, y, z, Reihe, Spalte) -> Läufe direkt nebeneinander liegender Module einer Reihe: (x, y, z, yaw, neigung, n), Mitte = Mittel der Modulmitten"""
    aus = []; cur = []
    def ab():
        if cur: aus.append((sum(c[0] for c in cur) / len(cur), sum(c[1] for c in cur) / len(cur), sum(c[2] for c in cur) / len(cur), yaw, ne, len(cur)))
    for m in sorted(mods, key=lambda m: (m[3], m[4])):
        if cur and (m[3] != cur[-1][3] or m[4] != cur[-1][4] + 1): ab(); cur = []
        cur.append(m)
    ab()
    return aus

def anzahl(l): return sum(r[5] for r in l)

def kappen(l, maximal):
    aus = []; n = 0
    for r in l:
        if n + r[5] > maximal:
            k = maximal - n   # Lauf kürzen: die ersten k Module (u-Achse = (cos yaw, 0, -sin yaw))
            if k > 0:
                d = -(r[5] - k) / 2 * (MB + LUECKE); aus.append((r[0] + math.cos(r[3]) * d, r[1], r[2] - math.sin(r[3]) * d, r[3], r[4], k))
            break
        aus.append(r); n += r[5]
    return aus

def schraegdach(P_alle, idx):
    """Module auf Fläche idx; Rückgabe Liste (x, y, z, yaw, neigung, n = Module je Lauf)"""
    P = P_alle[idx]; n, hoehe = ebene(P)
    hl = math.hypot(n[0], n[2]); phi = math.acos(max(-1, min(1, n[1])))
    fx, fz = n[0] / hl, n[2] / hl
    u = (fz, 0.0, -fx); s = (fx * math.cos(phi), -math.sin(phi), fz * math.cos(phi))
    p0 = P[0]
    poly = [(H.dot(H.sub(p, p0), u), H.dot(H.sub(p, p0), s)) for p in P]
    andere = []
    for j, Q in enumerate(P_alle):
        if j == idx: continue
        qn, qh = ebene(Q)
        if qn[1] < 0.2: continue
        andere.append(([(q[0], q[2]) for q in Q], qh))
    umin = min(p[0] for p in poly); umax = max(p[0] for p in poly); vmin = min(p[1] for p in poly); vmax = max(p[1] for p in poly)
    pu, pv = MB + LUECKE, ML + LUECKE
    beste = []
    for ou in range(6):
        for ov in range(6):
            erg = []
            u0 = umin + ou * pu / 6; v0 = vmin + ov * pv / 6
            ku = int((umax - u0) / pu) + 1; kv = int((vmax - v0) / pv) + 1
            for a in range(ku):
                for b in range(kv):
                    cu = u0 + a * pu + MB / 2; cv = v0 + b * pv + ML / 2
                    if not rechteck_drin(poly, cu, cv, MB / 2, ML / 2, RAND_SCHRAEG): continue
                    c3 = H.add(p0, H.add(H.mul(u, cu), H.mul(s, cv)))
                    ok = True
                    pr = []
                    for du in (-MB / 2 - 0.3, 0, MB / 2 + 0.3):
                        for dv in (-ML / 2 - 0.3, 0, ML / 2 + 0.3):
                            q = H.add(c3, H.add(H.mul(u, du), H.mul(s, dv))); pr.append((q[0], q[2], q[1]))
                    if not frei_von_anderen(pr, andere, None, 0.05): continue
                    m = H.add(c3, H.mul(n, ABSTAND_DACH + DICKE / 2))
                    erg.append((m[0], m[1], m[2], b, a))
            if len(erg) > len(beste): beste = erg
    yaw = math.atan2(fx, fz)
    return laeufe(beste, yaw, phi)

def flachdach(P_alle, idx, nur=None):
    P = P_alle[idx]; n, hoehe = ebene(P)
    poly = [(p[0], p[2]) for p in P]
    andere = []
    for j, Q in enumerate(P_alle):
        if j == idx: continue
        qn, qh = ebene(Q)
        if qn[1] < 0.2: continue
        andere.append(([(q[0], q[2]) for q in Q], qh))
    xs = [p[0] for p in poly]; zs = [p[1] for p in poly]
    tiefe = ML * math.cos(NEIGUNG_FLACH)
    pu = MB + LUECKE
    beste = []
    for ox in range(6):
        for oz in range(6):
            erg = []
            x0 = min(xs) + ox * pu / 6; z0 = min(zs) + oz * REIHE / 6
            for b in range(int((max(zs) - z0) / REIHE) + 1):
                for a in range(int((max(xs) - x0) / pu) + 1):
                    cx = x0 + a * pu + MB / 2; cz = z0 + b * REIHE + tiefe / 2
                    if not rechteck_drin(poly, cx, cz, MB / 2, tiefe / 2, RAND_FLACH): continue
                    yb = hoehe(cx, cz); yc = yb + 0.15 + (ML / 2) * math.sin(NEIGUNG_FLACH) + DICKE / 2
                    pr = [(cx + dx, cz + dz, yb + 0.15) for dx in (-MB / 2 - 0.4, 0, MB / 2 + 0.4) for dz in (-tiefe / 2 - 0.4, 0, tiefe / 2 + 0.4)]
                    if not frei_von_anderen(pr, andere, None, 0.02): continue
                    erg.append((cx, yc, cz, b, a))
            if len(erg) > len(beste): beste = erg
    return laeufe(beste, 0.0, NEIGUNG_FLACH)

def haus_module(fl, maximal=MAX_JE_HAUS, alle=False):
    """-> (art, Module) oder (None, [])"""
    flach, schraeg = [], []
    for k, P in enumerate(fl):
        n, _ = ebene(P)
        fa = abs(sum(H.newell(P)[i] ** 2 for i in range(3)) ** 0.5) / 2
        if n[1] >= 0.96 and fa >= 25: flach.append((fa, k))
        elif 0.45 <= n[1] < 0.96 and fa >= 12:
            hl = math.hypot(n[0], n[2]); sued = n[2] / hl
            if sued >= -0.35: schraeg.append(((sued + 1.35) * fa, k))
    mods, art = [], None
    if flach and (not schraeg or sum(f[0] for f in flach) >= 80 or alle):
        flach.sort(reverse=True)
        for fa, k in flach:
            mods += flachdach(fl, k)
            if anzahl(mods) >= maximal: break
        art = 1
    if not mods and schraeg:
        schraeg.sort(reverse=True)
        for sc, k in schraeg[:3]:
            m = schraegdach(fl, k)
            if anzahl(m) >= MIN_MODULE: mods = m; art = 0; break
    if anzahl(mods) < MIN_MODULE: return None, []
    return art, kappen(mods, maximal)

def main():
    meta = json.load(open(f'{WELT}/meta.json'))
    info = json.load(open(f'{WELT}/haeuser_info.json'))['haeuser']
    NK = int(round(meta['groesse'] / meta['kachel'])); XW, ZN = meta['xw'], meta['zn']; GR = meta['groesse']
    gewaehlt = {}
    for h in info:
        if h['kl'] in ('wohn', 'gewerbe') and h['area'] >= MIN_FLAECHE and h['id'] != H.SAFEHOUSE_ID and fnv(h['id']) < ANTEIL:
            gewaehlt[h['id']] = None
    forc = {}
    for name, lat, lon, kw, m2 in FORCIERT:
        E, N = utm32(lat, lon); x, z = E - meta['mitteE'], -(N - meta['mitteN'])
        drin = XW <= x <= XW + GR and ZN <= z <= ZN + GR
        print(f'{name}: lokal x={x:.0f} z={z:.0f} -> {"im Spielgebiet" if drin else "AUSSERHALB des Spielgebiets (Welt x {:.0f}..{:.0f}, z {:.0f}..{:.0f})".format(XW, XW + GR, ZN, ZN + GR)}')
        if not drin: continue
        nah = sorted((math.hypot(h['x'] - x, h['z'] - z), h['id'], h) for h in info if h['area'] >= 100 and math.hypot(h['x'] - x, h['z'] - z) < 70 and h['id'] != H.SAFEHOUSE_ID)
        for d, i, h in nah[:6]: forc.setdefault(i, [name, int(m2 / (MB * ML))]); gewaehlt[i] = None
    fl = dachflaechen(set(gewaehlt), meta)
    out = []; nm = 0; haus_n = 0; arten = [0, 0]; rest = {}
    for name, cap in [(v[0], v[1]) for v in forc.values()]: rest[name] = cap
    for h in info:
        i = h['id']
        if i not in gewaehlt or i not in fl: continue
        if i in forc and rest[forc[i][0]] <= 0: continue
        art, mods = haus_module(fl[i], alle=i in forc)
        if i in forc: mods = kappen(mods, rest[forc[i][0]]); rest[forc[i][0]] -= anzahl(mods)
        if not mods: continue
        haus_n += 1; arten[art] += 1
        nm += anzahl(mods)
        for (x, y, z, yaw, ne, nn) in mods:
            kn = min(NK - 1, max(0, int((x - XW) // meta['kachel']))) * NK + min(NK - 1, max(0, int((z - ZN) // meta['kachel'])))
            out.append((x, y, z, yaw, ne, nn, kn, art))
    n = len(out)
    arr = {'m': ('f4', struct.pack(f'<{n * 6}f', *[v for o in out for v in o[:6]])), 't': ('u2', struct.pack(f'<{n}H', *[o[6] for o in out])),
           'h': ('u1', bytes(o[7] for o in out))}
    H.binaer(f'{WELT}/solar.bin', arr, {'m': 6})
    eligible = sum(1 for h in info if h['kl'] in ('wohn', 'gewerbe') and h['area'] >= MIN_FLAECHE and h['id'] != H.SAFEHOUSE_ID)
    print(f'{haus_n} Häuser (Schräg {arten[0]}, Flach {arten[1]}) von {eligible} Wohn-/Gewerbehäusern ({100 * haus_n / max(1, eligible):.1f} %, von allen {len(info)}: {100 * haus_n / len(info):.1f} %), {nm} Module in {n} Läufen, '
          f'solar.bin {os.path.getsize(f"{WELT}/solar.bin")} Byte')

if __name__ == '__main__': main()
