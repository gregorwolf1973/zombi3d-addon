#!/usr/bin/env python3
# LVL2 Königsdorf-Wiesen, Stufe 4 (Gregor 19.12.): Verteidigungslinie in der Tiefe gestaffelt – keine durchgehenden Gräben, sondern kurze Abschnitte je Gruppe,
# Zug-Stützpunkte mit sich überschneidenden MG-Schussfeldern, eingegrabene Panzer, Tarn- und Drohnennetze. Vor der Stellung (vom Feind aus):
# Panzergraben → 3 Reihen Drachenzähne → Stacheldraht → 1. Linie (Stützpunkte) → eingegrabene Panzer → 2. Linie am Flugplatz.
# Maße nach FM 5-103 / ICDS „Fortification for drone warfare“ (Recherche 19.12.): Graben-Abschnitte 4–8 m mit Knicken, Draht 50–100 m vor den Ständen,
# Panzergraben 2,5 m tief / 4 m breit, Zähne in 3 Reihen, zweite Linie 400–600 m hinter der ersten (hier, wo der Platz es zulässt, ~250 m).
# Ausgabe: zombi3d/client/welt_koenigsdorf/verteidigung.json (Weltkoordinaten: x Ost, z Süd) und optional ein Vorschaubild auf dem Luftbild.
# Aufruf: python3 tools/lvl2_verteidigung.py [--bild datei.png]   (Frontlinie: Datei front_linie.json im Weltordner, sonst aus --front)
import json, math, os, sys, random

HIER = os.path.dirname(os.path.abspath(__file__))
WELT = os.path.join(HIER, '..', 'zombi3d', 'client', 'welt_koenigsdorf')
R = math.sqrt(0.5)
NO = (R, -R)           # Richtung zum Feind (gemeinsam/front.mjs NORDOST)

def lies(n): return json.load(open(os.path.join(WELT, n)))

def glatt(P, n):
    aus = []
    for i in range(len(P)):
        a, b = max(0, i - n), min(len(P), i + n + 1)
        aus.append((sum(p[0] for p in P[a:b]) / (b - a), sum(p[1] for p in P[a:b]) / (b - a)))
    return aus

def neu_abtasten(P, d=5.0):
    aus = [P[0]]; rest = 0.0
    for a, b in zip(P, P[1:]):
        l = math.dist(a, b); t = d - rest
        while t <= l:
            aus.append((a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l)); t += d
        rest = l - (t - d)
    return aus

class Linie:
    """Polylinie mit Bogenlänge s; quer n > 0 = zum Feind (Nordost-Seite), n < 0 = eigene Seite"""
    def __init__(self, P):
        self.P = P; self.s = [0.0]
        for a, b in zip(P, P[1:]): self.s.append(self.s[-1] + math.dist(a, b))
        self.lang = self.s[-1]
    def an(self, s):
        s = max(0, min(self.lang, s)); i = max(0, min(len(self.P) - 2, next((k for k in range(len(self.s) - 1) if self.s[k + 1] >= s), len(self.s) - 2)))
        a, b = self.P[i], self.P[i + 1]; l = max(1e-6, self.s[i + 1] - self.s[i]); t = (s - self.s[i]) / l
        tx, tz = (b[0] - a[0]) / l, (b[1] - a[1]) / l
        nx, nz = -tz, tx
        if nx * NO[0] + nz * NO[1] < 0: nx, nz = -nx, -nz
        return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), (tx, tz), (nx, nz)
    def punkt(self, s, n):
        p, _, q = self.an(s); return (p[0] + q[0] * n, p[1] + q[1] * n)
    def parallel(self, n, s0=0, s1=None, d=5):
        s1 = self.lang if s1 is None else s1; k = max(1, int((s1 - s0) / d))
        return [self.punkt(s0 + (s1 - s0) * i / k, n) for i in range(k + 1)]
    def richtung(self, s):
        _, t, q = self.an(s); return t, q

def winkel(v): return math.atan2(v[0], v[1])   # Gier wie im Spiel: 0 = +z (Süd), π/2 = +x (Ost)

# ---- Gelände: Häuser, Wasser, Straßen (Prüfungen) ----
def im_poly(x, z, P):
    c = False
    for i in range(len(P)):
        a, b = P[i], P[i - 1]
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1] + 1e-12) + a[0]: c = not c
    return c

