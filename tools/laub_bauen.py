"""Baut die kachelnde Laubtextur client/welt/texturen/laub_c.webp (512², RGBA) für den Boden (client/laubboden.mjs).
Aufruf: PYTHONPATH=~/code/ahnen-werkzeuge/pil python3 tools/laub_bauen.py <Ordner mit ScatteredLeaves005/ und ScatteredLeaves008/> <Ausgabe.webp>
Quellen: ambientCG ScatteredLeaves005 + ScatteredLeaves008 (CC0, 1K-JPG), nur als Farbpalette. Die Blätter selbst sind gezeichnet:
~3500 Blätter, nahtlos kachelnd, je Blatt ein Pegel L (0..1). RGB = Blattfarbe, A = Pegel des obersten Blatts (255 = nur Boden). Der Shader zeigt ein Blatt,
wo L kleiner ist als die Laubmenge – so wächst die Decke blattweise zu, statt zu verwaschen."""
import sys, math, random
from PIL import Image, ImageDraw
src, aus = sys.argv[1], sys.argv[2]
N = 512
random.seed(20261213)
pal = []
for f in ['ScatteredLeaves005/ScatteredLeaves005_1K-JPG_Color.jpg', 'ScatteredLeaves008/ScatteredLeaves008_1K-JPG_Color.jpg']:
    im = Image.open(f'{src}/{f}').convert('RGB'); w, h = im.size
    for _ in range(4000):
        c = im.getpixel((random.randrange(w), random.randrange(h)))
        if sum(c) > 150 and c[2] < c[0] and c[2] < c[1] + 10: pal.append(c)   # schwarzer Grund der Quelle zählt nicht
rgb = Image.new('RGB', (N, N), (58, 44, 30)); lv = Image.new('L', (N, N), 255)
dr, dl = ImageDraw.Draw(rgb), ImageDraw.Draw(lv)
blaetter = []
for _ in range(3600):
    blaetter.append((random.random(), random.uniform(0, N), random.uniform(0, N), random.uniform(0, 2 * math.pi), random.uniform(20, 38), random.uniform(0.42, 0.62), random.choice(pal)))
blaetter.sort(key=lambda b: -b[0])   # hoher Pegel zuerst (unten), niedriger zuletzt (oben)
for L, cx, cy, ang, ln, br, col in blaetter:
    pts = []
    for i in range(0, 13):
        t = i / 12; w = math.sin(math.pi * t) ** 0.75 * (1 - 0.25 * t) * br * ln / 2
        pts.append((t * ln - ln / 2, w))
    pts += [(x, -w) for x, w in reversed(pts[1:-1])]
    ca, sa = math.cos(ang), math.sin(ang)
    schatten = 0.55 + 0.45 * (1 - L)
    farbe = tuple(int(min(255, c * schatten * 0.95)) for c in col)
    rippe = tuple(int(c * 0.72) for c in farbe)
    pegel = int(L * 254)
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            if cx + ox < -ln or cx + ox > N + ln or cy + oy < -ln or cy + oy > N + ln: continue
            P = [(cx + ox + x * ca - y * sa, cy + oy + x * sa + y * ca) for x, y in pts]
            dr.polygon(P, fill=farbe); dl.polygon(P, fill=pegel)
            a, b = (cx + ox - ca * ln * 0.45, cy + oy - sa * ln * 0.45), (cx + ox + ca * ln * 0.45, cy + oy + sa * ln * 0.45)
            dr.line([a, b], fill=rippe, width=1)
# Pegel gleichverteilen: Anteil sichtbarer Blattfläche = Laubmenge (linear)
h = lv.histogram(); ges = sum(h[:255]); acc = 0; lut = [255] * 256
for v in range(255): acc += h[v]; lut[v] = int(acc / ges * 254)
lv = lv.point(lut)
out = rgb.convert('RGBA'); out.putalpha(lv)
out.save(aus, 'WEBP', quality=80, alpha_quality=90, method=6)
print('geschrieben', aus)
