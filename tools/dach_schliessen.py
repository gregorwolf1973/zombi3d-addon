"""24.12. Gregor: „auf 1008 nahe 1007 steht dieses Haus und bei dem fehlt eine Dachhälfte“. In den LoD2-Daten ist an der Traufe ein Stück Dach ausgespart: ein tiefes Flachdach
(Dachterrasse), dahinter ein fensterloser Aufbau. Dieses Werkzeug schließt solche Einschnitte in kacheln/h_*.bin: Das Schrägdach läuft bis zur Traufe durch (mit Überstand,
Stirnbrett, Untersicht und Rinne aus haeuser.dach_bauen), die Außenwand reicht bis zum Dach, der Aufbau bekommt als Gaube Fenster (Loch und Laibung in der Wand, haeuser_inst.bin).
Es liest dieselben LoD2-Dateien wie haeuser.py, sucht die alten Dreiecke des Hauses in den Kacheln und tauscht nur sie. Nach haeuser.py, wandluecken_schliessen.mjs und
rathaus_bauen.mjs ausführen, danach `node tools/dachschnitt_eintragen.mjs`; ein zweiter Lauf ändert nichts.
Aufruf: python3 tools/dach_schliessen.py [welt|welt_koenigsdorf] [--pruefen] [--nur Nr,Nr] [--ziel Ordner]"""
import json, math, os, random, struct, sys, time
HIER = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HIER)
import haeuser as H
from haeuser import Netz, Wand, add, dot, mul, newell, norm, sub, vlen

arg = sys.argv[1:]; WELT = next((a for a in arg if a.startswith('welt')), 'welt'); PRUEFEN = '--pruefen' in arg
wert = lambda n: arg[arg.index(n) + 1] if n in arg else None
NUR = set(int(v) for v in wert('--nur').split(',')) if wert('--nur') else None
W = os.path.join(HIER, '../zombi3d/client', WELT); ZIEL = wert('--ziel') or W
CACHE = os.environ.get('ZOMBI3D_QUELLDATEN', os.path.expanduser('~/code/zombies-addon/tools/luftbild/cache' if WELT == 'welt' else '~/code/zombi3d-quellen/lvl2-koenigsdorf/cache'))
meta = json.load(open(f'{W}/meta.json')); GRUND = json.load(open(f'{W}/haeuser_grund.json')); INFO = json.load(open(f'{W}/haeuser_info.json'))['haeuser']
TIEF = (0.3, 3.0); BREIT = 2.4; SPANN = 4.2   # m: so tief liegt das Flachdach unter der Dachebene; Mindestlänge an der Traufe; höchstens so weit reicht es ins Haus
AUS = {897}                                   # Eingangsdach neben höherem Anbau, kein Einschnitt
AUFBAU = 0.75                                 # m: so viel Wand muss über dem geschlossenen Dach stehen, damit ein Gaubenfenster passt

def xz(p): return (p[0], p[2])
def flaeche2(r): return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2
def kante_auf(a, b, c, d, tol=0.06):
    """Strecken a–b und c–d (Grundriss) liegen aufeinander: gemeinsame Länge"""
    dx, dz = d[0] - c[0], d[1] - c[1]; L = math.hypot(dx, dz)
    if L < 1e-6: return 0
    ux, uz = dx / L, dz / L; q = lambda p: abs(-(p[0] - c[0]) * uz + (p[1] - c[1]) * ux); t = lambda p: (p[0] - c[0]) * ux + (p[1] - c[1]) * uz
    if q(a) > tol or q(b) > tol: return 0
    return max(0, min(L, max(t(a), t(b))) - max(0, min(t(a), t(b))))