def main():
    bild = sys.argv[sys.argv.index('--bild') + 1] if '--bild' in sys.argv else None
    meta = lies('meta.json'); halb = meta['groesse'] / 2
    st = lies('strassen.json'); haeuser = lies('haeuser_grund.json')
    wasser = [[(w['flaeche'][k], w['flaeche'][k + 1]) for k in range(0, len(w['flaeche']), 2)] for w in st.get('wasser', []) if 'flaeche' in w]
    fl = os.path.join(WELT, 'front_linie.json')
    if os.path.exists(fl): roh = json.load(open(fl))['p']
    else:
        roh = json.load(open(sys.argv[sys.argv.index('--front') + 1]))['linien']['400']
        roh = [tuple(p) for p in roh if -halb <= p[0] <= halb and -halb <= p[1] <= halb]
        roh = neu_abtasten(glatt(roh, 8), 5.0)
    F = Linie([tuple(p) for p in roh])
    nass = lambda x, z: any(im_poly(x, z, w) for w in wasser)
    haus = lambda x, z, r=4: any(min(math.dist((x, z), q) for q in h) < r or im_poly(x, z, h) for h in haeuser)
    frei = lambda x, z, r=4: abs(x) < halb - 10 and abs(z) < halb - 10 and not nass(x, z) and not haus(x, z, r)
    # Wald: mindestens 3 Bäume im Umkreis von 12 m (Raster 12 m) – dort kein Panzergraben und keine Zähne, sondern Baumverhau (Tagesanzeiger 2023: Baumstämme als Sperren)
    WR = 12; wg = {}
    for b in lies('baeume.json'): wg.setdefault((int(b[0] // WR), int(b[1] // WR)), []).append(b)
    def wald(x, z, r=12, n=3):
        i, j = int(x // WR), int(z // WR)
        return sum(1 for a in range(i - 1, i + 2) for c in range(j - 1, j + 2) for b in wg.get((a, c), []) if math.dist((x, z), b[:2]) < r) >= n
    wege = []
    for s in st['strassen']:
        if s['t'] in ('primary', 'secondary', 'tertiary', 'residential', 'track', 'service', 'unclassified'):
            p = s['p']; wege.append([(p[k], p[k + 1]) for k in range(0, len(p), 2)])

    def kreuzungen(L):   # Stellen s, an denen Wege die Parallele L kreuzen
        aus = []
        for w in wege:
            for a, b in zip(w, w[1:]):
                for i in range(len(L) - 1):
                    c, e = L[i], L[i + 1]
                    d1 = (b[0] - a[0], b[1] - a[1]); d2 = (e[0] - c[0], e[1] - c[1]); den = d1[0] * d2[1] - d1[1] * d2[0]
                    if abs(den) < 1e-9: continue
                    t = ((c[0] - a[0]) * d2[1] - (c[1] - a[1]) * d2[0]) / den; u = ((c[0] - a[0]) * d1[1] - (c[1] - a[1]) * d1[0]) / den
                    if 0 <= t <= 1 and 0 <= u <= 1: aus.append((i, (a[0] + t * d1[0], a[1] + t * d1[1]), winkel(d1)))
        return aus

    rnd = random.Random(1973)
    V = {'quelle': 'tools/lvl2_verteidigung.py', 'front': [[round(x, 1), round(z, 1)] for x, z in F.P]}

    # ---- Hindernisband (eigene Seite, n < 0) ----
    N_PG, N_ZAHN, N_DRAHT = -25, -48, -85
    L_pg = F.parallel(N_PG, d=5); kr = kreuzungen(L_pg)
    gassen = sorted({round(i * 5 / 1) for i, _, _ in kr})   # Wege: dort Igel statt Graben
    extra = [F.lang * 0.3, F.lang * 0.62]                    # zwei offene Gassen für Panzerangriffe (im Feuer der Stützpunkte)
    luecken = [(s, 'weg') for s in gassen] + [(s, 'gasse') for s in extra]
    def offen(s, breit=14): return any(abs(s - g) < breit for g, _ in luecken)
    # Panzergraben in Stücken zwischen den Lücken
    pg, stueck = [], []
    for k in range(0, int(F.lang / 5) + 1):
        s = k * 5; x, z = F.punkt(s, N_PG)
        if offen(s) or not frei(x, z, 6) or wald(x, z):
            if len(stueck) > 3: pg.append(stueck)
            stueck = []
        else: stueck.append([round(x, 1), round(z, 1)])
    if len(stueck) > 3: pg.append(stueck)
    V['panzergraben'] = {'tief': 2.5, 'breit': 4.0, 'wall': 1.0, 'linien': pg}
    # Drachenzähne: 3 versetzte Reihen, 2,4 m Raster
    zaehne = []
    for r in range(3):
        n = N_ZAHN - r * 2.4; s = (r % 2) * 1.2
        while s < F.lang:
            x, z = F.punkt(s, n)
            if not offen(s, 10) and frei(x, z, 3) and not wald(x, z): zaehne.append([round(x, 1), round(z, 1), round(rnd.uniform(-0.25, 0.25), 2)])
            s += 2.4
    V['drachenzaehne'] = zaehne
    # Baumverhau im Wald: gefällte Stämme kreuz und quer, zwei Bänder (statt Panzergraben und Zähnen) – [x, z, Gier, Länge, Durchmesser]
    verhau = []
    for n0 in (N_PG, N_ZAHN):
        s = rnd.uniform(0, 2)
        while s < F.lang:
            for dn in (-3, 3):
                x, z = F.punkt(s + rnd.uniform(-1, 1), n0 + dn + rnd.uniform(-1.5, 1.5))
                if wald(x, z) and frei(x, z, 4):
                    t, _ = F.richtung(s); verhau.append([round(x, 1), round(z, 1), round(winkel(t) + rnd.uniform(-0.5, 0.5), 2), round(rnd.uniform(6, 10), 1), round(rnd.uniform(0.3, 0.5), 2)])
            s += rnd.uniform(3, 4.5)
    V['verhau'] = verhau
    # Tschechenigel auf den Wegen (Lücken „weg“), dazu in den Gassen gestaffelt einzelne Igel (Panzer müssen Haken schlagen)
    igel = []
    for i, p, w in kr:
        for k in range(-2, 3):
            for reihe in (0, 1):
                q = (p[0] + math.cos(w) * 2.2 * k + NO[0] * (-4 * reihe), p[1] - math.sin(w) * 2.2 * k + NO[1] * (-4 * reihe))
                igel.append([round(q[0], 1), round(q[1], 1), round(rnd.uniform(0, math.pi), 2)])
    for g in extra:
        for k, (dn, dq) in enumerate([(-30, -5), (-36, 6), (-58, -3), (-64, 7)]):
            x, z = F.punkt(g + dq, dn); igel.append([round(x, 1), round(z, 1), round(rnd.uniform(0, math.pi), 2)])
    V['igel'] = igel
    # Stacheldraht: Doppelrolle, Gassen frei (dort Spanische Reiter, die man beiseite ziehen kann – später)
    draht, stueck = [], []
    for k in range(0, int(F.lang / 5) + 1):
        s = k * 5; x, z = F.punkt(s, N_DRAHT)
        if offen(s, 8) or not frei(x, z, 3):
            if len(stueck) > 2: draht.append(stueck)
            stueck = []
        else: stueck.append([round(x, 1), round(z, 1)])
    if len(stueck) > 2: draht.append(stueck)
    V['draht'] = draht
    V['gassen'] = [[round(s, 1), a] for s, a in luecken]

    # ---- Stützpunkte ----
    def abschnitt(s, n, laenge=32, seg=6, knick=1.6):
        """kurzer Zickzack-Graben einer Gruppe entlang der Front: Punkte (Abschnitte seg m, abwechselnd ±knick m quer)"""
        # gerade im eigenen Rahmen an der Mitte (parallel zur Front gezogen würde er an Biegungen der Front länger oder kürzer)
        P = []; k = int(laenge / seg); m0 = F.punkt(s, n); t, q = F.richtung(s)
        for i in range(k + 1):
            e, c = -laenge / 2 + i * seg, (knick if i % 2 else -knick)
            P.append((m0[0] + t[0] * e + q[0] * c, m0[1] + t[1] * e + q[1] * c))
        return [[round(x, 1), round(z, 1)] for x, z in P]
    def stand(s, n, art, blick=None, breite=None):
        x, z = F.punkt(s, n); t, q = F.richtung(s)
        b = winkel(q) if blick is None else blick
        e = {'art': art, 'x': round(x, 1), 'z': round(z, 1), 'blick': round(b, 3)}
        if breite: e['feld'] = breite
        return e
    sp_def = [  # (s Mitte, n Tiefe, Name)
        (F.lang * 0.20, -150, 'SP 1 Waldrand'),
        (F.lang * 0.40, -140, 'SP 2 Wiesen-Mitte'),
        (F.lang * 0.66, -150, 'SP 3 Feldweg'),
        (F.lang * 0.90, -140, 'SP 4 Südost'),
    ]
    sps, mgs = [], []
    for nr, (sm, nm, name) in enumerate(sp_def):
        sp = {'name': name, 'graeben': [], 'staende': [], 'unterstand': [], 'verbindung': [], 'netze': []}
        for g, (ds, dn) in enumerate([(-95, 10), (0, -15), (95, 5)]):        # drei Gruppen, in der Tiefe versetzt
            s, n = sm + ds, nm + dn
            sp['graeben'].append(abschnitt(s, n))
            for k in (-10, 2, 13): sp['staende'].append(stand(s + k, n + 3.0, 'kampf2'))
            sp['netze'].append({'art': 'tarn', 'p': abschnitt(s, n)[2:5]})
        # MG an den Flanken, Schussfeld schräg nach vorn über die Front des Nachbarn (Flankenfeuer, Sektoren überkreuzen sich)
        for seite in (-1, 1):
            s, n = sm + seite * 125, nm + 8
            t, q = F.richtung(s); d = (q[0] - seite * t[0] * 0.9, q[1] - seite * t[1] * 0.9); l = math.hypot(*d); d = (d[0] / l, d[1] / l)
            m = stand(s, n, 'mg', winkel(d), 50); sp['staende'].append(m); mgs.append(m)
        # Panzerabwehr: zurückgesetzt, mit Wechselstellung 60 m daneben
        sp['staende'].append(stand(sm - 30, nm - 45, 'pzabw', None, 70)); sp['staende'].append(stand(sm + 35, nm - 50, 'pzabw_wechsel', None, 70))
        # Unterstand hinter der Mitte, Verbindungsgraben gezackt nach hinten, darüber Drohnennetz
        mitte = sp['graeben'][1]; v0 = tuple(mitte[2])   # hinterer Knick der mittleren Gruppe
        t0_, q0_ = F.richtung(sm)   # nach hinten (−q), leicht im Zickzack (±3 m)
        vb = [v0] + [(v0[0] - q0_[0] * i * 10 + t0_[0] * (3 if i % 2 else -3), v0[1] - q0_[1] * i * 10 + t0_[1] * (3 if i % 2 else -3)) for i in range(1, 8)]
        ux, uz = (v0[0] - q0_[0] * 25 + t0_[0] * 4.5, v0[1] - q0_[1] * 25 + t0_[1] * 4.5); sp['unterstand'].append({'x': round(ux, 1), 'z': round(uz, 1), 'w': round(winkel(F.richtung(sm)[0]), 3), 'l': 3.0, 'b': 2.0})
        sp['verbindung'].append([[round(x, 1), round(z, 1)] for x, z in vb])
        sp['netze'].append({'art': 'drohne', 'p': [[round(x, 1), round(z, 1)] for x, z in vb]})
        sps.append(sp)
    V['stuetzpunkte'] = sps
    # Attrappen zwischen den Stützpunkten (ICDS: ≥ 50 % der Stellungen sind Attrappen)
    V['attrappen'] = [stand(s, n, 'attrappe') for s, n in [(F.lang * 0.26, -125), (F.lang * 0.53, -130), (F.lang * 0.78, -120), (F.lang * 0.05, -120)]]
    # Eingegrabene Panzer (Panzerdeckungsloch: Wanne unter Geländekante, Rampe nach hinten), zwischen den Linien, mit Tarnnetz
    V['panzerstellungen'] = []
    for s, n, art in [(F.lang * 0.25, -215, 'leopard'), (F.lang * 0.52, -225, 'leopard'), (F.lang * 0.70, -210, 'marder'), (F.lang * 0.85, -230, 'leopard')]:
        x, z = F.punkt(s, n)
        if frei(x, z, 10): V['panzerstellungen'].append({'art': art, 'x': round(x, 1), 'z': round(z, 1), 'blick': round(winkel(F.richtung(s)[1]), 3), 'l': 10.5, 'b': 4.6, 'tief': 1.3})
    # Zweite Linie: kurze Abschnitte am Flugplatzrand und vor den Hangars
    zweite = []
    for s, n in [(F.lang * 0.30, -330), (F.lang * 0.45, -300), (F.lang * 0.62, -300), (F.lang * 0.80, -320)]:
        x, z = F.punkt(s, n)
        if frei(x, z, 8): zweite.append({'graben': abschnitt(s, n, 26), 'staende': [stand(s - 8, n + 3, 'kampf2'), stand(s + 8, n + 3, 'mg', None, 50)]})
    # 21.12. Gregor: „der eine Kampfstand ist halb ins Safehouse gebaut“ – das MG stand 0,1 m vor der Hangarwand, Schussfeld in die Halle: diesen Abschnitt auf die Wiese rücken (weg von Hangar und Straße, geprüft in tests/stellungen_frei.test.mjs)
    def ruecken(o, dx, dz):
        if isinstance(o, dict): return {k: round(v + dx, 1) if k == 'x' else round(v + dz, 1) if k == 'z' else ruecken(v, dx, dz) if k in ('graben', 'staende', 'p') else v for k, v in o.items()}
        if isinstance(o, list) and len(o) == 2 and all(isinstance(v, (int, float)) for v in o): return [round(o[0] + dx, 1), round(o[1] + dz, 1)]
        return [ruecken(v, dx, dz) for v in o] if isinstance(o, list) else o
    if len(zweite) > 1: zweite[1] = ruecken(zweite[1], -4, -48)
    V['zweite_linie'] = zweite
    # Niemandsland: Krater (Feindseite, dichter nahe der Linie), Stümpfe kommen aus den Bäumen dort (Spiel)
    krater = []
    while len(krater) < 900:
        s = rnd.uniform(0, F.lang); n = 260 * rnd.random() ** 1.6 - 10
        x, z = F.punkt(s, n)
        if not frei(x, z, 6): continue
        r = rnd.choice([1.2, 1.5, 2.0, 2.5, 3.5, 5.0, 7.0]) if rnd.random() < 0.9 else rnd.uniform(8, 11)
        krater.append([round(x, 1), round(z, 1), round(r, 1), 1 if (r > 3 and rnd.random() < 0.35) else 0])   # 1 = Wasser drin
    for _ in range(140):   # weniger zwischen den Linien
        s = rnd.uniform(0, F.lang); n = -rnd.uniform(30, 300); x, z = F.punkt(s, n)
        if frei(x, z, 8): krater.append([round(x, 1), round(z, 1), round(rnd.choice([1.2, 1.5, 2.0, 3.0]), 1), 0])
    V['krater'] = krater
    V['niemandsland'] = {'tief': 260}
    # Befestigter Feindort (Tagesanzeiger 2023: Orte an den Hauptstraßen rundum befestigt): größte Häusergruppe auf der Feindseite, Grabenstücke rundum 25 m vor den
    # Häusern (Zickzack, Lücken an den Straßen), Stände mit Blick nach außen, MG an den Straßen
    def quer(x, z):   # n der Front an (x, z) (nächster Punkt)
        i = min(range(len(F.P)), key=lambda k: math.dist(F.P[k], (x, z))); _, _, q = F.an(F.s[i]); p = F.P[i]
        return (x - p[0]) * q[0] + (z - p[1]) * q[1]
    mitte = [(sum(q[0] for q in h) / len(h), sum(q[1] for q in h) / len(h)) for h in haeuser]
    feind = [i for i, m in enumerate(mitte) if quer(*m) > 60 and abs(m[0]) < halb - 40 and abs(m[1]) < halb - 40]
    gruppen, rest = [], set(feind)
    while rest:
        g = [rest.pop()]; k = 0
        while k < len(g):
            for j in list(rest):
                if math.dist(mitte[g[k]], mitte[j]) < 45: rest.discard(j); g.append(j)
            k += 1
        gruppen.append(g)
    ort = max(gruppen, key=len) if gruppen else []
    feindort = None
    if len(ort) >= 6:
        P = [q for i in ort for q in haeuser[i]]
        cx, cz = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
        # Umriss: je 10°-Strahl der weiteste Hauspunkt + 25 m
        ring = []
        for k in range(36):
            w = k * math.pi / 18; ux, uz = math.cos(w), math.sin(w)
            r = max([(p[0] - cx) * ux + (p[1] - cz) * uz for p in P if abs(-(p[0] - cx) * uz + (p[1] - cz) * ux) < 30] or [20]) + 25
            ring.append((cx + ux * r, cz + uz * r))
        ring = glatt(ring + ring[:4], 2)[:36]
        fg, staende, stueck = [], [], []
        for k in range(37):
            a, b = ring[k % 36], ring[(k + 1) % 36]
            for t in (0, 0.5):
                x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                ok = frei(x, z, 5) and not any(min(math.dist((x, z), q) for q in w) < 10 for w in wege)
                if ok: stueck.append((x, z))
                if (not ok or len(stueck) >= 4) and stueck:
                    if len(stueck) >= 3: fg.append(stueck)
                    stueck = [] if not ok else []
        if len(stueck) >= 3: fg.append(stueck)
        graeben = []
        for st_ in fg:   # Zickzack ±1,5 m quer
            Z = []
            for i, (x, z) in enumerate(st_):
                dx, dz = x - cx, z - cz; l = math.hypot(dx, dz) or 1; o = 1.5 if i % 2 else -1.5
                Z.append([round(x + dx / l * o, 1), round(z + dz / l * o, 1)])
            graeben.append(Z)
            mx, mz = st_[len(st_) // 2]; staende.append({'art': 'kampf2', 'x': round(mx, 1), 'z': round(mz, 1), 'blick': round(math.atan2(mx - cx, mz - cz), 3)})
        for w in wege:   # MG an den Straßen, die in den Ort führen (Schnitt mit dem Ring)
            for a, b in zip(w, w[1:]):
                for k in range(36):
                    c, e = ring[k], ring[(k + 1) % 36]; d1 = (b[0] - a[0], b[1] - a[1]); d2 = (e[0] - c[0], e[1] - c[1]); den = d1[0] * d2[1] - d1[1] * d2[0]
                    if abs(den) < 1e-9: continue
                    t = ((c[0] - a[0]) * d2[1] - (c[1] - a[1]) * d2[0]) / den; u = ((c[0] - a[0]) * d1[1] - (c[1] - a[1]) * d1[0]) / den
                    if 0 <= t <= 1 and 0 <= u <= 1:
                        x, z = c[0] + u * d2[0] + 8, c[1] + u * d2[1]
                        if not any(math.dist((x, z), (m['x'], m['z'])) < 40 for m in staende if m['art'] == 'mg'):
                            staende.append({'art': 'mg', 'x': round(x, 1), 'z': round(z, 1), 'blick': round(math.atan2(x - cx, z - cz), 3), 'feld': 70})
        feindort = {'name': 'Feindort', 'mitte': [round(cx, 1), round(cz, 1)], 'graeben': graeben, 'staende': staende, 'haeuser': len(ort)}
    V['feindort'] = feindort
    V['erdwerke'] = erdwerke(V, F, st)
    V['feind'] = [round(NO[0], 4), round(NO[1], 4)]
    V['spuren'] = spuren(V, F, frei, rnd)
    V['tote'] = tote(V, F, frei, rnd)
    json.dump(V, open(os.path.join(WELT, 'verteidigung.json'), 'w'), separators=(',', ':'))
    json.dump({'p': V['front']}, open(fl, 'w'), separators=(',', ':'))
    print('Front', round(F.lang), 'm · Panzergraben', sum(len(l) for l in pg) * 5, 'm in', len(pg), 'Stücken · Zähne', len(zaehne), '· Igel', len(igel), '· Draht', sum(len(l) for l in draht) * 5, 'm · Stützpunkte', len(sps), '· MG', len(mgs) + len(zweite), '· Panzer', len(V['panzerstellungen']), '· Krater', len(krater), '· Verhau', len(V['verhau']), '· Feindort', (V['feindort'] or {}).get('haeuser'), 'Häuser', len((V['feindort'] or {}).get('graeben', [])), 'Gräben')
    if bild: zeichnen(V, F, bild)

# ---- Erdwerke fürs Spiel (gemeinsam/erdwerke.mjs): Linien mit Profil und Feindrichtung, Kampfstände (Taschen), Krater; nichts auf Fahrbahnen ----
def erdwerke(V, F, st):
    segs = []
    for w in st['strassen']:
        if w['t'] in ('footway', 'path', 'cycleway', 'steps', 'pedestrian'): continue
        p = w['p']; h = w.get('b', 4) / 2
        segs += [((p[k], p[k + 1]), (p[k + 2], p[k + 3]), h) for k in range(0, len(p) - 3, 2)]
    def dseg(q, a, b):
        dx, dz = b[0] - a[0], b[1] - a[1]; L = dx * dx + dz * dz or 1; t = max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / L))
        return math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dz * t)
    def strasse(q, rand):
        return any(dseg(q, a, b) < h + rand for a, b, h in segs if abs(a[0] - q[0]) < 200 and abs(a[1] - q[1]) < 200)
    r1 = lambda v: [round(v[0], 3), round(v[1], 3)]
    def teilen(P, rand):   # Linie an Fahrbahnen auftrennen (Stücke mit ≥ 2 Punkten)
        aus, cur = [], []
        for q in P:
            if strasse(q, rand):
                if len(cur) >= 2: aus.append(cur)
                cur = []
            else: cur.append(q)
        if len(cur) >= 2: aus.append(cur)
        return aus
    def feind_bei(q):   # Frontnormale (zum Feind) am nächsten Frontpunkt
        i = min(range(len(F.P)), key=lambda k: math.dist(F.P[k], q)); return r1(F.an(F.s[i])[2])
    linien, staende = [], []
    def graben(P, art, feind=None, zentrum=None, kampf=True, tiefen=None):
        for T in ([P] if tiefen else teilen(P, 2.5)):
            l = {'art': art, 'p': [[round(x, 2), round(z, 2)] for x, z in T]}
            if zentrum: l['zentrum'] = zentrum
            else: l['feind'] = feind or feind_bei(T[len(T) // 2])
            if tiefen: l['tiefen'] = tiefen
            linien.append(l)
            if kampf and art == 'graben' and len(T) >= 3:   # Kampfstände an den vorderen Knicken (zur Feindseite), 0,6 m vor die Mittellinie
                for i in range(1, len(T) - 1):
                    a, b, c = T[i - 1], T[i], T[i + 1]
                    if zentrum: fx, fz = b[0] - zentrum[0], b[1] - zentrum[1]; fl = math.hypot(fx, fz) or 1; fd = (fx / fl, fz / fl)
                    else: fd = l['feind']
                    m = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
                    if (b[0] - m[0]) * fd[0] + (b[1] - m[1]) * fd[1] > 0.3:
                        staende.append({'x': round(b[0] + fd[0] * 0.6, 2), 'z': round(b[1] + fd[1] * 0.6, 2), 'r': 0.5, 'blick': round(math.atan2(fd[0], fd[1]), 3), 'art': 'kampf'})
    def nest(e):   # MG-/Panzerabwehr-Nest: kurzer V-Graben, Spitze zum Schussfeld, Stand an der Spitze
        b = e['blick']; d = (math.sin(b), math.cos(b)); q = (d[1], -d[0])
        spitze = (e['x'] + d[0] * 1.2, e['z'] + d[1] * 1.2)
        P = [(e['x'] - d[0] * 2.5 - q[0] * 3.5, e['z'] - d[1] * 2.5 - q[1] * 3.5), spitze, (e['x'] - d[0] * 2.5 + q[0] * 3.5, e['z'] - d[1] * 2.5 + q[1] * 3.5)]
        if any(strasse(p, 2) for p in P): return
        linien.append({'art': 'graben', 'p': [[round(x, 2), round(z, 2)] for x, z in P], 'feind': r1(d)})
        staende.append({'x': round(spitze[0] + d[0] * 0.6, 2), 'z': round(spitze[1] + d[1] * 0.6, 2), 'r': 0.6, 'blick': round(b, 3), 'art': e['art'], **({'feld': e['feld']} if 'feld' in e else {})})
    for sp in V['stuetzpunkte']:
        for g in sp['graeben']: graben([tuple(p) for p in g], 'graben')
        for v in sp['verbindung']: graben([tuple(p) for p in v], 'verbindung', kampf=False)
        for e in sp['staende']:
            if e['art'] != 'kampf2': nest(e)
    for zl in V['zweite_linie']:
        graben([tuple(p) for p in zl['graben']], 'graben')
        for e in zl['staende']:
            if e['art'] != 'kampf2': nest(e)
    for e in V['attrappen']: nest(e)
    fo = V.get('feindort')
    if fo:
        for g in fo['graeben']: graben([tuple(p) for p in g], 'graben', zentrum=fo['mitte'])
        for e in fo['staende']:
            if e['art'] == 'mg': nest(e)
    for l in V['panzergraben']['linien']: graben([tuple(p) for p in l], 'panzergraben', kampf=False)
    for p in V['panzerstellungen']:
        b = p['blick']; d = (math.sin(b), math.cos(b)); L = p['l'] / 2
        P = [(p['x'] + d[0] * L, p['z'] + d[1] * L), (p['x'] - d[0] * L, p['z'] - d[1] * L), (p['x'] - d[0] * (L + 8), p['z'] - d[1] * (L + 8))]
        graben(P, 'panzerloch', feind=r1(d), kampf=False, tiefen=[p['tief'], p['tief'], 0])
    krater = [k for k in V['krater'] if not strasse((k[0], k[1]), k[2] + 1.5)]
    print('Erdwerke:', len(linien), 'Linien,', len(staende), 'Stände,', len(krater), 'Krater (', len(V['krater']) - len(krater), 'auf Straßen weggelassen)')
    return {'linien': linien, 'staende': staende, 'krater': krater}

# ---- Kettenspuren (Gregor 19.12.: „Panzerkettenabdrücke“): Angriffe von der Feindseite her – auf die Gassen zu (dort durch oder liegengeblieben),
# am Panzergraben abgedreht und entlang, oder umgekehrt; Schritt 4 m, leichtes Schlingern, um Häuser und Wasser herum (sonst Ende)
def spuren(V, F, frei, rnd):
    gassen = [g for g, a in V['gassen'] if a == 'gasse']; aus = []
    for k in range(26):
        s = rnd.uniform(0.05, 0.95) * F.lang; n = rnd.uniform(200, 420); x, z = F.punkt(s, n)
        if not frei(x, z, 6): continue
        art = rnd.choice(['gasse', 'gasse', 'graben', 'graben', 'kehrt'])
        ziel_s = min(gassen, key=lambda g: abs(g - s)) if art == 'gasse' and gassen else s + rnd.uniform(-120, 120)
        P = [(x, z)]; w = None
        for i in range(160):
            # Ziel: Gasse (durch bis n = -70), Panzergraben (n = -18, dann entlang), Kehrt (n zufällig 20…120, dann zurück)
            stop_n = -70 if art == 'gasse' else -18 if art == 'graben' else rnd.uniform(20, 120) if i == 0 else None
            if i == 0: P_stop = stop_n
            tx, tz = F.punkt(ziel_s, P_stop if art != 'kehrt' else P_stop - 10)
            soll = math.atan2(tx - x, tz - z); w = soll if w is None else w + max(-0.25, min(0.25, (math.atan2(math.sin(soll - w), math.cos(soll - w))) * 0.35 + rnd.uniform(-0.12, 0.12)))
            nx, nz = x + math.sin(w) * 4, z + math.cos(w) * 4
            if not frei(nx, nz, 4): break
            x, z = nx, nz; P.append((x, z))
            if math.dist((x, z), (tx, tz)) < 6:
                if art == 'graben':   # am Graben abdrehen und 30–60 m entlang
                    t, _ = F.richtung(ziel_s); sg = rnd.choice([-1, 1])
                    for j in range(int(rnd.uniform(8, 15))):
                        x, z = x + t[0] * 4 * sg + rnd.uniform(-0.4, 0.4), z + t[1] * 4 * sg + rnd.uniform(-0.4, 0.4)
                        if not frei(x, z, 4): break
                        P.append((x, z))
                elif art == 'kehrt':  # Wendekreis und zurück
                    for j in range(30):
                        w += 0.22 if j < 14 else rnd.uniform(-0.1, 0.1); x, z = x + math.sin(w) * 4, z + math.cos(w) * 4
                        if not frei(x, z, 4): break
                        P.append((x, z))
                break
        if len(P) > 8: aus.append([[round(px, 1), round(pz, 1)] for px, pz in P])
    return aus

# ---- Gefallene (Gregor 19.12.): ~120, rund 80 % Feind vor Draht, Zähnen und Panzergraben, im Niemandsland; einige Bundeswehr zwischen den Linien.
# [x, z, Gier, Lage (0 Rücken, 1 Bauch), Seite ('n'/'bw'), Figur]
def tote(V, F, frei, rnd):
    ew = V['erdwerke']; zaehne = V['drachenzaehne']
    gz = {}
    for zx, zz, _ in zaehne: gz.setdefault((int(zx // 6), int(zz // 6)), []).append((zx, zz))
    def ok(x, z):
        if not frei(x, z, 3): return False
        for zx, zz in gz.get((int(x // 6), int(z // 6)), []):
            if math.dist((x, z), (zx, zz)) < 1.3: return False
        for l in ew['linien']:
            for a, b in zip(l['p'], l['p'][1:]):
                if min(abs(a[0] - x), abs(b[0] - x)) > 12 and (a[0] - x) * (b[0] - x) > 0: continue
                dx, dz = b[0] - a[0], b[1] - a[1]; L = dx * dx + dz * dz or 1; t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L))
                if math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < (3.0 if l['art'] == 'panzergraben' else 1.3): return False
        return True
    feind = ['g_s1', 'g_s2', 'g_s3', 'g_s4', 'g_s5']; bw = ['bw_m5', 'bw_m6']
    aus = []
    baender = [(-84, -72, 0.28), (-46, -30, 0.24), (-22, -15, 0.18), (0, 200, 0.30)]   # n von … bis, Anteil (Feind)
    gassen = [g for g, a in V['gassen'] if a == 'gasse']
    def setzen(anz, n0, n1, seite, haeufen=0.0):
        k = 0; versuche = 0
        while k < anz and versuche < anz * 60:
            versuche += 1
            s = (rnd.choice(gassen) + rnd.uniform(-40, 40)) if gassen and rnd.random() < haeufen else rnd.uniform(0.03, 0.97) * F.lang
            n = rnd.uniform(n0, n1); x, z = F.punkt(s, n)
            if not ok(x, z): continue
            t, q = F.richtung(s); vor = math.atan2(-q[0], -q[1]) if seite == 'n' else math.atan2(q[0], q[1])   # Feind lief auf uns zu (−q)
            bauch = 1 if rnd.random() < (0.55 if seite == 'n' else 0.45) else 0
            w = vor + rnd.uniform(-1.0, 1.0) + (math.pi if not bauch and rnd.random() < 0.5 else 0)   # rücklings oft nach hinten gefallen
            aus.append([round(x, 2), round(z, 2), round(w, 3), bauch, seite, rnd.choice(feind if seite == 'n' else bw)]); k += 1
    for n0, n1, anteil in baender: setzen(round(96 * anteil), n0, n1, 'n', 0.35)
    setzen(12, -60, 120, 'bw'); setzen(12, -260, -95, 'bw')
    return aus

def zeichnen(V, F, datei):
    sys.path.insert(0, '/home/gregor/code/ahnen-werkzeuge/pil')
    from PIL import Image, ImageDraw, ImageFont
    M = Image.new('RGB', (3072, 3072))
    for i in range(6):
        for j in range(6): M.paste(Image.open(os.path.join(WELT, f'luftbild_{i}_{j}_klein.jpg')), (i * 512, (5 - j) * 512))
    k = 3072 / 1500; px = lambda x, z: ((x + 750) * k, (z + 750) * k)
    D = ImageDraw.Draw(M, 'RGBA')
    for x, z, r, w in V['krater']:
        X, Y = px(x, z); rr = max(1.5, r * k); D.ellipse((X - rr, Y - rr, X + rr, Y + rr), fill=(70, 45, 25, 200) if not w else (60, 80, 90, 220))
    # MG-Schussfelder (400 m, ±Feld/2)
    for sp in V['stuetzpunkte'] + V['zweite_linie']:
        for s in sp['staende']:
            if s['art'] != 'mg': continue
            X, Y = px(s['x'], s['z']); b = s['blick']; f = math.radians(s['feld']) / 2; L = 400 * k
            pts = [(X, Y)] + [(X + math.sin(b + a) * L, Y + math.cos(b + a) * L) for a in [-f + i * 2 * f / 12 for i in range(13)]]
            D.polygon(pts, fill=(255, 60, 60, 38), outline=(255, 80, 80, 150))
    D.line([px(*p) for p in V['front']], fill=(255, 230, 0, 255), width=6)
    for l in V['panzergraben']['linien']: D.line([px(*p) for p in l], fill=(90, 50, 20, 255), width=10)
    for x, z, _ in V['drachenzaehne']: X, Y = px(x, z); D.rectangle((X - 1.6, Y - 1.6, X + 1.6, Y + 1.6), fill=(215, 215, 205, 255))
    for x, z, w, l, _ in V['verhau']:
        X, Y = px(x, z); dx, dy = math.sin(w) * l / 2 * k, math.cos(w) * l / 2 * k; D.line((X - dx, Y - dy, X + dx, Y + dy), fill=(150, 100, 50, 255), width=4)
    fo = V.get('feindort')
    if fo:
        for g in fo['graeben']: D.line([px(*p) for p in g], fill=(160, 0, 0, 255), width=7)
        for s in fo['staende']:
            X, Y = px(s['x'], s['z']); D.ellipse((X - 7, Y - 7, X + 7, Y + 7), fill=(255, 0, 255, 255) if s['art'] == 'mg' else (150, 0, 0, 255), outline=(0, 0, 0, 255), width=2)
    for l in V.get('spuren', []): D.line([px(*p) for p in l], fill=(60, 40, 25, 230), width=5)
    for t in V.get('tote', []): X, Y = px(t[0], t[1]); D.ellipse((X - 5, Y - 5, X + 5, Y + 5), fill=(255, 255, 255, 255) if t[4] == 'n' else (0, 120, 255, 255), outline=(0, 0, 0, 255))
    for l in V['draht']: D.line([px(*p) for p in l], fill=(250, 250, 250, 230), width=3)
    for x, z, _ in V['igel']: X, Y = px(x, z); D.line((X - 4, Y - 4, X + 4, Y + 4), fill=(20, 20, 20, 255), width=3); D.line((X - 4, Y + 4, X + 4, Y - 4), fill=(20, 20, 20, 255), width=3)
    farbe = {'kampf2': (0, 200, 255), 'mg': (255, 40, 40), 'pzabw': (255, 140, 0), 'pzabw_wechsel': (255, 200, 120), 'attrappe': (200, 200, 200)}
    for sp in V['stuetzpunkte'] + V['zweite_linie']:
        for g in (sp['graeben'] if 'graeben' in sp else [sp['graben']]): D.line([px(*p) for p in g], fill=(30, 15, 5, 255), width=7)
        for v in sp.get('verbindung', []): D.line([px(*p) for p in v], fill=(30, 15, 5, 255), width=4)
        for n in sp.get('netze', []):
            if n['art'] == 'drohne': D.line([px(*p) for p in n['p']], fill=(120, 255, 120, 160), width=14)
        for u in sp.get('unterstand', []): X, Y = px(u['x'], u['z']); D.rectangle((X - 7, Y - 7, X + 7, Y + 7), fill=(110, 70, 30, 255), outline=(0, 0, 0, 255), width=2)
        for s in sp['staende']:
            X, Y = px(s['x'], s['z']); c = farbe[s['art']]; D.ellipse((X - 7, Y - 7, X + 7, Y + 7), fill=c + (255,), outline=(0, 0, 0, 255), width=2)
    for s in V['attrappen']: X, Y = px(s['x'], s['z']); D.ellipse((X - 7, Y - 7, X + 7, Y + 7), fill=(200, 200, 200, 255), outline=(0, 0, 0, 255), width=2)
    for p in V['panzerstellungen']:
        X, Y = px(p['x'], p['z']); D.rectangle((X - 12, Y - 12, X + 12, Y + 12), fill=(40, 90, 40, 255), outline=(255, 255, 255, 255), width=3)
    for sp in V['stuetzpunkte']:
        g = sp['graeben'][1][3]; X, Y = px(*g); f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 34)
        D.text((X - 90, Y + 40), sp['name'], font=f, fill=(255, 255, 255, 255), stroke_width=3, stroke_fill=(0, 0, 0))
    f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 44)
    D.text((30, 30), 'LVL2 Verteidigung (Norden oben, Feind von rechts oben)\n'
           'gelb Front · braun dick Panzergraben · weiße Punkte Drachenzähne (3 Reihen) · weiß Draht · ✕ Igel\n'
           'dunkelbraun Grabenabschnitte · blau Kampfstand · rot MG + Schussfeld · orange Panzerabwehr (hell: Wechselst.)\n'
           'grün breit Drohnennetz über Verbindungsgraben · grünes Quadrat eingegrabener Panzer · grau Attrappe · braune Punkte Krater\nhellbraune Striche Baumverhau im Wald · dunkelrot Gräben Feindort (magenta: Feind-MG)',
           font=f, fill=(255, 255, 255, 255), stroke_width=4, stroke_fill=(0, 0, 0))
    M.save(datei)

if __name__ == '__main__': main()
