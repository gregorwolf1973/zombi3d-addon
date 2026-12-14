#!/usr/bin/env python3
"""Erzeugt zombi3d/client/welt/behaelter.json (Durchsuchbares in der Welt, deterministisch, fester Zufallsstart).
Aufruf:  python3 tools/behaelter_vorbereiten.py   (danach: node tools/kisten_stellen.mjs – Paletten und Stapel bei den Kisten)
Eingaben: client/welt/haeuser_info.json (Haustüren, Klassen), haeuser_grund.json (Grundrisse), haeuser_inst.bin (Garagentore),
baeume.json, Basis-DLM-Straßenachsen (Umgebungsvariable ZOMBI3D_QUELLDATEN wie in welt_vorbereiten.py) und die Autos der Luftbild-Auswertung des
2D-Spiels (zombies-addon/zombies/client/karten/geretsried2.json, autosLuftbild, 8 px = 1 m, Ursprung UTM E 683670 / N 5306840).
Alle Koordinaten lokal: x = Ost, z = Süd (Ursprung UTM32 E 684710 / N 5305810), y wird nicht gespeichert.
Ausgabe: { behaelter: [{id, art, x, z, b}], autos: [{x, z, w, typ}], hinweis }
  art: haus (Haustür von außen), garage (Garagentor), tonne (Mülltonne), kiste (Kiste/Palette an Gewerbe), auto (Kofferraum; x/z = Fahrzeugmitte).
  b = Blickrichtung nach außen (Wandnormale, Bogenmaß: Vorwärts = (sin b, cos b)); bei Autos w = Fahrtrichtung (Längsachse) = atan2(dx, dz).
M4 (Innenräume): `haus`-Behälter behalten ihre Id und können dann in den Innenraum verlegt werden (nur `x`, `z` ändern; die Fundtabelle hängt an `art`)."""
import json, math, os, random, re, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gitter import Gitter

HIER = os.path.dirname(os.path.abspath(__file__))
WELT = os.environ.get('ZOMBI3D_WELT', os.path.join(HIER, '..', 'zombi3d', 'client', 'welt'))
CACHE = os.environ.get('ZOMBI3D_QUELLDATEN', os.path.expanduser('~/code/zombies-addon/tools/luftbild/cache'))
KARTE2D = os.environ.get('ZOMBI3D_KARTE2D', os.path.expanduser('~/code/zombies-addon/zombies/client/karten/geretsried2.json'))
meta = json.load(open(f'{WELT}/meta.json'))
EC, NC = meta['mitteE'], meta['mitteN']
HALB = meta['groesse'] / 2
XW = meta.get('xw', -HALB); ZN = meta.get('zn', -HALB); XE, ZS = XW + meta['groesse'], ZN + meta['groesse']   # Rahmen der Karte
rng = random.Random(20261124)

info = json.load(open(f'{WELT}/haeuser_info.json'))
haeuser = info['haeuser']; start = info['start']
ringe = json.load(open(f'{WELT}/haeuser_grund.json'))
baeume = json.load(open(f'{WELT}/baeume.json'))

def bb(r):
    xs = [p[0] for p in r]; zs = [p[1] for p in r]; return (min(xs), max(xs), min(zs), max(zs))
RB = [bb(r) for r in ringe]
G_HAUS = Gitter(16.0)   # Ortsraster: nur Häuser in der Nähe prüfen
for k_, (x0_, x1_, z0_, z1_) in enumerate(RB): G_HAUS.setze(x0_ - 2, z0_ - 2, x1_ + 2, z1_ + 2, k_)

def im_ring(r, x, z):
    d = False; j = len(r) - 1
    for i in range(len(r)):
        xi, zi = r[i]; xj, zj = r[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi: d = not d
        j = i
    return d

def rand_abstand(r, x, z):
    best = 1e9; j = len(r) - 1
    for i in range(len(r)):
        ax, az = r[j]; bx, bz = r[i]; dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2)) if l2 else 0.0
        best = min(best, math.hypot(x - (ax + t * dx), z - (az + t * dz))); j = i
    return best

