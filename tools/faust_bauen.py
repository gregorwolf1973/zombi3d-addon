#!/usr/bin/env python3
# Ego-Fäuste (0.52.0): „Fists (2025) | First Person Animations“ von 1Matzh (Sketchfab, CC BY 4.0) verschlanken, ohne die Animationen umzurechnen
# (Blender liest das Gerüst verzerrt ein). Nur die gewichteten Knochen bleiben in der Haut, unbenutzte Knoten, Kanäle, Clips und der Hintergrund fallen weg,
# Knoten „EgoKopf“ = Kameralage. Aufruf: faust_bauen.py <entpackter Ordner mit scene.gltf> <Ordner mit arme_farbe.jpg, arme_normal.jpg> <Ziel.glb>
import json, struct, sys, os, math
src, bilder, ziel = sys.argv[1:4]
g = json.load(open(os.path.join(src, 'scene.gltf'))); roh = open(os.path.join(src, 'scene.bin'), 'rb').read()
CLIPS = ['rig|Equip', 'rig|Idle', 'rig|Walk', 'rig|Sprint_Type_1', 'rig|Punch_R', 'rig|Punch_L', 'rig|Block_Loop']
GROESSE = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}; ANZ = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def lesen(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = ANZ[a['type']]; f = GROESSE[a['componentType']]; b = struct.calcsize(f)
    schritt = v.get('byteStride', n * b); ab = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return [list(struct.unpack_from('<' + f * n, roh, ab + k * schritt)) for k in range(a['count'])]
neu = bytearray(); views = []; accs = []
def view(daten):
    while len(neu) % 4: neu.append(0)
    views.append({'buffer': 0, 'byteOffset': len(neu), 'byteLength': len(daten)}); neu.extend(daten); return len(views) - 1
def acc(werte, ctyp, typ, grenzen=False, norm=False):
    f = GROESSE[ctyp]; flach = [x for w in werte for x in w]
    a = {'bufferView': view(struct.pack('<%d%s' % (len(flach), f), *flach)), 'componentType': ctyp, 'count': len(werte), 'type': typ}
    if norm: a['normalized'] = True
    if grenzen: a['min'] = [min(w[k] for w in werte) for k in range(ANZ[typ])]; a['max'] = [max(w[k] for w in werte) for k in range(ANZ[typ])]
    accs.append(a); return len(accs) - 1
nodes = g['nodes']; eltern = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}
mk = next(i for i, x in enumerate(nodes) if 'mesh' in x and 'skin' in x)
netz = g['meshes'][nodes[mk]['mesh']]; haut = g['skins'][nodes[mk]['skin']]; gelenke = haut['joints']
teile = netz['primitives']; benutzt = set()
for p in teile:
    for j, w in zip(lesen(p['attributes']['JOINTS_0']), lesen(p['attributes']['WEIGHTS_0'])): benutzt.update(a for a, b in zip(j, w) if b > 0)
benutzt = sorted(benutzt); neuj = {a: k for k, a in enumerate(benutzt)}
braucht = set()
def hoch(i):
    while i is not None and i not in braucht: braucht.add(i); i = eltern.get(i)
for a in benutzt: hoch(gelenke[a])
hoch(mk)
kam = next(i for i, x in enumerate(nodes) if x.get('name') == 'Camera')
def mat(x):
    if 'matrix' in x: m = x['matrix']; return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    t = x.get('translation', [0, 0, 0]); qx, qy, qz, qw = x.get('rotation', [0, 0, 0, 1]); s = x.get('scale', [1, 1, 1])
    R = [[1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)], [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)], [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)]]
    return [[R[r][c] * s[c] for c in range(3)] + [t[r]] for r in range(3)] + [[0, 0, 0, 1]]
def welt(i):
    m = mat(nodes[i]); i = eltern.get(i)
    while i is not None:
        a = mat(nodes[i]); m = [[sum(a[r][k] * m[k][c] for k in range(4)) for c in range(4)] for r in range(4)]; i = eltern.get(i)
    return m
kp = [welt(kam)[r][3] for r in range(3)]
# Animationen: nur gebrauchte Knoten; Kanäle, die in allen Clips denselben festen Wert haben, werden zur Grundlage des Knotens
anims = [a for a in g['animations'] if a['name'] in CLIPS]
kanaele = {}
for a in anims:
    for c in a['channels']:
        n, pfad = c['target']['node'], c['target']['path']
        if n not in braucht: continue
        s = a['samplers'][c['sampler']]; t = lesen(s['input']); w = lesen(s['output'])
        fest = all(abs(x - y) < 1e-5 for v in w for x, y in zip(v, w[0]))
        kanaele.setdefault((n, pfad), {})[a['name']] = (t, w[:1] if fest else w, fest, s.get('interpolation', 'LINEAR'))