def einschnitte(flaechen, rings, kl):
    """[(k tiefe Fläche, m Dachfläche, N, d, Kanten am Hausrand [(i)])] – Flachdächer, die an der Traufe aus einer Dachfläche ausgespart sind"""
    if kl not in ('wohn', 'gewerbe'): return []
    roofs = [(k, P) for k, (t, P) in enumerate(flaechen) if t != 'Wall']; aus = []
    eben = {k: norm(newell(P)) for k, P in roofs}
    for k in eben:
        if eben[k][1] < 0: eben[k] = mul(eben[k], -1)
    for k, F in roofs:
        if eben[k][1] < 0.985: continue
        y = sum(p[1] for p in F) / len(F); G = [xz(p) for p in F]; A = abs(flaeche2(G)); n = len(F)
        if A < 1.5: continue
        rand = [i for i in range(n) if any(kante_auf(G[i], G[(i + 1) % n], r[j], r[(j + 1) % len(r)]) > 0.7 * math.dist(G[i], G[(i + 1) % n]) for r in rings for j in range(len(r)))]
        best = None
        for m, P in roofs:
            N = eben[m]
            if m == k or not 0.35 < N[1] < 0.96: continue
            d = dot(N, P[0]); h = lambda p: (d - N[0] * p[0] - N[2] * p[1]) / N[1]; Q = [xz(p) for p in P]
            tief = [h(p) - y for p in G]
            if min(tief) < TIEF[0] or max(tief) > TIEF[1]: continue
            # Traufkante des Einschnitts: am Hausrand, längs der Traufe (waagrecht in der Dachebene), so tief wie die Traufe der Dachfläche
            fx, fz = N[0] / math.hypot(N[0], N[2]), N[2] / math.hypot(N[0], N[2])   # Falllinie nach außen
            tr = [i for i in rand if math.dist(G[i], G[(i + 1) % n]) > 0.3 and abs((G[(i + 1) % n][0] - G[i][0]) * fx + (G[(i + 1) % n][1] - G[i][1]) * fz) < 0.2 * math.dist(G[i], G[(i + 1) % n])]
            if sum(math.dist(G[i], G[(i + 1) % n]) for i in tr) < BREIT: continue
            # nur echte Einschnitte: ihre Vorderkante liegt auf der Traufe der Dachfläche. Weiter außen ist es ein Vorbau mit eigenem Flachdach (der bleibt)
            if min(h(G[i]) for i in tr for i in (i, (i + 1) % n)) < min(p[1] for p in P) - 0.15: continue
            q = [p[0] * fx + p[1] * fz for p in G]
            if max(q) - min(q) > SPANN: continue
            seite = sum(kante_auf(G[i], G[(i + 1) % n], Q[j], Q[(j + 1) % len(Q)]) for i in range(n) if i not in tr for j in range(len(Q)))
            if seite < 0.8: continue   # die Dachfläche muss seitlich anschließen
            if best is None or seite > best[0]: best = (seite, m, N, d, rand)
        if best: aus.append((k, best[1], best[2], best[3], best[4]))
    return aus

