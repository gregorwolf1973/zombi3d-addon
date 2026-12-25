#!/usr/bin/env python3
# Rissiger alter Asphalt (Kertsch) als zusätzliche Schicht des gezeichneten Bodens (client/altstrasse.mjs): asphalt_02, Poly Haven, CC0 (https://polyhaven.com/a/asphalt_02).
# strasse_alt_c.webp Farbe (Mittel wie die Asphaltschicht in boden_c.jpg, Umgebungsverdeckung eingerechnet), strasse_alt_n.jpg R, G = Normale, B = Rauheit; je 1024 px.
# Aufruf: strasse_alt_bauen.py [Ordner mit farbe/normal/rauh/ao.jpg]
import os, sys
import numpy as np
from PIL import Image
q = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/code/zombi3d-quellen/texturen-kandidaten/1k/G23'); ziel = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../zombi3d/client/welt/texturen')
l = lambda n, m='RGB': np.asarray(Image.open(os.path.join(q, n + '.jpg')).convert(m)).astype('float32')
c = l('farbe') * (1 - 0.6 * (1 - l('ao', 'L')[..., None] / 255)); m = c.reshape(-1, 3).mean(0); c = np.array([112, 111, 107], 'float32') * (1 + (c / m - 1) * 1.15)
n = l('normal'); n[..., 2] = l('rauh', 'L')
Image.fromarray(np.clip(c, 0, 255).astype('uint8')).save(os.path.join(ziel, 'strasse_alt_c.webp'), quality=84, method=6)
Image.fromarray(np.clip(n, 0, 255).astype('uint8')).save(os.path.join(ziel, 'strasse_alt_n.jpg'), quality=86, subsampling=0, optimize=True)
for f in ('strasse_alt_c.webp', 'strasse_alt_n.jpg'): print(f, os.path.getsize(os.path.join(ziel, f)) // 1024, 'KB')