def im_haus(x, z, rand=0.0):
    for k_ in G_HAUS.bei(x, z):
        r = ringe[k_]; x0, x1, z0, z1 = RB[k_]
        if x < x0 - rand or x > x1 + rand or z < z0 - rand or z > z1 + rand: continue
        if im_ring(r, x, z) or (rand and rand_abstand(r, x, z) < rand): return True
    return False

G_BAUM = Gitter(8.0)
for b_ in baeume: G_BAUM.punkt(b_[0], b_[1], b_)
def am_baum(x, z, rad=1.0): return any(math.hypot(b[0] - x, b[1] - z) < rad for b in G_BAUM.bereich(x - rad, z - rad, x + rad, z + rad))
def im_karte(x, z): return XW + 6 < x < XE - 6 and ZN + 6 < z < ZS - 6

# ---------------- Straßenachsen (Basis-DLM)
segs = []
for f in ('AX_Strassenachse', 'AX_Fahrbahnachse', 'AX_Fahrwegachse'):
    p = f'{CACHE}/bayern/basisdlm/{f}.gml'
    if not os.path.exists(p): continue
    t = open(p, encoding='utf-8').read()
    for m in re.finditer(r'<gml:posList[^>]*>([^<]*)</gml:posList>', t):
        v = [float(c) for c in m.group(1).split()]
        pts = [(v[i] - EC, -(v[i + 1] - NC)) for i in range(0, len(v) - 1, 2)]
        for a, b in zip(pts, pts[1:]): segs.append((a[0], a[1], b[0], b[1]))
segs = [s for s in segs if min(s[0], s[2]) < XE + 60 and max(s[0], s[2]) > XW - 60 and min(s[1], s[3]) < ZS + 60 and max(s[1], s[3]) > ZN - 60]

G_SEG = Gitter(16.0)
for s_ in segs: G_SEG.setze(min(s_[0], s_[2]) - 1, min(s_[1], s_[3]) - 1, max(s_[0], s_[2]) + 1, max(s_[1], s_[3]) + 1, s_)
def strassen_abstand(x, z):
    best = 1e9
    for ax, az, bx, bz in G_SEG.bereich(x - 40, z - 40, x + 40, z + 40):   # weiter als 40 m zählt nicht (alle Aufrufer fragen nur nach Abständen < 4 m)
        dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
        t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2)) if l2 > 1e-12 else 0.0
        best = min(best, math.hypot(x - (ax + t * dx), z - (az + t * dz)))
    return best

# Kreuzungen: Endpunkte, an denen mehr als zwei Segmente zusammenkommen (auf 0,5 m gerundet)
ende = {}
for ax, az, bx, bz in segs:
    for p in ((ax, az), (bx, bz)):
        k = (round(p[0] * 2), round(p[1] * 2)); ende[k] = ende.get(k, 0) + 1
kreuzungen = [(k[0] / 2, k[1] / 2) for k, n in ende.items() if n > 2]

behaelter = []; plaetze = []   # plaetze: belegte Punkte für Abstände
G_PLATZ = Gitter(8.0)
def frei_punkt(x, z, abstand=1.2):
    return all(math.hypot(x - p[0], z - p[1]) >= abstand for p in G_PLATZ.bereich(x - abstand, z - abstand, x + abstand, z + abstand))
def lege(art, x, z, b, nr, abstand=1.2):
    behaelter.append(dict(id=f'{art[0]}{nr}', art=art, x=round(x, 2), z=round(z, 2), b=round(b, 3))); p_ = (x, z); plaetze.append(p_); G_PLATZ.punkt(x, z, p_)

# ---------------- Wohnhäuser: Haustür von außen
nr = 0
for i, h in enumerate(haeuser):
    t = h.get('tuer')
    if h['kl'] != 'wohn' or not t: continue
    nx, nz = t[3], t[4]
    for d in (0.9, 1.2, 1.6, 0.6):
        x, z = t[0] + nx * d, t[2] + nz * d
        if im_karte(x, z) and not im_haus(x, z, 0.3) and not am_baum(x, z, 0.8): break
    else: continue
    lege('haus', x, z, math.atan2(nx, nz), i); nr += 1
