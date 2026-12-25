#!/usr/bin/env python3
# Felder (zombi3d/gemeinsam/felder.mjs) in die Luftbilder einer Welt malen: Eckkarte, große Karte und Ferne zeigen sonst Wiese, wo Weizen, Raps, Acker und Schlammvulkane sind.
# Aufruf: felder_luftbild.py <ortsschlüssel> <Quellordner (unbemalte Bilder)> <Zielordner>. Läuft nach dem Weltbau (zombi3d-quellen/lvl3-kertsch/werkzeug/neu_bauen.sh); Quelle und Ziel getrennt, damit nichts doppelt gemalt wird.
import json, math, os, re, sys
import numpy as np
from PIL import Image
ort, quelle, ziel = sys.argv[1:4]; hier = os.path.dirname(os.path.abspath(__file__))
L = json.loads(re.search(r'/\*DATEN\*/(.*?)/\*ENDE\*/', open(os.path.join(hier, '../zombi3d/gemeinsam/felder.mjs'), encoding='utf-8').read(), re.S).group(1))[ort]
meta = json.load(open(os.path.join(quelle, 'meta.json'))); KA = meta['kachel']; X0, Z0 = meta['xw'], meta['zn']; NK = round(meta['groesse'] / KA)
wege = json.load(open(os.path.join(quelle, 'strassen.json')))['strassen']
rng = np.random.default_rng(4); R1 = rng.random((257, 257)).astype('float32')
def rausch(x, z, g):   # weiches Rauschen 0…1
    x, z = x / g + 60, z / g + 60; i, j = np.floor(x).astype(int), np.floor(z).astype(int); u, v = x - i, z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); t = lambda a, b: R1[a % 257, b % 257]
    return (t(i, j) * (1 - u) + t(i + 1, j) * u) * (1 - v) + (t(i, j + 1) * (1 - u) + t(i + 1, j + 1) * u) * v
FARBE = {'weizen': (104, 122, 58), 'raps': (186, 166, 44), 'acker': (92, 74, 56), 'vulkan': (150, 145, 134)}
def malen(bild, x0, z0):
    b, h = bild.size; px = KA / b; neu = False
    mitte = (x0 + KA / 2, z0 + KA / 2); nah = lambda q, r: abs(q['x'] - mitte[0]) < KA / 2 + r and abs(q['z'] - mitte[1]) < KA / 2 + r
    if not any(nah(f, math.hypot(f['a'], f['b']) + 3) for f in L['felder']) and not any(nah(k, k['r'] + 3) for g in ('kegel', 'seen', 'loecher') for k in L[g]): return None   # hier liegt nichts: Straßen gar nicht erst rechnen
    a = np.asarray(bild.convert('RGB')).astype('float32'); X, Z = np.meshgrid((x0 + (np.arange(b) + 0.5) * px).astype('float32'), (z0 + (np.arange(h) + 0.5) * px).astype('float32'))
    d = np.full(X.shape, 99, 'float32'); r = 6
    for s in wege:
        p = s['p']
        for i in range(0, len(p) - 3, 2):
            ax, az, bx, bz = p[i:i + 4]; i0, i1 = (max(0, int((v - x0) / px)) for v in (min(ax, bx) - r, max(ax, bx) + r)); j0, j1 = (max(0, int((v - z0) / px)) for v in (min(az, bz) - r, max(az, bz) + r))
            if i1 <= i0 or j1 <= j0 or i0 >= b or j0 >= h: continue
            t = (slice(j0, j1 + 1), slice(i0, i1 + 1)); x, z = X[t], Z[t]; l2 = (bx - ax) ** 2 + (bz - az) ** 2 or 1; q = np.clip(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2, 0, 1)
            d[t] = np.minimum(d[t], np.hypot(x - ax - (bx - ax) * q, z - az - (bz - az) * q) - max(1.2, s.get('b', 2)) / 2)
    frei = np.clip(d / 0.8, 0, 1)
    def fenster(x, z, r):   # nur dieser Ausschnitt wird gerechnet
        i0, i1, j0, j1 = (int(min(max(v, 0), n)) for v, n in (((x - r - x0) / px, b), ((x + r - x0) / px + 1, b), ((z - r - z0) / px, h), ((z + r - z0) / px + 1, h)))
        return (slice(j0, j1), slice(i0, i1)) if i1 > i0 and j1 > j0 else None
    def decken(t, k, farbe):
        nonlocal neu
        if k.size and k.max() > 0.01: neu = True; a[t] = a[t] * (1 - k[..., None]) + farbe * k[..., None]
    for f in L['felder']:
        c, s = math.cos(f['w']), math.sin(f['w']); t = fenster(f['x'], f['z'], math.hypot(f['a'], f['b']) + 3)
        if not t: continue
        x, z = X[t], Z[t]; u, v = (x - f['x']) * c + (z - f['z']) * s, (z - f['z']) * c - (x - f['x']) * s
        k = np.clip((0.3 - np.maximum(abs(u) - f['a'], abs(v) - f['b']) - (rausch(u, v, 9) - 0.5) * 2.2) / max(0.6, px), 0, 1) * frei[t]
        ton = 0.86 + 0.28 * rausch(x * 0.8 + z * 0.6, z * 0.8 - x * 0.6, 14) + 0.1 * (rausch(x, z, 2) - 0.5)
        if f['art'] == 'acker': ton = ton * (0.94 + 0.12 * (np.sin(6.2832 * v / 7.2) > 0))
        if f['art'] in ('weizen', 'raps'): ton = ton * (1 - 0.14 * (np.abs((v + 100) % 24 - 12) < 0.7))   # Fahrgassen
        decken(t, k, np.array(FARBE[f['art']], 'float32') * ton[..., None])
    for l, farbe in [(k, (118, 114, 104)) for k in L['kegel']] + [(k, (92, 89, 79)) for k in L['seen']] + [(k, (74, 58, 42)) for k in L['loecher']]:
        t = fenster(l['x'], l['z'], l['r'] + 4)
        if not t: continue
        x, z = X[t], Z[t]; r = l['r'] * (0.6 if 'h' in l else 0.9); decken(t, np.clip((r - np.hypot(x - l['x'], z - l['z']) - (rausch(x, z, 3) - 0.5) * 2) / max(0.8, px), 0, 1), np.array(farbe, 'float32') * (0.9 + 0.2 * rausch(x, z, 2))[..., None])
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8')) if neu else None
def kachel(a):
    kx, kz, endung = a; name = f'luftbild_{kx}_{NK - 1 - kz}{endung}.jpg'; q = os.path.join(quelle, name)   # zweite Zahl zählt von Süden
    if not os.path.exists(q): return 0
    im = Image.open(q); im.load(); aus = malen(im, X0 + kx * KA, Z0 + kz * KA)
    if aus: aus.save(os.path.join(ziel, name), quality=86 if not endung else 84, optimize=True, progressive=True)
    return int(aus is not None)
if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(4) as p: print('Luftbilder mit Feldern:', sum(p.imap_unordered(kachel, [(x, z, e) for x in range(NK) for z in range(NK) for e in ('', '_klein')])))