def vereinen(P, F, h):
    """Umriss der Dachfläche P (Grundriss) um F erweitern: gemeinsame Kantenstücke heben sich auf. → Liste von Ringen im Raum"""
    def kn(p): return (round(p[0], 2), round(p[1], 2))
    A, B = [xz(p) for p in P], [xz(p) for p in F]
    if flaeche2(A) < 0: A.reverse()
    if flaeche2(B) < 0: B.reverse()
    def teilen(R, andere):
        aus = []
        for i in range(len(R)):
            a, b = R[i], R[(i + 1) % len(R)]; L = math.dist(a, b)
            if L < 1e-4: continue
            ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
            ts = sorted(t for t in ((p[0] - a[0]) * ux + (p[1] - a[1]) * uz for p in andere if abs(-(p[0] - a[0]) * uz + (p[1] - a[1]) * ux) < 0.06) if 0.02 < t < L - 0.02)
            pk = [a] + [(a[0] + ux * t, a[1] + uz * t) for t in ts] + [b]; aus += list(zip(pk, pk[1:]))
        return aus
    alle = [(xz(p)) for p in P] + [xz(p) for p in F]
    def fang(p): return min((q for q in alle if math.dist(p, q) < 0.06), key=lambda q: alle.index(q), default=p)
    kanten = {}
    for a, b in teilen(A, B) + teilen(B, A):
        a, b = kn(fang(a)), kn(fang(b))
        if a == b: continue
        if (b, a) in kanten: del kanten[(b, a)]
        else: kanten[(a, b)] = 1
    nach = {}
    for a, b in kanten: nach.setdefault(a, []).append(b)
    ringe = []
    while any(nach.values()):
        s = next(a for a, v in nach.items() if v); r = [s]; p = s
        while True:
            if not nach.get(p): return None
            q = nach[p].pop(); 
            if q == s: break
            r.append(q); p = q
            if len(r) > 200: return None
        # Punkte auf geraden Stücken weglassen
        r = [r[i] for i in range(len(r)) if abs((r[i][0] - r[i - 1][0]) * (r[(i + 1) % len(r)][1] - r[i][1]) - (r[i][1] - r[i - 1][1]) * (r[(i + 1) % len(r)][0] - r[i][0])) > 0.004 * math.dist(r[i - 1], r[(i + 1) % len(r)])]
        if len(r) >= 3 and abs(flaeche2(r)) > 0.05: ringe.append([(p[0], h(p), p[1]) for p in r])
    # Bleibt unter dem Aufbau ein Loch übrig (Aufbau rückt ganz in die Dachfläche), läuft das Schrägdach darunter einfach durch: nur der äußere Ring zählt
    ringe.sort(key=lambda r: -abs(flaeche2([xz(p) for p in r])))
    if not ringe or any(not H.in_ring([xz(p) for p in ringe[0]], sum(p[0] for p in r) / len(r), sum(p[2] for p in r) / len(r)) for r in ringe[1:]): return None
    return ringe[0]