n_haus = nr

# ---------------- Garagentore (Instanzen i_tor in haeuser_inst.bin: x, y, z, Winkel, Breite, Höhe, Farbe)
with open(f'{WELT}/haeuser_inst.bin', 'rb') as f:
    n = struct.unpack('<I', f.read(4))[0]; hdr = json.loads(f.read(n)); body = f.read()
dt, off, ln, stride = hdr['i_tor']
tore = struct.unpack(f'<{ln // 4}f', body[off:off + ln])
n_garage = 0
for k in range(0, len(tore), stride):
    x0, y0, z0, w = tore[k:k + 4]
    nx, nz = math.sin(w), math.cos(w)
    for d in (0.9, 1.4, 2.0):
        x, z = x0 + nx * d, z0 + nz * d
        if im_karte(x, z) and not im_haus(x, z, 0.3) and not am_baum(x, z, 0.8): break
    else: continue
    if not frei_punkt(x, z, 2.5): continue   # zwei Tore einer Garagenzeile: eines genügt
    lege('garage', x, z, w, k // stride); n_garage += 1

# ---------------- Mülltonnen: 1–2 je Wohnhaus an der Straßenseite (neben der Haustür, seitlich versetzt)
n_tonne = 0
for i, h in enumerate(haeuser):
    t = h.get('tuer')
    if h['kl'] != 'wohn' or not t: continue
    nx, nz = t[3], t[4]; tx, tz = -nz, nx
    for s in (1, -1) if rng.random() < 0.5 else (-1, 1):
        ok = False
        for dn, dq in ((1.6, 2.6 * s), (2.2, 3.2 * s), (1.6, 4.0 * s)):
            x, z = t[0] + nx * dn + tx * dq, t[2] + nz * dn + tz * dq
            if im_karte(x, z) and not im_haus(x, z, 0.8) and not am_baum(x, z, 1.0) and frei_punkt(x, z, 1.5) and strassen_abstand(x, z) > 2.2: ok = True; break
        if ok:
            lege('tonne', x, z, math.atan2(nx, nz), f'{i}{"a" if s > 0 else "b"}'); n_tonne += 1
            if rng.random() < 0.55: break   # meist nur eine, manchmal zwei

# ---------------- Gewerbe: Kisten/Paletten neben der Tür oder am Gebäude – 13.12.2026 abgeschaltet (Gregor: standen an unmöglichen Orten, „lieber weg als falsch“;
# dafür sind Streugutbehälter und Hundebeutelspender durchsuchbar, gemeinsam/strassenmoebel.mjs strassenBehaelter). tools/kisten_stellen.mjs nicht mehr nötig.
KISTEN = False
n_kiste = 0
for i, h in enumerate(haeuser if KISTEN else []):
    if h['kl'] != 'gewerbe': continue
    t = h.get('tuer')
    if t:
        nx, nz = t[3], t[4]; tx, tz = -nz, nx; px, pz = t[0], t[2]; b = math.atan2(nx, nz)
    else:
        nx, nz, tx, tz, px, pz, b = 0, 1, 1, 0, h['x'], h['z'], 0
    for dn, dq in ((1.8, 2.6), (1.8, -2.6), (2.6, 3.4), (2.6, -3.4), (1.4, 4.4)):
        x, z = px + nx * dn + tx * dq, pz + nz * dn + tz * dq
        if im_karte(x, z) and not im_haus(x, z, 0.9) and not am_baum(x, z, 1.0) and frei_punkt(x, z, 1.8) and strassen_abstand(x, z) > 2.2:
            lege('kiste', x, z, b, i); n_kiste += 1; break

# ---------------- Autos: Luftbild-Auswertung des 2D-Spiels (soweit im Ausschnitt), dann entlang der Straßenachsen
autos = []; G_AUTO = Gitter(8.0)
def auto_dazu(a): autos.append(a); G_AUTO.punkt(a['x'], a['z'], a)
sx, sz = start.get('sx', 0), start.get('sz', 0)
AUTO_L, AUTO_B = 4.6, 1.9   # größtes Zivilauto (Opel 4,4 × 1,8; Pickup, Limousine ähnlich) plus 0,1 m
def auto_proben(x, z, w, rand=0.0):   # Rasterpunkte des Rechtecks (0,6-m-Raster) in Weltmetern
    nx, nz = math.sin(w), math.cos(w); aus = []
    for a in (-1.0, -0.5, 0.0, 0.5, 1.0):
        for b in (-1.0, -0.5, 0.0, 0.5, 1.0):
            l, q = a * (AUTO_L / 2 + rand), b * (AUTO_B / 2 + rand); aus.append((x + nx * l - nz * q, z + nz * l + nx * q))
    return aus
def im_auto(px, pz, a, rand=0.4):   # Punkt im (um rand vergrößerten) Rechteck des Autos a?
    nx, nz = math.sin(a['w']), math.cos(a['w']); dx, dz = px - a['x'], pz - a['z']
    return abs(dx * nx + dz * nz) <= AUTO_L / 2 + rand and abs(-dx * nz + dz * nx) <= AUTO_B / 2 + rand
def auto_platz_ok(x, z, w, mind=5.5):
    if not im_karte(x, z): return False
    proben = auto_proben(x, z, w)
    for q in proben:
        if im_haus(q[0], q[1], 0.5) or am_baum(q[0], q[1], 0.55): return False   # nichts im Haus, kein Stamm unter dem Auto (Stämme bis 0,35 m Radius sind unbedenklich: hindernisse_pruefen)
    if am_baum(x, z, 1.8): return False
    for a in G_AUTO.bereich(x - 6, z - 6, x + 6, z + 6):
        if math.hypot(x - a['x'], z - a['z']) < mind or any(im_auto(q[0], q[1], a) for q in proben) or any(im_auto(q[0], q[1], dict(x=x, z=z, w=w)) for q in auto_proben(a['x'], a['z'], a['w'])): return False
    if math.hypot(x - sx, z - sz) < 14: return False   # Safehouse-Start freihalten
    return not any(math.hypot(x - p[0], z - p[1]) < 2.6 for p in G_PLATZ.bereich(x - 2.6, z - 2.6, x + 2.6, z + 2.6))
G_KREUZ = Gitter(16.0)
for k_ in kreuzungen: G_KREUZ.punkt(k_[0], k_[1], k_)
def kreuzung_nah(x, z): return any(math.hypot(x - k[0], z - k[1]) < 11 for k in G_KREUZ.bereich(x - 11, z - 11, x + 11, z + 11))

kart = json.load(open(KARTE2D)) if os.path.exists(KARTE2D) else {}
n_luft = 0
for a in kart.get('autosLuftbild', []):
    E, N = 683670 + a['x'] / 8, 5306840 - a['y'] / 8
    x, z = E - EC, -(N - NC); w2 = a['winkel']
    if not (XW <= x <= XE and ZN <= z <= ZS): continue
    w = math.atan2(math.cos(w2), math.sin(w2))   # 2D-Winkel (cos, sin) in (x, z) → Blickwinkel nach Konvention (sin b, cos b)
    if auto_platz_ok(x, z, w, 5.0) and not kreuzung_nah(x, z):
        auto_dazu(dict(x=round(x, 2), z=round(z, 2), w=round(w, 3), typ=rng.randrange(4))); n_luft += 1

# Parkplätze (strassen.json `parken`, tools/boden_vorbereiten.py: Karte des 2D-Spiels, ALKIS-Nutzung): Autos in Reihen quer zur Längsrichtung, etwa die Hälfte der Plätze belegt
n_parkplatz = 0
if os.path.exists(f'{WELT}/strassen.json'):
    def im_poly_flach(p, x, z):
        d = False; j = len(p) - 2
        for i in range(0, len(p), 2):
            if (p[i + 1] > z) != (p[j + 1] > z) and x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]: d = not d
            j = i
        return d
    for poly in json.load(open(f'{WELT}/strassen.json')).get('parken', []):
        xs, zs = poly[0::2], poly[1::2]
        if len(xs) < 3 or (max(xs) - min(xs)) * (max(zs) - min(zs)) < 150: continue
        # Längsrichtung: längste Kante
        best = max(range(0, len(poly) - 2, 2), key=lambda i: math.hypot(poly[i + 2] - poly[i], poly[i + 3] - poly[i + 1]))
        ux, uz = poly[best + 2] - poly[best], poly[best + 3] - poly[best + 1]; l = math.hypot(ux, uz) or 1; ux, uz = ux / l, uz / l
        vx, vz = -uz, ux
        cx, cz = sum(xs) / len(xs), sum(zs) / len(zs)
        proj_u = [(x - cx) * ux + (z - cz) * uz for x, z in zip(xs, zs)]; proj_v = [(x - cx) * vx + (z - cz) * vz for x, z in zip(xs, zs)]
        n_lot = 0
        u = min(proj_u) + 1.3
        while u < max(proj_u) and n_lot < 16:
            v = min(proj_v) + 2.9
            while v < max(proj_v) and n_lot < 16:
                x, z = cx + ux * u + vx * v, cz + uz * u + vz * v
                ecken = [(x + ux * a + vx * b, z + uz * a + vz * b) for a, b in ((1.1, 2.4), (-1.1, 2.4), (1.1, -2.4), (-1.1, -2.4))]
                if rng.random() < 0.4 and all(im_poly_flach(poly, *q) for q in ecken):
                    w = math.atan2(vx, vz) + (0 if rng.random() < 0.5 else math.pi)   # quer zur Reihe (Parkbucht senkrecht zur Längsrichtung)
                    if auto_platz_ok(x, z, w, 2.3): auto_dazu(dict(x=round(x, 2), z=round(z, 2), w=round(w, 3), typ=rng.randrange(4))); n_lot += 1; n_parkplatz += 1
                v += 5.0
            u += 2.5
