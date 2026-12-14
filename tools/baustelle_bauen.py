#!/usr/bin/env python3
# 13.12.2026 Baustelle Lorenzareal (zwischen Elbestraße und Banater Straße, Geretsried): Wohnblöcke im Rohbau nach den OSM-Umrissen
# (© OpenStreetMap-Mitwirkende, ODbL 1.0: building=construction/apartments, Baufeld „Bauvorhaben OPUS G“). Schreibt
#   - zombi3d/gemeinsam/baustelle_daten.mjs: Blöcke (Umriss, Geschosse, Gerüst-/Netzseiten, Dämmung, Treppenturm), Kräne, Container, Silo, Toilette
#   - client/welt/zaeune.json: Bauzaun (art 0, 2,0 m, 7. Wert 1 = Bauzaun) um das Baufeld und die Südblöcke, Lücken an Straßen und zwei Einfahrten
#   - client/welt/baeume.json, pflanzen.json, behaelter.json: Bäume, Büsche, Autos und Behälter auf der Baustelle entfallen
#   - client/welt/boden.bin: Kies (schotter) mit Erdflecken auf der Baustelle; client/welt/hoehe.bin: Kiesberge (Höchstwert, mehrfach aufrufbar)
# Gezeichnet von client/baustelle.mjs, Hindernisse gemeinsam/baustelle.mjs (Server und Client gleich). Mehrfach aufrufbar (gleiches Ergebnis).
# Aufruf: python3 tools/baustelle_bauen.py [osm.json]
import json, math, os, sys, zlib, struct

WURZEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
WELT = os.path.join(WURZEL, 'zombi3d/client/welt')
ROH = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/code/zombi3d-quellen/lorenzareal/osm_lorenzareal_2026-12-13.json')
AUS_MJS = os.path.join(WURZEL, 'zombi3d/gemeinsam/baustelle_daten.mjs')
BEREICH = (-620, -340, -310, -95)   # x0, x1, z0, z1: nur Blöcke des Lorenzareals


def utm32(lat, lon):   # wie tools/solar_bauen.py
    a = 6378137.0; f = 1 / 298.257222101; k0 = 0.9996; e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    phi = math.radians(lat); lam = math.radians(lon) - math.radians(9)
    N = a / math.sqrt(1 - e2 * math.sin(phi) ** 2); T = math.tan(phi) ** 2; C = ep2 * math.cos(phi) ** 2; A = lam * math.cos(phi)
    e4 = e2 * e2; e6 = e4 * e2
    M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi)
             + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi) - (35 * e6 / 3072) * math.sin(6 * phi))
    E = 500000 + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120)
    Nn = k0 * (M + N * math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    return E, Nn


def lies(n): return json.load(open(os.path.join(WELT, n)))
def schreib(n, d): json.dump(d, open(os.path.join(WELT, n), 'w'), ensure_ascii=False, separators=(',', ':'))
def h01(*w): return zlib.crc32(('|'.join(str(v) for v in w)).encode()) / 2 ** 32


meta = lies('meta.json')
def spiel(p):
    E, N = utm32(p['lat'], p['lon']); return (round(E - meta['mitteE'], 2), round(-(N - meta['mitteN']), 2))


def im_poly(P, x, z):
    c = False; j = len(P) - 1
    for i in range(len(P)):
        if (P[i][1] > z) != (P[j][1] > z) and x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1] + 1e-12) + P[i][0]: c = not c
        j = i
    return c


def flaeche(P): return sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P))) / 2


def seg_abstand(x, z, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dz * dz or 1e-9
    t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); return math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)


def ring_abstand(P, x, z):
    if im_poly(P, x, z): return 0.0
    return min(seg_abstand(x, z, P[i - 1], P[i]) for i in range(len(P)))


def vereinfachen(P, grad=8, mind=1.2):
    P = [q for k, q in enumerate(P) if math.dist(q, P[k - 1]) > 0.05]
    geaendert = True
    while geaendert and len(P) > 3:
        geaendert = False
        for i in range(len(P)):
            a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
            w1 = math.atan2(b[1] - a[1], b[0] - a[0]); w2 = math.atan2(c[1] - b[1], c[0] - b[0]); d = abs(w2 - w1)
            if d > math.pi: d = 2 * math.pi - d
            if d < math.radians(grad) or math.dist(a, b) < mind: P.pop(i); geaendert = True; break
    return P