immer = {}
for (n, pfad), je in kanaele.items():
    erste = next(iter(je.values()))[1][0]
    if len(je) == len(anims) and all(v[2] and all(abs(x - y) < 1e-4 for x, y in zip(v[1][0], erste)) for v in je.values()):
        nodes[n].pop('matrix', None); nodes[n][pfad] = erste; immer[(n, pfad)] = True
alt = sorted(braucht); ni = {a: k for k, a in enumerate(alt)}
knoten = []
for a in alt:
    x = {k: v for k, v in nodes[a].items() if k in ('name', 'translation', 'rotation', 'scale', 'matrix')}
    kinder = [ni[c] for c in nodes[a].get('children', []) if c in ni]
    if kinder: x['children'] = kinder
    knoten.append(x)
knoten[ni[mk]].update(mesh=0, skin=0)
knoten.append({'name': 'EgoKopf', 'translation': kp, 'rotation': [0, 1, 0, 0]})   # Blick nach +z der Datei = nach vorn in der Ego-Kamera
wurzeln = [ni[a] for a in alt if eltern.get(a) is None] + [len(knoten) - 1]
prims = []
for p in teile:
    at = {}
    for name, i in p['attributes'].items():
        if name not in ('POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'): continue
        a = g['accessors'][i]; w = lesen(i)
        if name == 'JOINTS_0': w = [[neuj.get(j, 0) for j in v] for v in w]; at[name] = acc(w, 5121, 'VEC4'); continue
        at[name] = acc(w, a['componentType'], a['type'], name == 'POSITION', a.get('normalized', False))
    prims.append({'attributes': at, 'indices': acc(lesen(p['indices']), 5123 if g['accessors'][at and p['indices']]['count'] and max(v[0] for v in lesen(p['indices'])) < 65536 else 5125, 'SCALAR'), 'material': 0})
ibm = lesen(haut['inverseBindMatrices'])
skin = {'joints': [ni[gelenke[a]] for a in benutzt], 'inverseBindMatrices': acc([ibm[a] for a in benutzt], 5126, 'MAT4')}
aus = []; zeiten = {}
for a in anims:
    sam, kan = [], []
    for (n, pfad), je in kanaele.items():
        if (n, pfad) in immer or a['name'] not in je: continue
        t, w, fest, interp = je[a['name']]
        if fest: t = t[:1]
        key = tuple(x[0] for x in t)
        if key not in zeiten: zeiten[key] = acc(t, 5126, 'SCALAR', True)
        sam.append({'input': zeiten[key], 'output': acc(w, 5126, 'VEC4' if pfad == 'rotation' else 'VEC3'), 'interpolation': interp})
        kan.append({'sampler': len(sam) - 1, 'target': {'node': ni[n], 'path': pfad}})
    # Clip-Dauer erhalten, auch wenn der längste Kanal fest war: ein Kanal behält Anfang und Ende
    ende = max(t[-1][0] for je in kanaele.values() for c, (t, *_) in je.items() if c == a['name'])
    sam.append({'input': acc([[0.0], [ende]], 5126, 'SCALAR', True), 'output': acc([kp, kp], 5126, 'VEC3'), 'interpolation': 'LINEAR'})
    kan.append({'sampler': len(sam) - 1, 'target': {'node': len(knoten) - 1, 'path': 'translation'}})
    aus.append({'name': a['name'], 'samplers': sam, 'channels': kan})
bild = [view(open(os.path.join(bilder, n), 'rb').read()) for n in ('arme_farbe.jpg', 'arme_normal.jpg')]
j = {'asset': {'version': '2.0', 'generator': 'zombi3d tools/faust_bauen.py', 'copyright': '„Fists (2025) | First Person Animations“ von 1Matzh, CC BY 4.0'},
     'scene': 0, 'scenes': [{'nodes': wurzeln}], 'nodes': knoten, 'meshes': [{'name': 'Arme', 'primitives': prims}], 'skins': [skin], 'animations': aus,
     'materials': [{'name': 'Arme', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.75}, 'normalTexture': {'index': 1}}],
     'textures': [{'source': 0}, {'source': 1}], 'images': [{'bufferView': b, 'mimeType': 'image/jpeg'} for b in bild],
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(neu)}]}
t = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode()
t += b' ' * (-len(t) % 4); neu += b'\0' * (-len(neu) % 4)
open(ziel, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(neu)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(neu), 0x004E4942) + bytes(neu))
print('Gelenke', len(benutzt), 'Knoten', len(knoten), 'Clips', [a['name'] for a in aus], 'Bytes', os.path.getsize(ziel), 'Kamera', [round(v, 3) for v in kp])
