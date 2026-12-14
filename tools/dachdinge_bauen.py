#!/usr/bin/env python3
"""Dachdinge (13.12.): erzeugt NUR zombi3d/client/welt/dachdinge.bin – Dachfenster (Bild-Vierecke 2 cm über der Dachfläche), Schornsteine am First, Satellitenschüsseln.
Aufruf:  python3 tools/dachdinge_bauen.py [Weltordner]      (Quelldaten wie tools/solar_bauen.py: ZOMBI3D_QUELLDATEN)
Wie solar_bauen.py: LoD2-Dachflächen je Wohnhaus, Auswahl fest per Hash der Haus-Id. Wo Solarmodule liegen (gleiche Auswahl wie solar_bauen.py), entstehen in 1 m Umkreis
keine Dachdinge. Ausgabe (gemeinsam/binaer.mjs): m = Float32 je Ding (x, y, z, yaw, neigung, var, typ), t = Uint16 Kachelnummer (i*NK+j).
  typ 0 Dachfenster: yaw/neigung wie bei Solar (Blickrichtung nach oben-außen, Neigung des Dachs), var 0–5 = Zelle im Atlas.
  typ 1 Schornstein: yaw = Drehung, neigung = Höhenfaktor (0,9–1,2), var 0 Ziegel / 1 Putz; y = Firsthöhe.
  typ 2 Satellitenschüssel: yaw nach Süd-Südost (165° Azimut), neigung unbenutzt, var 0 weiß / 1 hellgrau / 2 dunkelgrau; auf der Dachhaut."""
import json, math, os, struct, sys

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import haeuser as H
import solar_bauen as S

WELT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HIER, '..', 'zombi3d', 'client', 'welt')
MIN_FLAECHE = 40.0
FENSTER_B, FENSTER_L = 0.78, 1.18
AUF = 0.02
SCHLOT_ANTEIL = 0.85
SCHUESSEL_ANTEIL = 0.15
AZIMUT = math.radians(165)

def h01(s, a=''): return S.fnv(f'{s}|{a}')

def schraege_flaechen(fl):
    aus = []
    for k, P in enumerate(fl):
        n, hoehe = S.ebene(P)
        fa = math.sqrt(sum(c * c for c in H.newell(P))) / 2
        if 0.45 <= n[1] < 0.96 and fa >= 8: aus.append((k, P, n, fa))
    return aus

def ebenen_koord(P, n):
    hl = math.hypot(n[0], n[2]); phi = math.acos(max(-1, min(1, n[1])))
    fx, fz = n[0] / hl, n[2] / hl
    u = (fz, 0.0, -fx); s = (fx * math.cos(phi), -math.sin(phi), fz * math.cos(phi))
    p0 = P[0]
    poly = [(H.dot(H.sub(p, p0), u), H.dot(H.sub(p, p0), s)) for p in P]
    return u, s, p0, poly, phi, fx, fz

def andere_flaechen(fl, idx):
    aus = []
    for j, Q in enumerate(fl):
        if j == idx: continue
        qn, qh = S.ebene(Q)
        if qn[1] < 0.2: continue
        aus.append(([(q[0], q[2]) for q in Q], qh))
    return aus

def kandidaten(fl, k, P, n, hb, hl, rand, vlo=0.0, vhi=1.0, schritt=0.6):
    """Punkte (x, y, z, cu, cv) auf Fläche k, an denen ein Rechteck hb x hl samt Rand ganz in der Fläche liegt und keine höhere andere Fläche darüber"""
    u, s, p0, poly, phi, fx, fz = ebenen_koord(P, n)
    andere = andere_flaechen(fl, k)
    umin = min(p[0] for p in poly); umax = max(p[0] for p in poly); vmin = min(p[1] for p in poly); vmax = max(p[1] for p in poly)
    erg = []
    cu = umin + hb + rand
    while cu <= umax - hb - rand:
        cv = vmin + (vmax - vmin) * vlo + hl
        while cv <= vmin + (vmax - vmin) * vhi - hl:
            if S.rechteck_drin(poly, cu, cv, hb, hl, rand):
                c3 = H.add(p0, H.add(H.mul(u, cu), H.mul(s, cv)))
                pr = []
                for du in (-hb - 0.2, 0, hb + 0.2):
                    for dv in (-hl - 0.2, 0, hl + 0.2):
                        q = H.add(c3, H.add(H.mul(u, du), H.mul(s, dv))); pr.append((q[0], q[2], q[1]))
                if S.frei_von_anderen(pr, andere, None, 0.05): erg.append((c3[0], c3[1], c3[2], cu, cv))
            cv += schritt
        cu += schritt
    return erg, (u, s, n, phi, fx, fz)

