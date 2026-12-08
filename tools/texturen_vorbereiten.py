"""Wandelt die heruntergeladenen ambientCG-Texturen (1K-JPG, CC0) für das Spiel um.
Aufruf: PYTHONPATH=~/code/ahnen-werkzeuge/pil python3 tools/texturen_vorbereiten.py <Ordner mit Unterordnern je Asset>
- Häuser (Ordner mit Plaster003 …): neutrale Graustufen (Mittel 0,5), damit sie per Vertexfarbe getönt werden.
- Gezeichneter Boden (Ordner mit Grass004 …): alle Schichten verkleinert untereinander in EINEM Bild (boden_c.jpg, 512 × 6·512), auf feste
  Mittelfarben abgeglichen. Reihenfolge der Schichten wie SCHICHTEN in client/gezeichnetboden.mjs. Schotter = vorhandenes kies_c.jpg, getönt."""
import sys, os, shutil
from PIL import Image, ImageOps, ImageStat
D = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'zombi3d', 'client', 'welt', 'texturen')

def grau(asset, ziel, gr=1024, q=84):
    im = Image.open(f'{D}/{asset}/{asset}_1K-JPG_Color.jpg').convert('L')
    m = ImageStat.Stat(im).mean[0]
    im = im.point(lambda v: min(255, int(v / m * 128))).resize((gr, gr), Image.LANCZOS)
    im.save(f'{OUT}/{ziel}', quality=q, optimize=True)

def haeuser():
    grau('Plaster003', 'putz_c.jpg')
    for a, z in (('RoofingTiles014A', 'dach_c.jpg'),):
        p = f'{D}/RT14/{a}_1K-JPG_Color.jpg'
        im = Image.open(p).convert('L'); m = ImageStat.Stat(im).mean[0]
        im.point(lambda v: min(255, int(v / m * 128))).save(f'{OUT}/{z}', quality=84, optimize=True)
    shutil.copy(f'{D}/RT14/RoofingTiles014A_1K-JPG_NormalGL.jpg', f'{OUT}/dach_n.jpg')
    grau('WoodSiding009', 'holz_c.jpg'); grau('CorrugatedSteel009', 'blech_c.jpg')
    shutil.copy(f'{D}/CorrugatedSteel009/CorrugatedSteel009_1K-JPG_NormalGL.jpg', f'{OUT}/blech_n.jpg')
    grau('Gravel023', 'kies_c.jpg')

# (Quelle, Mittelfarbe sRGB, Kontrast)
BODEN = [('Grass004', (98, 112, 62), 1.0), ('Ground037', (92, 82, 56), 0.9), ('PavingStones070', (154, 149, 141), 0.8),
         ('Asphalt031', (116, 115, 117), 0.8), ('Concrete034', (150, 149, 145), 1.5), ('kies', (143, 134, 117), 0.8)]
KANTE = 512

def schicht(name, farbe, kontrast):
    if name == 'kies': im = Image.open(f'{OUT}/kies_c.jpg').convert('RGB')
    else: im = Image.open(f'{D}/{name}/{name}_1K-JPG_Color.jpg').convert('RGB')
    if im.width == 2 * im.height:      # Querformat (Beton): halbiert zweimal übereinander – bleibt kachelbar und unverzerrt
        h = im.resize((KANTE, KANTE // 2), Image.LANCZOS); im = Image.new('RGB', (KANTE, KANTE)); im.paste(h, (0, 0)); im.paste(h, (0, KANTE // 2))
    else: im = im.resize((KANTE, KANTE), Image.LANCZOS)
    mittel = ImageStat.Stat(im).mean
    return Image.merge('RGB', [k.point([max(0, min(255, round(z + (v - m) * kontrast * z / m))) for v in range(256)]) for k, m, z in zip(im.split(), mittel, farbe)])

def boden():
    streifen = Image.new('RGB', (KANTE, KANTE * len(BODEN)))
    for i, (name, farbe, kontrast) in enumerate(BODEN): streifen.paste(schicht(name, farbe, kontrast), (0, i * KANTE))
    # subsampling=0: an den Schichtgrenzen laufen keine Farben ineinander
    streifen.save(f'{OUT}/boden_c.jpg', quality=80, optimize=True, subsampling=0)
    print('boden_c.jpg', os.path.getsize(f'{OUT}/boden_c.jpg') // 1024, 'KB')

if os.path.isdir(f'{D}/Grass004'): boden()
if os.path.isdir(f'{D}/Plaster003'): haeuser()
