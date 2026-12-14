#!/usr/bin/env python3
# 0.99.43 Straßenausstattung (Gregor 8.12., Punkte 1–18): aus den OSM-Daten (© OpenStreetMap-Mitwirkende, ODbL; geladen per Overpass nach
# ~/code/zombi3d-quellen/osm-strasse/strasse.json, Koordinaten schon in Weltmetern) und zombi3d/client/welt/strassen.json entsteht
# zombi3d/client/welt/ausstattung.json. Was OSM nicht kennt (Verkehrszeichen fehlen dort fast ganz), ergänzt gemeinsam/strassenausstattung.mjs
# zur Laufzeit aus Regeln (Straßenklasse, Einmündungen). Hier nur: Zebrastreifen, Tempo- und Einbahnabschnitte, Ampeln, Stop, Möbel als Punkte.
#   python3 -I tools/ausstattung_bauen.py [osm/strasse.json]
import json, math, os, sys

WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OSM = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/code/zombi3d-quellen/osm-strasse/strasse.json')
STR = os.path.join(WURZEL, 'zombi3d/client/welt/strassen.json')
AUS = os.path.join(WURZEL, 'zombi3d/client/welt/ausstattung.json')
FAHR = {'primary', 'primary_link', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service'}

osm = json.load(open(OSM)); sj = json.load(open(STR))
fahr = [s for s in sj['strassen'] if s['t'] in FAHR and len(s['p']) >= 4]
r1 = lambda v: round(v, 1)
r3 = lambda v: round(v, 3)

def naechste(x, z, max_d=6.0, arten=None):
    """nächste Fahrbahn: (Abstand, Straße, Fußpunkt x, z, Richtung ux, uz)"""
    best = None
    for s in fahr:
        if arten and s['t'] not in arten: continue
        p = s['p']
        for i in range(0, len(p) - 3, 2):
            ax, az, bx, bz = p[i], p[i + 1], p[i + 2], p[i + 3]; dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
            if l2 < 1e-6: continue
            u = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2)); fx, fz = ax + dx * u, az + dz * u; d = math.hypot(x - fx, z - fz)
            if d <= max_d and (best is None or d < best[0]): l = math.sqrt(l2); best = (d, s, fx, fz, dx / l, dz / l)
    return best

aus = {'quelle': 'OpenStreetMap-Mitwirkende (ODbL), Stand ' + osm.get('stand', '?') + '; Regeln: gemeinsam/strassenausstattung.mjs',
       'zebra': [], 'absenkung': [], 'ampeln': [], 'stop': [], 'vorfahrt': [], 'tempo': [], 'einbahn': [], 'punkte': {}}

# Zebrastreifen: alle markierten Übergänge, die strassen.json noch nicht hat (Format wie dort: x, z, Fahrtrichtung, Länge quer)
alt = [(q[0], q[1]) for q in sj.get('zebra', [])]
for p in osm['punkte']:
    t = p['tags']
    if t.get('highway') != 'crossing' and p['art'] != 'zebra': continue
    if t.get('kerb') in ('lowered', 'flush', 'no') or p['art'] in ('zebra', 'uebergang', 'ampel_uebergang'):
        aus['absenkung'].append([r1(p['x']), r1(p['z'])])   # Bordstein abgesenkt (beide Seiten des Übergangs)
    markiert = t.get('crossing') == 'zebra' or t.get('crossing:markings') == 'zebra'   # 13.12.: nur eindeutige Zebras (vorher auch marked/uncontrolled/yes: ergab Zebras auf Wegen ohne Streifen)
    if not markiert or any(math.hypot(a - p['x'], b - p['z']) < 8 for a, b in alt): continue
    n = naechste(p['x'], p['z'], 5)
    if not n or n[1]['t'] == 'service': continue
    d, s, fx, fz, ux, uz = n
    aus['zebra'].append([r1(fx), r1(fz), r3(ux), r3(uz), r1(s['b'])]); alt.append((fx, fz))

# Ampeln (Knoten mit Lichtsignal), Stop- und Vorfahrt-achten-Punkte
for p in osm['punkte']:
    t = p['tags']
    if t.get('highway') == 'traffic_signals' or t.get('crossing') == 'traffic_signals': aus['ampeln'].append([r1(p['x']), r1(p['z']), 1 if t.get('crossing') == 'traffic_signals' else 0])
    elif t.get('highway') == 'stop': aus['stop'].append([r1(p['x']), r1(p['z'])])
    elif t.get('highway') == 'give_way': aus['vorfahrt'].append([r1(p['x']), r1(p['z'])])

# Tempo und Einbahn aus den OSM-Wegen (nur Fahrbahnen); Punkte flach [x, z, …] in Linienrichtung
for w in osm['wege']:
    t = w['tags']
    if w['highway'] not in FAHR or len(w['punkte']) < 2: continue
    flach = [r1(v) for q in w['punkte'] for v in q]
    ms = t.get('maxspeed', '')
    zone = t.get('zone:maxspeed') == 'DE:30' or t.get('maxspeed:type') == 'DE:zone30' or t.get('source:maxspeed') == 'DE:zone30'
    if ms.isdigit(): aus['tempo'].append([int(ms), 1 if zone else 0, flach])
    elif zone: aus['tempo'].append([30, 1, flach])
    if t.get('oneway') in ('yes', '1', '-1') and w['highway'] not in ('primary_link',):
        aus['einbahn'].append(flach if t.get('oneway') != '-1' else [v for i in range(len(flach) - 2, -1, -2) for v in flach[i:i + 2]])

# Möbel und Ausstattung als Punkte [x, z, (Zusatz)]
P = aus['punkte']
def dazu(art, *w): P.setdefault(art, []).append(list(w))
for p in osm['punkte']:
    t, x, z, a = p['tags'], r1(p['x']), r1(p['z']), p['art']
    if a == 'hydrant': dazu('hydrant', x, z, 0 if t.get('fire_hydrant:type') == 'pillar' else 1)   # 0 Überflur, 1 Unterflur (Schild + Deckel)
    elif a == 'haltestelle' and t.get('highway') == 'bus_stop': dazu('haltestelle', x, z)
    elif a in ('bank', 'muelleimer', 'fahrradstaender', 'poller', 'briefkasten', 'wertstoff', 'laterne'): dazu(a, x, z)
    elif a == 'automat' and t.get('vending') == 'excrement_bags': dazu('kotbeutel', x, z)
    elif a == 'automat' and t.get('vending') == 'parking_tickets': dazu('parkautomat', x, z)
    elif a == 'spielplatz':
        u = p.get('umriss')
        dazu('spielplatz', x, z, [r1(v) for q in u for v in q] if u else [])

# Bushaltestellen: nahe beieinanderliegende Masten derselben Seite zusammenfassen
h, aus_h = P.get('haltestelle', []), []
for q in h:
    if all(math.hypot(q[0] - o[0], q[1] - o[1]) > 6 for o in aus_h): aus_h.append(q)
P['haltestelle'] = aus_h

try: aus['gleise'] = json.load(open(AUS)).get('gleise') or []   # 13.12. Industriegleis kommt aus tools/gleise_bauen.py: beim Neubau behalten
except (OSError, ValueError): pass
json.dump(aus, open(AUS, 'w'), ensure_ascii=False, separators=(',', ':'))
print('ausstattung.json', os.path.getsize(AUS) // 1024, 'KB', {k: len(v) for k, v in aus.items() if isinstance(v, list)}, {k: len(v) for k, v in P.items()})
