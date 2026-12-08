"""ALKIS Tatsächliche Nutzung (TN, Shapefile) und Basis-DLM (GML) im Ausschnitt lesen – nur Standardbibliothek (0.37.0).
Quellen: © Bayerische Vermessungsverwaltung, geodaten.bayern.de/opengeodata, CC BY 4.0 (lokaler Cache, siehe CREDITS.md).
tn_flaechen(cache, e0, n0, e1, n1) → [{nutzart, bez, name, ringe: [[(E, N), …]]}]; dlm_linien(cache, name) → [{p: [(E, N), …], attr…}]"""
import os, re, struct

def tn_flaechen(cache, e0, n0, e1, n1):
    pfad = f'{cache}/bayern/tn/shp/Nutzung'
    if not os.path.exists(pfad + '.shp'): return []
    shp = open(pfad + '.shp', 'rb'); dbf = open(pfad + '.dbf', 'rb')
    kopf = dbf.read(32); n, hl, rl = struct.unpack('<xxxxIHH', kopf[:8])[0:3] if False else (struct.unpack('<I', kopf[4:8])[0], struct.unpack('<H', kopf[8:10])[0], struct.unpack('<H', kopf[10:12])[0])
    felder = []; dbf.seek(32)
    while True:
        f = dbf.read(32)
        if f[0:1] == b'\r' or len(f) < 32: break
        felder.append((f[:11].split(b'\0')[0].decode('latin1'), f[16]))
    shp.seek(100); aus = []; nr = 0
    while True:
        h = shp.read(8)
        if len(h) < 8: break
        laenge = struct.unpack('>i', h[4:8])[0] * 2; inhalt = shp.read(laenge)
        typ = struct.unpack('<i', inhalt[:4])[0]
        if typ == 5:
            bx0, by0, bx1, by1 = struct.unpack('<4d', inhalt[4:36])
            if bx1 >= e0 and bx0 <= e1 and by1 >= n0 and by0 <= n1:
                np_, npt = struct.unpack('<2i', inhalt[36:44]); teile = struct.unpack(f'<{np_}i', inhalt[44:44 + 4 * np_]); off = 44 + 4 * np_
                pts = struct.unpack(f'<{2 * npt}d', inhalt[off:off + 16 * npt]); ringe = []
                for a, b in zip(teile, list(teile[1:]) + [npt]): ringe.append([(pts[2 * i], pts[2 * i + 1]) for i in range(a, b)])
                dbf.seek(hl + nr * rl); rec = dbf.read(rl); wert = {}; p = 1
                for name, l in felder: wert[name] = rec[p:p + l].decode('utf-8', 'replace').strip(); p += l
                aus.append(dict(nutzart=wert.get('nutzart', ''), bez=wert.get('bez', ''), name=wert.get('name', ''), ringe=ringe))
        nr += 1
    return aus

def dlm_linien(cache, name):
    pfad = f'{cache}/bayern/basisdlm/{name}.gml'
    if not os.path.exists(pfad): return []
    t = open(pfad, encoding='utf-8').read(); aus = []
    for m in re.finditer(r'<%s [^>]*>(.*?)</%s>' % (name, name), t, re.S):
        s = m.group(1); pl = re.search(r'<gml:posList[^>]*>([^<]*)</gml:posList>', s)
        if not pl: continue
        v = [float(c) for c in pl.group(1).split()]; attr = {k: x for k, x in re.findall(r'<(\w+)(?: [^>]*)?>([^<]*)</\1>', s) if k not in ('beginnt', 'advStandardModell', 'identifier', 'posList')}
        aus.append(dict(p=[(v[i], v[i + 1]) for i in range(0, len(v) - 1, 2)], **attr))
    return aus