def nahe_solar(x, y, z, module):
    for (mx, my, mz, yaw, ne, nn) in module:
        if math.sqrt((x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2) < nn * 0.55 + 1.0: return True
    return False

VAR_GEW = [0.35, 0.47, 0.62, 0.82, 0.92, 1.0]   # geschlossen, gekippt, Rollladen, Himmelsspiegelung, Rollo halb, dunkel
def fenster_var(u):
    for i, g in enumerate(VAR_GEW):
        if u < g: return i
    return 5

def haus_dinge(hid, fl, module, flaeche_m2, etagen):
    """-> Liste (x, y, z, yaw, neigung, var, typ)"""
    aus = []
    sl = schraege_flaechen(fl)
    if not sl: return aus
    # Dachfenster
    for (k, P, n, fa) in sl:
        if h01(hid, f'f{k}') > 0.55 or fa < 10: continue
        anz = 1 if fa < 18 else (2 if fa < 32 else 3)
        kand, (u, s, nn, phi, fx, fz) = kandidaten(fl, k, P, n, FENSTER_B / 2, FENSTER_L / 2, 0.55, 0.25, 0.75)
        kand = [c for c in kand if not nahe_solar(c[0], c[1], c[2], module)]
        kand.sort(key=lambda c: h01(hid, f'p{k}{c[3]:.1f}{c[4]:.1f}'))
        gew = []
        for c in kand:
            if len(gew) >= anz: break
            if all(math.hypot(c[3] - g[3], c[4] - g[4]) >= 2.2 for g in gew): gew.append(c)
        for j, c in enumerate(gew):
            m = H.add((c[0], c[1], c[2]), H.mul(n, AUF))
            aus.append((m[0], m[1], m[2], math.atan2(fx, fz), phi, fenster_var(h01(hid, f'v{k}{j}')), 0))
    # Schornstein am First
    if h01(hid, 'sc') < SCHLOT_ANTEIL * (1.0 if etagen <= 3 else 0.5):
        k, P, n, fa = max(sl, key=lambda a: max(p[1] for p in a[1]))
        ymax = max(p[1] for p in P); oben = [p for p in P if p[1] > ymax - 0.2]
        if len(oben) >= 2:
            best = max(((a, b) for a in oben for b in oben), key=lambda ab: (ab[0][0] - ab[1][0]) ** 2 + (ab[0][2] - ab[1][2]) ** 2)
            t = 0.25 + 0.5 * h01(hid, 'st'); a, b = best
            x, z = a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t
            yaw = math.atan2(b[0] - a[0], b[2] - a[2])
        else:
            x, z, yaw = oben[0][0], oben[0][2], 0.0
        if not nahe_solar(x, ymax, z, module):
            aus.append((x, ymax, z, yaw, 0.9 + 0.3 * h01(hid, 'sh'), 0 if h01(hid, 'sm') < 0.6 else 1, 1))
    # Satellitenschüssel auf der am meisten nach Süden zeigenden Fläche
    if h01(hid, 'sa') < SCHUESSEL_ANTEIL:
        def sued(a): hl = math.hypot(a[2][0], a[2][2]); return a[2][2] / hl * a[3] if hl > 1e-6 else -1
        k, P, n, fa = max(sl, key=sued)
        kand, (u, s, nn, phi, fx, fz) = kandidaten(fl, k, P, n, 0.4, 0.4, 0.5, 0.3, 0.7)
        kand = [c for c in kand if not nahe_solar(c[0], c[1], c[2], module)]
        if kand:
            c = min(kand, key=lambda c: h01(hid, f'sp{c[3]:.1f}{c[4]:.1f}'))
            aus.append((c[0], c[1] + 0.03, c[2], AZIMUT_YAW + (h01(hid, 'sj') - 0.5) * 0.2, 0.0, int(h01(hid, 'sf') * 3), 2))
    return aus

AZIMUT_YAW = math.atan2(math.sin(AZIMUT), -math.cos(AZIMUT))   # Süden = 0

def main():
    meta = json.load(open(f'{WELT}/meta.json'))
    info = json.load(open(f'{WELT}/haeuser_info.json'))['haeuser']
    NK = int(round(meta['groesse'] / meta['kachel'])); XW, ZN = meta['xw'], meta['zn']
    wohn = {h['id']: h for h in info if h['kl'] == 'wohn' and h['area'] >= MIN_FLAECHE and h['id'] != H.SAFEHOUSE_ID}
    fl = S.dachflaechen(set(wohn), meta)
    out = []; haeuser_n = [0, 0, 0]
    for i, h in wohn.items():
        if i not in fl: continue
        module = []
        if h['area'] >= S.MIN_FLAECHE and S.fnv(i) < S.ANTEIL:
            art, module = S.haus_module(fl[i])
            module = module or []
        dinge = haus_dinge(i, fl[i], module, h['area'], h.get('etagen', 2))
        for d in dinge:
            kn = min(NK - 1, max(0, int((d[0] - XW) // meta['kachel']))) * NK + min(NK - 1, max(0, int((d[2] - ZN) // meta['kachel'])))
            out.append((*d, kn))
        for t in set(d[6] for d in dinge): haeuser_n[t] += 1
    n = len(out)
    arr = {'m': ('f4', struct.pack(f'<{n * 7}f', *[v for o in out for v in o[:7]])), 't': ('u2', struct.pack(f'<{n}H', *[o[7] for o in out]))}
    H.binaer(f'{WELT}/dachdinge.bin', arr, {'m': 7})
    z = [sum(1 for o in out if o[6] == t) for t in range(3)]
    print(f'{len(wohn)} Wohnhäuser: Dachfenster {z[0]} (an {haeuser_n[0]} Häusern), Schornsteine {z[1]}, Schüsseln {z[2]}; dachdinge.bin {os.path.getsize(f"{WELT}/dachdinge.bin")} Byte')

if __name__ == '__main__': main()
