#!/usr/bin/env python3
"""Läden, Gaststätten und Dienstleister aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL) für die Ladenschilder (client/schilder.mjs, gemeinsam/laeden.mjs).
Eingabe: Overpass-Abruf (zombi3d-quellen/laeden/abruf.py → osm_laeden_roh.json). Ausgabe: client/welt/laeden.json = {"quelle", "laeden": [[art, x, z], …]}.
Es werden nur Art und Lage übernommen, KEINE Namen (die Schilder tragen erfundene Namen, gemeinsam/laeden.mjs). 13.12.2026"""
import json, math, os, sys
HIER = os.path.dirname(os.path.abspath(__file__))
ROH = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/code/zombi3d-quellen/laeden/osm_laeden_roh.json')
WELT = os.environ.get('ZOMBI3D_WELT') or os.path.join(HIER, '..', 'zombi3d', 'client', 'welt')
M = json.load(open(f'{WELT}/meta.json'))

def utm32(lat, lon):             # WGS84 -> UTM32N (EPSG:25832), wie tools/boden_vorbereiten.py
    a = 6378137.0; f = 1 / 298.257222101; k0 = 0.9996; e2 = f * (2 - f); ep2 = e2 / (1 - e2)
    phi = math.radians(lat); lam = math.radians(lon - 9)
    nn = a / math.sqrt(1 - e2 * math.sin(phi) ** 2); T = math.tan(phi) ** 2; C = ep2 * math.cos(phi) ** 2; A = lam * math.cos(phi)
    e4 = e2 * e2; e6 = e4 * e2
    Mm = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * math.sin(2 * phi) + (15 * e4 / 256 + 45 * e6 / 1024) * math.sin(4 * phi) - (35 * e6 / 3072) * math.sin(6 * phi))
    x = k0 * nn * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
    y = k0 * (Mm + nn * math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
    return x, y
def welt(lat, lon):
    e, n = utm32(lat, lon); return round(e - M['mitteE'], 1), round(-(n - M['mitteN']), 1)

KUECHE = {'kebab': 'doener', 'pizza': 'pizza', 'italian': 'pizza', 'asian': 'asia', 'chinese': 'asia', 'vietnamese': 'asia', 'thai': 'asia', 'sushi': 'asia', 'indian': 'inder', 'burger': 'imbiss', 'sandwich': 'imbiss'}
SHOP = {'bakery': 'baecker', 'butcher': 'metzger', 'hairdresser': 'friseur', 'beauty': 'kosmetik', 'clothes': 'mode', 'shoes': 'schuhe', 'sports': 'sport', 'outdoor': 'sport',
        'optician': 'optiker', 'jewelry': 'schmuck', 'books': 'buecher', 'florist': 'blumen', 'electronics': 'elektro', 'bicycle': 'fahrrad', 'car': 'autohaus', 'car_repair': 'werkstatt',
        'kiosk': 'kiosk', 'lottery': 'lotto', 'tobacco': 'lotto', 'chemist': 'drogerie', 'furniture': 'moebel', 'hearing_aids': 'hoeren', 'travel_agency': 'reise', 'locksmith': 'schluessel',
        'funeral_directors': 'bestatter', 'vacant': 'leer', 'supermarket': 'markt', 'convenience': 'laden', 'beverages': 'getraenke', 'tyres': 'reifen', 'doityourself': 'baustoffe', 'trade': 'baustoffe'}
AMENITY = {'restaurant': 'gasthaus', 'pub': 'kneipe', 'bar': 'kneipe', 'biergarten': 'gasthaus', 'cafe': 'cafe', 'ice_cream': 'eis', 'fast_food': 'imbiss', 'bank': 'bank', 'pharmacy': 'apotheke',
           'post_office': 'post', 'doctors': 'arzt', 'dentist': 'zahnarzt'}
def art(t):
    if t.get('amenity') in ('restaurant', 'fast_food'):
        k = (t.get('cuisine') or '').split(';')[0]
        if k in KUECHE: return KUECHE[k]
        n = (t.get('name') or '').lower()   # nur zum Einordnen, der Name wird nicht übernommen
        if 'döner' in n or 'kebab' in n: return 'doener'
        if 'pizz' in n: return 'pizza'
        return AMENITY[t['amenity']]
    if t.get('amenity') in AMENITY: return AMENITY[t['amenity']]
    if t.get('craft') == 'bakery': return 'baecker'
    if t.get('shop') in SHOP: return SHOP[t['shop']]
    if t.get('leisure') == 'fitness_centre': return 'fitness'
    if t.get('shop') and t['shop'] != 'department_store': return 'laden2'   # sonstiger Laden
    return None

# Gregor 13.12.: weglassen (liegen innen im Supermarkt-Vorraum oder sollen nicht ins Spiel) – OSM-Knoten-IDs
WEG = {1244301713, 8367157177, 9653740976, 9653740977, 12507126416, 12642567790,
       5308006421, 11907067939, 11907067940}   # Egerlandstr. 44/76/80: in OSM „leer“, laut Street View 2023 belegt (Bestatter, Eiscafé, Handyladen)

d = json.load(open(ROH)); aus = []; zahl = {}
X0, Z0 = M['xw'], M['zn']; X1, Z1 = X0 + M['groesse'], Z0 + M['groesse']
for e in d['elements']:
    if e['id'] in WEG: continue
    t = e.get('tags', {}); a = art(t)
    if not a: continue
    if e['type'] == 'node': x, z = welt(e['lat'], e['lon'])
    elif 'geometry' in e: ps = [welt(p['lat'], p['lon']) for p in e['geometry']]; x, z = round(sum(p[0] for p in ps) / len(ps), 1), round(sum(p[1] for p in ps) / len(ps), 1)
    elif 'center' in e: x, z = welt(e['center']['lat'], e['center']['lon'])
    else: continue
    if not (X0 + 5 < x < X1 - 5 and Z0 + 5 < z < Z1 - 5): continue
    if any(q[0] == a and math.hypot(q[1] - x, q[2] - z) < 3 for q in aus): continue   # doppelt (Knoten und Umriss)
    aus.append([a, x, z]); zahl[a] = zahl.get(a, 0) + 1
aus.sort(key=lambda q: (q[1], q[2]))
json.dump({'quelle': '© OpenStreetMap-Mitwirkende (ODbL 1.0) – nur Art und Lage, Namen erfunden', 'laeden': aus}, open(f'{WELT}/laeden.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(aus), 'Läden', dict(sorted(zahl.items(), key=lambda q: -q[1])))