n_strasse = 0
ziel = max(round(42 * (meta["groesse"] / 500) ** 2), n_luft) + n_parkplatz   # gleich dichter Verkehr bei jeder Kartengröße (500 m: 42)
for si in rng.sample(range(len(segs)), len(segs)):
    if len(autos) >= ziel: break
    ax, az, bx, bz = segs[si]; l = math.hypot(bx - ax, bz - az)
    if l < 12: continue
    t = rng.uniform(0.25, 0.75); px, pz = ax + (bx - ax) * t, az + (bz - az) * t
    dx, dz = (bx - ax) / l, (bz - az) / l; seite = rng.choice((-1, 1))
    x, z = px - dz * 2.6 * seite, pz + dx * 2.6 * seite; w = math.atan2(dx, dz) + (0 if seite > 0 else math.pi)   # rechts am Rand, in Fahrtrichtung geparkt
    if strassen_abstand(x, z) > 3.4 or kreuzung_nah(x, z) or not auto_platz_ok(x, z, w): continue
    auto_dazu(dict(x=round(x, 2), z=round(z, 2), w=round(w, 3), typ=rng.randrange(4))); n_strasse += 1

# Auto-Behälter (Kofferraum): jedes zweite bis dritte Auto lässt sich durchsuchen
for k, a in enumerate(autos):
    if k % 2 == 0 or rng.random() < 0.3:
        behaelter.append(dict(id=f'a{k}', art='auto', x=a['x'], z=a['z'], b=a['w']))

json.dump(dict(behaelter=behaelter, autos=autos, hinweis='Erzeugt von tools/behaelter_vorbereiten.py; Autos aus Luftbild-Auswertung (2D-Spiel) und Straßenachsen (Basis-DLM, CC BY 4.0)'),
          open(f'{WELT}/behaelter.json', 'w'), separators=(',', ':'))
zaehl = {}
for b in behaelter: zaehl[b['art']] = zaehl.get(b['art'], 0) + 1
print('Behälter', zaehl, 'Autos', len(autos), f'(Luftbild {n_luft}, Parkplatz {n_parkplatz}, Straße {n_strasse})', 'Straßensegmente', len(segs), 'Kreuzungen', len(kreuzungen))
