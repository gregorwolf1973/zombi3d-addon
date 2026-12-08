#!/usr/bin/env python3
"""0.84.1 Firsthöhe je Haus (hf, m über zg) aus den LoD2-Daten in welt/haeuser_info.json nachtragen: Schüsse prallen nur an Wänden ab,
die bis auf ihre Höhe reichen (gemeinsam/kollision.mjs setzeHoehen). Aufruf: python3 tools/haushoehen.py [welt-ordner] [lod2-ordner]"""
import json, os, re, sys
WELT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'zombi3d', 'client', 'welt')
LOD2 = sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser('~/code/zombies-addon/tools/luftbild/cache/lod2')
info_p = os.path.join(WELT, 'haeuser_info.json'); info = json.load(open(info_p, encoding='utf-8'))
gesucht = {h['id'] for h in info['haeuser']}
re_geb = re.compile(r'<bldg:Building .*?</bldg:Building>', re.S); re_id = re.compile(r'gml:id="([^"]+)"')
re_bs = re.compile(r'<bldg:(Ground|Wall|Roof|OuterCeiling|OuterFloor|Closure)Surface .*?</bldg:\1Surface>', re.S)
re_pl = re.compile(r'<gml:posList[^>]*>([^<]*)</gml:posList>')
hoch = {}
for f in sorted(os.listdir(LOD2)):
    if not f.endswith('.gml'): continue
    for m in re_geb.finditer(open(os.path.join(LOD2, f), encoding='utf-8').read()):
        b = m.group(0); i = re_id.search(b)
        if not i or i.group(1) not in gesucht: continue
        boden, oben = 1e9, -1e9
        for s in re_bs.finditer(b):
            for pl in re_pl.finditer(s.group(0)):
                v = [float(x) for x in pl.group(1).split()]; zs = v[2::3]
                if s.group(1) == 'Ground': boden = min(boden, min(zs))
                oben = max(oben, max(zs))
        if boden < 1e8: hoch[i.group(1)] = round(oben - boden, 1)
n = 0
for h in info['haeuser']:
    if h['id'] in hoch: h['hf'] = hoch[h['id']]; n += 1
json.dump(info, open(info_p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(f'{n} von {len(info["haeuser"])} Häusern mit Firsthöhe')