FERTIG = []   # je Haus: dict(nr, kachel, alt: 5 Netze, neu: 5 Netze, fenster)
def netze5(): return (Netz(True), Netz(), Netz(), Netz(), Netz())
echt = H.dach_bauen
nummer = {}
def haken(RZ, RF, HZ, MT, Wn, flaechen, walls, zg, dachfarbe, rng, kl, flach, putz, wmat, wcol, bay, holzf, lokal_zurueck, area):
    stand = rng.getstate(); rest = dict(zg=zg, dachfarbe=dachfarbe, kl=kl, flach=flach, putz=putz, wmat=wmat, wcol=wcol, bay=bay, holzf=holzf, lokal_zurueck=lokal_zurueck, area=area)
    B = sys._getframe(1).f_locals['B']; kn = sys._getframe(1).f_locals['kn']; offen = sys._getframe(1).f_locals['offen']; rings = B['rings']; nr = len(sys._getframe(1).f_locals['info'])
    faelle = einschnitte(flaechen, rings, kl)
    if nr in (AUS if WELT == 'welt' else ()) or (NUR is not None and nr not in NUR): faelle = []
    if not faelle: return
    fl = list(flaechen); weg = set(); wand_neu = []; gut = []; ebene = {}
    for k, m, N, d, tr in faelle:
        h = lambda p, N=N, d=d: (d - N[0] * p[0] - N[2] * p[1]) / N[1]
        u = vereinen(fl[m][1], fl[k][1], h)
        if not u: continue
        fl[m] = (fl[m][0], u); weg.add(k); gut.append((k, m, N, d, tr)); F = flaechen[k][1]
        for i in tr: wand_neu.append((F[i], F[(i + 1) % len(F)], h))
    if not gut: FERTIG.append(dict(nr=nr, id=B['id'], fehler='Umriss')); return
    alt, neu = netze5(), netze5()
    rng.setstate(stand); echt(alt[1], alt[2], alt[3], alt[4], alt[0], flaechen, walls, rng=rng, **rest)
    rng.setstate(stand); echt(neu[1], neu[2], neu[3], neu[4], neu[0], [f for i, f in enumerate(fl) if i not in weg], walls, rng=rng, **rest)
    # Außenwand vom alten Flachdach bis zur Dachebene
    for a, b, h in wand_neu:
        L = math.dist(xz(a), xz(b)); mx, mz = (a[0] + b[0]) / 2, (a[2] + b[2]) / 2; n = norm((b[2] - a[2], 0, a[0] - b[0]))
        if H.in_any(rings, mx + n[0] * 0.2, mz + n[2] * 0.2): n = mul(n, -1)
        w = min((w for w in walls if abs(dot(sub(a, w.o), w.n)) < 0.08 and dot(w.n, n) > 0.98), key=lambda w: abs(dot(sub((mx, a[1], mz), w.o), w.t)), default=None)
        ex = (w.umin, w.umax, w.eave, wmat if not (bay and w.giebel and wmat == 0) else 3) if w else (0.0, L, 99.0, wmat); u = lambda p: dot(sub(p, w.o), w.t) if w else 0.0
        ta, tb = (a[0], h(xz(a)) - 0.02, a[2]), (b[0], h(xz(b)) - 0.02, b[2]); pk = [a, b, tb, ta]
        neu[0].quad(pk, [(u(p) if w else (0.0 if p[0] == a[0] and p[2] == a[2] else L), p[1] - zg) for p in pk], n, wcol if ex[3] != 3 else putz, ex)
    # Gaubenfenster: Wände, die hinter dem Einschnitt über das Dach ragen
    fenster = []; tief = [(flaechen[k][1], N, d) for k, m, N, d, tr in gut]
    for w in walls:
        if w.L < 1.6 or offen[id(w)]: continue
        treffer = None
        for F, N, d in tief:
            G = [xz(p) for p in F]; a, b = w.world_xz(w.umin), w.world_xz(w.umax)
            if any(kante_auf(a, b, G[i], G[(i + 1) % len(G)], 0.12) > 0.6 * w.L for i in range(len(G))) and w.n[0] * N[0] + w.n[2] * N[2] > 0.8 * math.hypot(N[0], N[2]): treffer = (N, d)
        if not treffer: continue
        N, d = treffer; unten = max((d - N[0] * p[0] - N[2] * p[1]) / N[1] for p in (w.world_xz(w.umin), w.world_xz(w.umax))) - zg; oben = min(max((v for u, v in w.poly if abs(u - q) < 0.05), default=0) for q in (w.umin, w.umax))
        if oben - unten < AUFBAU: continue
        fh = min(1.05, oben - unten - 0.27); v0 = unten + 0.12 + (oben - unten - 0.27 - fh) / 2; fw = 0.95 if fh > 0.8 else 0.8; nn = max(1, int((w.L - 0.9) // 1.9)); rects = []
        for i in range(nn):
            uc = w.zentrum + (i - (nn - 1) / 2) * 1.9; r = (uc - fw / 2, uc + fw / 2, v0, v0 + fh)
            if not H.passt(w, *r, mu=0.2, mv=0.04): continue
            rects.append(r); fenster.append((w.P(uc, v0, 0) + (math.atan2(w.n[0], w.n[2]), fw, fh), 1.0))
        if not rects: continue
        wm = 3 if bay and w.giebel and wmat == 0 else wmat; col = wcol if wm != 3 else putz; ex = lambda rev=0: (w.umin, w.umax, w.eave, wm + 10 * rev)
        for q4 in H.zerlegen(w.poly, []): alt[0].quad([w.P(u, v, 0) for u, v in q4], [(u, v) for u, v in q4], w.Np, col, ex())
        for q4 in H.zerlegen(w.poly, rects): neu[0].quad([w.P(u, v, 0) for u, v in q4], [(u, v) for u, v in q4], w.Np, col, ex())
        for u0, u1, v0_, v1 in rects:
            for ua, va, ub, vb, nr_ in ((u0, v0_, u0, v1, w.t), (u1, v0_, u1, v1, mul(w.t, -1)), (u0, v0_, u1, v0_, (0, 1, 0)), (u0, v1, u1, v1, (0, -1, 0))):
                pk = [w.P(ua, va, 0), w.P(ub, vb, 0), w.P(ub, vb, -0.15), w.P(ua, va, -0.15)]
                neu[0].quad(pk, [(0, va), (0, vb), (0.15, vb), (0.15, va)] if ua == ub else [(ua, 0), (ub, 0), (ub, 0.15), (ua, 0.15)], nr_, putz if wm != 2 else (200, 200, 200), ex(1))
    FERTIG.append(dict(nr=nr, id=B['id'], kachel=kn, alt=alt, neu=neu, fenster=fenster, faelle=[dict(f=[xz(p) for p in flaechen[k][1]], y=flaechen[k][1][0][1]) for k, *_ in gut]))

def lesen(pfad):
    b = open(pfad, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; kopf = json.loads(b[4:4 + n]); f0 = 4 + n
    return kopf, {k: b[f0 + v[1]:f0 + v[1] + v[2]] for k, v in kopf.items()}
def schreib(pfad, kopf, felder):
    hdr = {}; off = 0; teile = []
    for k, v in kopf.items():
        b = felder[k]; pad = (-len(b)) % 4; hdr[k] = [v[0], off, len(b), *v[3:]]; teile.append(b + b'\0' * pad); off += len(b) + pad
    hj = json.dumps(hdr, separators=(',', ':')).encode(); hj += b' ' * ((-len(hj)) % 4)
    with open(pfad, 'wb') as f: f.write(struct.pack('<I', len(hj))); f.write(hj); f.write(b''.join(teile))

if __name__ == '__main__':
    t0 = time.time(); E0, N0, GR, EC, NC, NH, R = meta['e0'], meta['n0'], meta['groesse'], meta['mitteE'], meta['mitteN'], meta['nh'], meta['raster']
    hb = open(f'{W}/hoehe.bin', 'rb').read(); grid = struct.unpack(f'<{len(hb) // 4}f', hb)
    def gelaende(x, z):
        fc = min(max((x - meta['xw']) / R, 0), NH - 1.001); fr = min(max((z - meta['zn']) / R, 0), NH - 1.001); c, r = int(fc), int(fr); tc, tr = fc - c, fr - r; i = r * NH + c
        return (grid[i] * (1 - tc) + grid[i + 1] * tc) * (1 - tr) + (grid[i + NH] * (1 - tc) + grid[i + NH + 1] * tc) * tr
    H.dach_bauen = haken; H.schreiben = lambda *a: None; tmp = os.environ.get('TMPDIR', '/tmp') + f'/dach_schliessen_{os.getpid()}'; os.makedirs(tmp)
    H.bauen(CACHE, E0, N0, GR, EC, NC, meta['zref'], lambda e, n: (150, 90, 70), tmp, gelaende, log=lambda *a: None)
    for f in os.listdir(tmp): os.remove(f'{tmp}/{f}')
    os.rmdir(tmp)
    gut = [f for f in FERTIG if 'alt' in f]; falsch = [f['nr'] for f in gut if INFO[f['nr']]['id'] != f['id']]
    print(f'{len(gut)} Häuser mit Einschnitt, {len(FERTIG) - len(gut)} mit unklarem Umriss, falsche Nummern {falsch[:5]}; {time.time() - t0:.0f} s'); assert not falsch
    NAMEN = ('wand', 'dach', 'flach', 'holz', 'metall'); SPALTEN = dict(pos=('f', 3, 4), nrm=('b', 3, 1), uv=('f', 2, 4), col=('B', 3, 1), ex=('f', 4, 4)); NK = int(round(GR / 250)); neufenster = []; getauscht = 0; schon = 0; kaputt = []
    for kn in sorted({f['kachel'] for f in gut}):
        pfad = f'{W}/kacheln/h_{kn // NK}_{kn % NK}.bin'; kopf, F = lesen(pfad); plan = []
        idx = {n: list(struct.unpack(f"<{len(F[n + '_idx']) // 4}I", F[n + '_idx'])) for n in NAMEN if n + '_idx' in F}; nv = {n: len(F[n + '_pos']) // 12 for n in idx}; tot = {n: set() for n in idx}; dazu = {n: Netz(n == 'wand') for n in NAMEN}
        for f in (f for f in gut if f['kachel'] == kn):
            # alte Ecken als zusammenhängende Blöcke in der Kachel suchen (Dach, Holz, Metall am Stück; Wand je Viereck)
            loecher = {}; ok = True
            for n, A in zip(NAMEN, f['alt']):
                if not A.idx: continue
                p = struct.pack(f'<{len(A.pos)}f', *A.pos); stuecke = [(0, len(A.pos) // 3)] if n != 'wand' else [(i, i + 4) for i in range(0, len(A.pos) // 3, 4)]; loecher[n] = []
                for a, b in stuecke:
                    q = F[n + '_pos'].find(p[a * 12:b * 12])
                    while q >= 0 and q % 12: q = F[n + '_pos'].find(p[a * 12:b * 12], q + 1)
                    if q < 0: ok = False; break
                    loecher[n].append((q // 12, q // 12 + b - a))
                if not ok: break
            if not ok: schon += 1; kaputt.append(f['nr']); continue
            farbe = struct.unpack('3B', F['dach_col'][loecher['dach'][0][0] * 3:loecher['dach'][0][0] * 3 + 3]) if 'dach' in loecher else None
            for n, l in loecher.items():
                for a, b in l: tot[n].update(range(a, b))
            if farbe: f['neu'][1].col = list(farbe) * (len(f['neu'][1].pos) // 3)
            for n, A in zip(NAMEN, f['neu']):
                D = dazu[n]; b0 = len(D.pos) // 3
                for s in ('pos', 'nrm', 'uv', 'col') + (('ex',) if n == 'wand' else ()): getattr(D, s).extend(getattr(A, s))
                D.idx.extend(b0 + i for i in A.idx)
            neufenster += [(w, kn) for w in f['fenster']]; getauscht += 1
        for n in list(idx):
            T = tot[n]; I = idx[n]; I = [v for t in range(0, len(I), 3) if I[t] not in T for v in I[t:t + 3]] if T else I; D = dazu[n]
            F[n + '_idx'] = struct.pack(f'<{len(I) + len(D.idx)}I', *I, *(nv[n] + i for i in D.idx))
            for s, (typ, z, g) in SPALTEN.items():
                if f'{n}_{s}' in F: v = getattr(D, s); F[f'{n}_{s}'] += struct.pack(f'<{len(v)}{typ}', *v)
        if not PRUEFEN: schreib(f'{ZIEL}/kacheln/{os.path.basename(pfad)}', kopf, F)
    # Fenster hinten anhängen: die Nummern der vorhandenen bleiben gleich
    if neufenster and not PRUEFEN:
        kopf, F = lesen(f'{W}/haeuser_inst.bin'); s = kopf['i_fenster'][3]
        for (v, klein), kn in neufenster:
            z = (*v, *H.RAHMEN[0], klein); assert len(z) == s, (len(z), s); F['i_fenster'] += struct.pack(f'<{s}f', *z); F['t_fenster'] += struct.pack('<H', kn)
        schreib(f'{ZIEL}/haeuser_inst.bin', kopf, F)
    print(f'{getauscht} Häuser geschlossen, {schon} nicht gefunden (schon geschlossen oder anders nachbearbeitet) {kaputt[:20]}, {len(neufenster)} Gaubenfenster; {time.time() - t0:.0f} s')
    json.dump([dict(nr=f['nr'], id=f['id'], faelle=f['faelle'], fenster=len(f['fenster'])) for f in gut], open(os.environ.get('LISTE', '/dev/null'), 'w'))