def nach_aussen(P, d):   # Umriss um d m versetzen (d < 0: nach innen), Ecken über Winkelhalbierende
    s = 1 if flaeche(P) > 0 else -1; n = len(P); aus = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        def nor(p, q):
            dx, dz = q[0] - p[0], q[1] - p[1]; l = math.hypot(dx, dz) or 1; return (s * dz / l, -s * dx / l)
        n1, n2 = nor(a, b), nor(b, c); mx, mz = n1[0] + n2[0], n1[1] + n2[1]; l = math.hypot(mx, mz) or 1; mx, mz = mx / l, mz / l
        k = max(0.4, mx * n1[0] + mz * n1[1]); aus.append((b[0] + mx * d / k, b[1] + mz * d / k))
    return aus


def huelle(pkt):   # konvexe Hülle (Andrew)
    p = sorted(set(pkt))
    def kr(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    u, o = [], []
    for q in p:
        while len(u) >= 2 and kr(u[-2], u[-1], q) <= 0: u.pop()
        u.append(q)
    for q in reversed(p):
        while len(o) >= 2 and kr(o[-2], o[-1], q) <= 0: o.pop()
        o.append(q)
    return u[:-1] + o[:-1]


# 1. OSM lesen: Baufeld und Blöcke
osm = json.load(open(ROH))['elements']
feld, roh = None, []
for e in osm:
    t = e.get('tags', {})
    if e['type'] != 'way': continue
    P = [spiel(p) for p in e['geometry']]
    if P[0] == P[-1]: P = P[:-1]
    if t.get('name') == 'Bauvorhaben OPUS G': feld = P
    elif t.get('building') in ('construction', 'apartments'):
        cx = sum(q[0] for q in P) / len(P); cz = sum(q[1] for q in P) / len(P)
        if BEREICH[0] <= cx <= BEREICH[1] and BEREICH[2] <= cz <= BEREICH[3]: roh.append((e['id'], t.get('building'), P, cx, cz))
assert feld, 'Baufeld fehlt in ' + ROH
grund = lies('haeuser_grund.json')
def in_haus(x, z, rand=0.0):
    for G in grund:
        if min(q[0] for q in G) - rand <= x <= max(q[0] for q in G) + rand and min(q[1] for q in G) - rand <= z <= max(q[1] for q in G) + rand and (im_poly(G, x, z) or (rand and ring_abstand(G, x, z) < rand)): return True
    return False

bloecke = []
for oid, art, P, cx, cz in sorted(roh, key=lambda r: r[0]):
    if in_haus(cx, cz): continue   # schon als fertiges LoD2-Haus im Spiel
    R = vereinfachen(P)
    if flaeche(R) < 0: R = R[::-1]   # gegen den Uhrzeigersinn (Fläche > 0)
    A = abs(flaeche(R)); sued = cz < -215 and not im_poly(feld, cx, cz)
    u = h01(oid, 'stufe'); kanten = [i for i in range(len(R)) if math.dist(R[i], R[(i + 1) % len(R)]) >= 8]
    lang = sorted(kanten, key=lambda i: -math.dist(R[i], R[(i + 1) % len(R)]))
    g = 6 if A > 1200 or h01(oid, 'g') < 0.55 else 5
    if sued: stufe = 'fast' if u < 0.6 else 'netz'
    else: stufe = 'roh' if u < 0.3 else 'geruest' if u < 0.65 else 'netz'
    if stufe == 'roh': geruest = [i for i in lang[:1] if h01(oid, 'r') < 0.5]; daemm = 0
    elif stufe == 'fast': geruest = [i for i in lang[:1]]; daemm = g
    else: geruest = [i for i in kanten if h01(oid, i, 'k') < 0.75] or lang[:1]; daemm = 1 + int(h01(oid, 'd') * (g - 1))
    netz = [i for i in geruest if stufe == 'netz' and (i == lang[0] or h01(oid, i, 'n') < 0.5)]
    treppe = [lang[0], 0.25 + 0.5 * h01(oid, 't')] if geruest and lang and lang[0] in geruest else None
    bloecke.append({'id': oid, 'ring': [[round(x, 2), round(z, 2)] for x, z in R], 'g': g, 'stufe': stufe, 'geruest': geruest, 'netz': netz, 'daemm': daemm, 'treppe': treppe, 'oben': 1 if stufe == 'roh' and h01(oid, 'o') < 0.6 else 0, 'sued': 1 if sued else 0})
print('Blöcke:', len(bloecke), {s: sum(b['stufe'] == s for b in bloecke) for s in ('roh', 'geruest', 'netz', 'fast')})

# 2. Bereiche: Baufeld (nach innen versetzt) und die Südblöcke (Hülle + 5 m)
sued_pkt = [tuple(q) for b in bloecke if b['sued'] for q in b['ring']]
bereiche = [nach_aussen(feld if flaeche(feld) > 0 else feld[::-1], -1.5)]
if sued_pkt: H = huelle(sued_pkt); bereiche.append(nach_aussen(H if flaeche(H) > 0 else H[::-1], 5.0))
def auf_baustelle(x, z): return any(im_poly(B, x, z) for B in bereiche)
def in_block(x, z, rand=0.0): return any(im_poly(b['ring'], x, z) or (rand and ring_abstand(b['ring'], x, z) < rand) for b in bloecke)

sj = lies('strassen.json')['strassen']
strassen = [s for s in sj if s['t'] != 'rail' and len(s['p']) >= 4]
def nah_strasse(x, z, mehr=1.0):
    for s in strassen:
        p = s['p']; w = s['b'] / 2 + max(s.get('gl', 0), s.get('gr', 0)) + mehr
        for i in range(0, len(p) - 2, 2):
            if seg_abstand(x, z, (p[i], p[i + 1]), (p[i + 2], p[i + 3])) < w: return True
    return False

# 3. Kräne, Kiesberge, Container, Silo, Toilette an freien Stellen (deterministisch: Raster, nach Bewertung)
def randabstand(x, z): return max((min(seg_abstand(x, z, B[i - 1], B[i]) for i in range(len(B))) for B in bereiche if im_poly(B, x, z)), default=0)
def frei(x, z, r): return auf_baustelle(x, z) and randabstand(x, z) >= r + 1 and not in_block(x, z, r) and not nah_strasse(x, z, r) and not in_haus(x, z, r)
kand = [(x, z) for x in range(-610, -300, 4) for z in range(-300, -95, 4) if frei(x, z, 3)]
def blockabstand(x, z): return min(ring_abstand(b['ring'], x, z) for b in bloecke)
belegt = []
def nimm(n, r_frei, mindab, bew):
    aus = []
    for x, z in sorted(kand, key=lambda q: bew(*q)):
        if len(aus) >= n: break
        if not frei(x, z, r_frei) or any(math.hypot(x - a, z - c) < max(mindab, r + r_frei) for a, c, r in belegt): continue
        aus.append((x, z)); belegt.append((x, z, r_frei))
    return aus
kraene = [{'x': x, 'z': z, 'h': round(34 + 10 * h01(x, z, 'h'), 1), 'l': round(38 + 12 * h01(x, z, 'l'), 1), 'w': round(h01(x, z, 'w') * 6.283, 3)}
          for x, z in nimm(4, 3.5, 55, lambda x, z: abs(blockabstand(x, z) - 5) + h01(x, z) * 2)]
kies = [{'x': x, 'z': z, 'r': round(5.5 + 2.5 * h01(x, z, 'r'), 1), 'h': round(2.2 + 1.4 * h01(x, z, 'k'), 1)} for x, z in nimm(4, 7.5, 25, lambda x, z: abs(blockabstand(x, z) - 12) + h01(x, z, 'kb') * 6)]
tor = [min((q for B in bereiche[:1] for q in B), key=lambda q: math.hypot(q[0] + 430, q[1] + 105))]
container = [{'x': x, 'z': z, 'w': round(h01(x, z, 'cw') * 3.1416, 3), 'n': 1 + (h01(x, z, 'cn') < 0.6)} for x, z in nimm(3, 4.5, 14, lambda x, z: math.hypot(x - tor[0][0], z - tor[0][1]) + h01(x, z, 'c') * 8)]
silo = [{'x': x, 'z': z} for x, z in nimm(2, 2.2, 40, lambda x, z: abs(blockabstand(x, z) - 4) + h01(x, z, 's') * 3)]
dixi = [{'x': x, 'z': z, 'w': round(h01(x, z, 'dw') * 6.283, 3)} for x, z in nimm(2, 1.2, 30, lambda x, z: math.hypot(x - tor[0][0], z - tor[0][1]) + h01(x, z, 'd') * 20)]
print('Kräne', len(kraene), 'Kies', len(kies), 'Container', len(container), 'Silo', len(silo), 'Toiletten', len(dixi))

# 4. Bauzaun: Bereichsränder in Stücken ≤ 2,5 m; nicht auf Straßen/Gehwegen, nicht in Häusern/Blöcken, zwei Einfahrten (6 m)
einfahrt = [tor[0]] + ([min(bereiche[0], key=lambda q: math.hypot(q[0] + 565, q[1] + 185))] if bereiche else [])
zaun = []
for B in bereiche:
    for i in range(len(B)):
        a, b = B[i], B[(i + 1) % len(B)]; L = math.dist(a, b); n = max(1, math.ceil(L / 2.5))
        for k in range(n):
            p = (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); q = (a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n); m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if any(math.hypot(m[0] - e[0], m[1] - e[1]) < 3.2 for e in einfahrt): continue
            if nah_strasse(*m, 0.6):   # an der Straße: nach innen rücken (bis 8 m), statt den Zaun wegzulassen
                l = math.dist(a, b) or 1; nx, nz = -(b[1] - a[1]) / l, (b[0] - a[0]) / l
                if not im_poly(B, m[0] + nx * 0.5, m[1] + nz * 0.5): nx, nz = -nx, -nz
                for d in range(1, 9):
                    p2, q2, m2 = (p[0] + nx * d, p[1] + nz * d), (q[0] + nx * d, q[1] + nz * d), (m[0] + nx * d, m[1] + nz * d)
                    if not any(nah_strasse(*v, 0.6) for v in (p2, q2, m2)): p, q, m = p2, q2, m2; break
                else: continue
            if in_haus(*m, 0.8) or in_block(*m, 0.8): continue
            zaun.append([0, 2.0, round(p[0], 2), round(p[1], 2), round(q[0], 2), round(q[1], 2), 1])
z = lies('zaeune.json'); z['l'] = [l for l in z['l'] if not (len(l) > 6 and l[6] == 1)] + zaun
if 'Bauzaun' not in z['quelle']: z['quelle'] += '; Bauzaun Lorenzareal: tools/baustelle_bauen.py'
schreib('zaeune.json', z)
print('Bauzaun:', len(zaun), 'Stücke,', round(sum(math.dist(l[2:4], l[4:6]) for l in zaun)), 'm')

# 5. Bäume, Büsche, Autos, Behälter auf der Baustelle entfernen
b0 = lies('baeume.json'); b1 = [b for b in b0 if not auf_baustelle(b[0], b[1]) and not in_block(b[0], b[1], 1.5)]; schreib('baeume.json', b1)
pf = lies('pflanzen.json'); n0 = len(pf['p']); pf['p'] = [e for e in pf['p'] if not auf_baustelle(e[0], e[1]) and not in_block(e[0], e[1], 1.0)]; schreib('pflanzen.json', pf)
bh = lies('behaelter.json'); na, nb = len(bh['autos']), len(bh['behaelter'])
bh['autos'] = [a for a in bh['autos'] if not auf_baustelle(a['x'], a['z']) and not in_block(a['x'], a['z'], 2.5)]
bh['behaelter'] = [a for a in bh['behaelter'] if not auf_baustelle(a['x'], a['z']) and not in_block(a['x'], a['z'], 1.0)]
bh['paletten'] = [a for a in bh['paletten'] if not auf_baustelle(a[0], a[1])]
schreib('behaelter.json', bh)
print('entfernt: Bäume', len(b0) - len(b1), 'Pflanzen', n0 - len(pf['p']), 'Autos', na - len(bh['autos']), 'Behälter', nb - len(bh['behaelter']))

# 6. Boden: Kies, Erdflecken; Kiesberge ins Höhenmodell (Höchstwert über dem tiefsten Punkt des Fußkreises)
bpfad = os.path.join(WELT, 'boden.bin'); bd = bytearray(open(bpfad, 'rb').read()); nb_ = int(round(math.sqrt(len(bd)))); zb = meta['groesse'] / nb_
ox, oz = -meta['xw'], -meta['zn']
x_min = min(q[0] for B in bereiche for q in B); x_max = max(q[0] for B in bereiche for q in B); z_min = min(q[1] for B in bereiche for q in B); z_max = max(q[1] for B in bereiche for q in B)
geaendert = 0
for j in range(int((z_min + oz) / zb), int((z_max + oz) / zb) + 1):
    for i in range(int((x_min + ox) / zb), int((x_max + ox) / zb) + 1):
        x, zz = (i + 0.5) * zb - ox, (j + 0.5) * zb - oz
        if not auf_baustelle(x, zz): continue
        erde = (math.sin(x * 0.11 + zz * 0.05) + math.sin(x * 0.037 - zz * 0.13 + 2)) > 1.1
        v = 3 if erde else 2
        if any(math.hypot(x - k['x'], zz - k['z']) < k['r'] for k in kies): v = 2
        if bd[j * nb_ + i] != v: bd[j * nb_ + i] = v; geaendert += 1
open(bpfad, 'wb').write(bd)
hpfad = os.path.join(WELT, 'hoehe.bin'); hb = bytearray(open(hpfad, 'rb').read()); n = meta['nh']; R = meta['raster']
H = list(struct.unpack('<%df' % (n * n), hb)); gehoben = 0
for k in kies:
    zellen = [(i, j) for j in range(int((k['z'] - k['r'] - 3 * R - meta['zn']) / R), int((k['z'] + k['r'] + 3 * R - meta['zn']) / R) + 2) for i in range(int((k['x'] - k['r'] - 3 * R - meta['xw']) / R), int((k['x'] + k['r'] + 3 * R - meta['xw']) / R) + 2)]
    fuss = min(H[j * n + i] for i, j in zellen if k['r'] < math.hypot(meta['xw'] + i * R - k['x'], meta['zn'] + j * R - k['z']) <= k['r'] + 2 * R)   # Ring außerhalb des Bergs: bleibt beim nächsten Lauf gleich
    for i, j in zellen:
        d = math.hypot(meta['xw'] + i * R - k['x'], meta['zn'] + j * R - k['z']) / k['r']
        if d >= 1: continue
        y = fuss + k['h'] * (1 - d) ** 1.15
        if y > H[j * n + i] + 1e-4: H[j * n + i] = y; gehoben += 1
open(hpfad, 'wb').write(struct.pack('<%df' % (n * n), *H))
print('Boden geändert:', geaendert, 'Zellen; Höhe angehoben:', gehoben, 'Punkte')

daten = {'quelle': 'OpenStreetMap-Mitwirkende (ODbL 1.0), tools/baustelle_bauen.py', 'mitteE': meta['mitteE'], 'mitteN': meta['mitteN'], 'gh': 3.0,
         'bloecke': bloecke, 'kraene': kraene, 'kies': kies, 'container': container, 'silo': silo, 'dixi': dixi}
with open(AUS_MJS, 'w') as f:
    f.write('// 13.12.2026 Baustelle Lorenzareal – erzeugt von tools/baustelle_bauen.py (nicht von Hand ändern). Umrisse: © OpenStreetMap-Mitwirkende, ODbL 1.0\n')
    f.write('export const BAUSTELLE = ' + json.dumps(daten, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('geschrieben:', os.path.relpath(AUS_MJS, WURZEL), os.path.getsize(AUS_MJS) // 1024, 'KB')
