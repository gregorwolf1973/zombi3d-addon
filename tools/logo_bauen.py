#!/usr/bin/env python3
"""Logo "Mondnacht ueber den Alpen" (selbst gezeichnet): erzeugt alle Logo- und Symboldateien.
Aufruf aus dem Repo: python3 tools/logo_bauen.py   (PNG ueber tools/logo_png.mjs mit sharp aus tools/node_modules)
Die Buchstaben sind eigene Pfade, es wird keine Schriftart gebraucht."""
import json, random, subprocess
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ADDON = REPO / 'zombi3d'
CLIENT = ADDON / 'client'
TITEL = 'Zombi3D'

# eigene Buchstaben (Hoehe 100) als Pfade
G={'Z':(70,"M0 0H70V23L31 76H70V100H0V77L39 24H0Z"),
'O':(76,"M22 0H54Q76 0 76 22V78Q76 100 54 100H22Q0 100 0 78V22Q0 0 22 0ZM30 23Q24 23 24 29V71Q24 77 30 77H46Q52 77 52 71V29Q52 23 46 23Z"),
'M':(94,"M0 100V0H29L47 38L65 0H94V100H69V48L57 74H37L25 48V100Z"),
'B':(76,"M0 0H50Q73 0 73 24Q73 40 61 49Q76 57 76 74Q76 100 50 100H0ZM24 22V39H44Q50 39 50 30.5Q50 22 44 22ZM24 60V78H46Q52 78 52 69Q52 60 46 60Z"),
'I':(27,"M0 0H27V100H0Z"),
'3':(72,"M2 0H50Q72 0 72 22V30Q72 43 61 50Q72 57 72 70V78Q72 100 50 100H2V76H43Q48 76 48 71V66Q48 61 43 61H18V39H43Q48 39 48 34V29Q48 24 43 24H2Z"),
'D':(76,"M0 0H44Q76 0 76 32V68Q76 100 44 100H0ZM24 23V77H41Q52 77 52 65V35Q52 23 41 23Z")}

def breite(t,l=9): return sum(G[c][0] for c in t)+l*(len(t)-1)
def wort(t,x,y,h,attr,l=9,wackel=None):
    s=h/100; aus=[]; cx=0
    for i,c in enumerate(t):
        w,d=G[c]; extra=''
        if wackel: dy,rot=wackel[i]; extra=f' translate(0 {dy}) rotate({rot} {w/2} 50)'
        a=attr(c,i) if callable(attr) else attr
        aus.append(f'<path transform="translate({x+cx*s:.1f} {y}) scale({s:.4f}){extra}" fill-rule="evenodd" {a} d="{d}"/>'); cx+=w+l
    return ''.join(aus)

# ---------- rundes Motiv (800 x 800, Kreis um 400/360) ----------
random.seed(3)
sterne=''.join(f'<circle cx="{random.randint(120,680)}" cy="{random.randint(90,330)}" r="{random.choice([1.2,1.8,2.4])}" fill="#dfeee0" opacity="{random.choice([.4,.7,.95])}"/>' for _ in range(46))
def tanne(x,y,h): return f'<path fill="#07130f" d="M{x} {y-h}L{x+h*.16} {y-h*.68}H{x+h*.08}L{x+h*.24} {y-h*.38}H{x+h*.13}L{x+h*.32} {y}H{x-h*.32}L{x-h*.13} {y-h*.38}H{x-h*.24}L{x-h*.08} {y-h*.68}H{x-h*.16}Z"/>'
hand=('<path fill="#8fbf4d" stroke="#12220f" stroke-width="7" stroke-linejoin="round" d="M372 640C376 600 366 576 346 548C330 526 306 505 296 478C291 464 308 455 318 468L350 507'
      'C346 478 332 428 330 404C329 386 351 383 355 400L374 482C376 450 376 396 381 372C385 355 406 358 406 376L405 478C413 448 424 406 434 392C444 378 463 388 456 406L434 484'
      'C446 468 462 446 475 440C490 434 499 450 487 463C468 485 457 512 450 540C442 574 430 598 434 640Z"/>'
      '<path fill="none" stroke="#4f7d2c" stroke-width="5" stroke-linecap="round" d="M372 520q18 14 40 4M385 556q14 10 30 2M346 510l12 6M434 500l10 -8"/>')
motiv=('<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a33"/><stop offset=".62" stop-color="#1d4b52"/><stop offset="1" stop-color="#4c7a45"/></linearGradient>'
 '<radialGradient id="m"><stop offset="0" stop-color="#fbffd9"/><stop offset=".8" stop-color="#e3f59a"/><stop offset="1" stop-color="#c4e36a"/></radialGradient><clipPath id="r"><circle cx="400" cy="360" r="320"/></clipPath></defs>'
 '<g clip-path="url(#r)"><rect x="80" y="40" width="640" height="640" fill="url(#n)"/>'+sterne+
 '<circle cx="400" cy="270" r="150" fill="#d6f27a" opacity=".16"/><circle cx="400" cy="270" r="116" fill="url(#m)"/><g fill="#b9d868" opacity=".55"><circle cx="355" cy="235" r="20"/><circle cx="443" cy="300" r="14"/><circle cx="436" cy="214" r="9"/></g>'
 '<path fill="#274a5c" d="M80 460L170 336L214 382L282 288L352 400L420 344L474 396L560 270L620 358L660 330L720 400V700H80Z"/>'
 '<path fill="#e8f3ee" d="M282 288L309 332L292 325L281 341L268 322L253 330ZM560 270L591 316L572 308L560 326L545 305L529 314ZM170 336L188 355L173 351L164 362L152 360Z"/>'
 '<path fill="#143128" d="M80 500Q200 430 310 488T540 470T720 488V700H80Z"/>'
 # Kirche mit Zwiebelturm
 '<g fill="#07130f"><path d="M548 520V398h52v122zM600 520v-70l62 34v36z"/><path d="M544 398C528 376 548 360 566 352C571 349 572 343 574 335C576 343 577 349 582 352C600 360 620 376 604 398Z"/><path d="M572 338h4v-30h-4z"/><path d="M564 315h20v4h-20z"/></g>'
 '<rect x="566" y="420" width="15" height="24" rx="7" fill="#ffd34d"/><rect x="620" y="482" width="11" height="18" rx="5" fill="#ffd34d" opacity=".85"/>'
 +tanne(150,530,130)+tanne(205,545,96)+tanne(690,535,105)+
 '<path fill="#0a1a12" d="M80 590Q240 540 400 566T720 580V700H80Z"/>'+hand+
 '<path fill="#0a1a12" d="M250 645Q330 596 400 622T560 632L580 700H220Z"/></g>'
)

# Rand des runden Abzeichens; der Kreis (Aussenradius 342 um 400/360) fuellt den Ausschnitt ganz
RAND = ('<circle cx="400" cy="360" r="320" fill="none" stroke="#e8f3d0" stroke-width="10"/>'
        '<circle cx="400" cy="360" r="334" fill="none" stroke="#0a1410" stroke-width="16"/>')
RUND = '58 18 684 684'

def svg(viewbox, inhalt, breite, hoehe):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{viewbox}" width="{breite}" height="{hoehe}" role="img" aria-label="{TITEL}">'
            f'<title>{TITEL}</title>{inhalt}</svg>\n')

def abzeichen(x, y, d):
    """Rundes Motiv ohne Schriftband mit Durchmesser d an der Stelle x/y."""
    return f'<g transform="translate({x} {y}) scale({d / 684:.6f}) translate(-58 -18)">{motiv}{RAND}</g>'

def schriftzug(x, y, hoehe):
    return wort('ZOMBI3D', x, y, hoehe, lambda c, i: f'fill="{"#a4e34c" if i >= 5 else "#f3f1df"}"')

# ---------- quer fuer dunklen Grund (Startseite): Motiv + Schriftzug ----------
SCHRIFT = 44
quer_b = 100 + 12 + round(breite('ZOMBI3D') * SCHRIFT / 100) + 2
quer = svg(f'0 0 {quer_b} 100', abzeichen(0, 0, 100) + schriftzug(112, 50 - SCHRIFT / 2, SCHRIFT), quer_b, 100)

# ---------- Home-Assistant-Logo 250 x 100: Schriftzug auf dunklem Band, lesbar auf hellem und dunklem Grund ----------
h_ha = 134 * 100 / breite('ZOMBI3D')
ha = svg('0 0 250 100', '<path fill="#0a1410" stroke="#e8f3d0" stroke-width="2" stroke-linejoin="round" d="M60 28H248L241 50L248 72H60Z"/>'
         + abzeichen(2, 4, 92) + schriftzug(102, 50 - h_ha / 2, round(h_ha, 2)), 250, 100)

# ---------- Favicon: vereinfachtes Motiv (ohne Sterne, Schnee, Kirche, Baeume); Mond gross, Hand mit dicken Fingern, damit es auch mit 16 px lesbar bleibt ----------
finger = [(362, 560, 205, 425), (352, 505, 270, 270), (400, 490, 400, 205), (450, 505, 530, 262), (478, 548, 602, 390)]   # Daumen bis kleiner Finger: Ansatz, Spitze
handflaeche = 'M338 710V590Q310 478 400 470Q494 474 478 574L466 710Z'
def klaue(farbe, rand):
    """Eine Lage der Hand; rand > 0 = dunkler Umriss darunter."""
    f = ''.join(f'<path d="M{a} {b}L{c} {d}" stroke="{farbe}" stroke-width="{64 + rand}"/>' for a, b, c, d in finger)
    return f'<g fill="none" stroke-linecap="round">{f}</g><path d="{handflaeche}" fill="{farbe}" stroke="{farbe}" stroke-width="{rand}" stroke-linejoin="round"/>'
favicon = svg(RUND,
    '<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a33"/><stop offset=".75" stop-color="#24606a"/></linearGradient>'
    '<clipPath id="r"><circle cx="400" cy="360" r="330"/></clipPath></defs>'
    '<g clip-path="url(#r)"><rect x="58" y="18" width="684" height="684" fill="url(#n)"/><circle cx="400" cy="320" r="230" fill="#eaf8a6"/>'
    '<path fill="#143128" d="M58 520L190 410L290 500L400 470L580 400L742 520V702H58Z"/>'
    + klaue('#10200d', 40) + klaue('#79bd30', 0) +
    '<path fill="#0a1a12" d="M58 650Q230 590 400 630T742 620V702H58Z"/></g>'
    '<circle cx="400" cy="360" r="329" fill="none" stroke="#e8f3d0" stroke-width="22"/>', 64, 64)

(CLIENT / 'logo.svg').write_text(quer)
(CLIENT / 'favicon.svg').write_text(favicon)

def groesse(s, b, h):
    return s.replace(s[s.index(' width="'):s.index(' role="img"')], f' width="{b}" height="{h}"', 1)

bilder = [
    (CLIENT / 'favicon-32.png', groesse(favicon, 32, 32)),
    # Apple-Touch-Icon ohne Transparenz (iOS fuellt sie sonst schwarz und rundet die Ecken selbst)
    (CLIENT / 'apple-touch-icon.png', svg('0 0 180 180', '<rect width="180" height="180" fill="#0a1410"/>' + abzeichen(6, 6, 168), 180, 180)),
    (ADDON / 'icon.png', svg('0 0 128 128', abzeichen(0, 0, 128), 128, 128)),
    (ADDON / 'logo.png', ha),
]
subprocess.run(['node', str(REPO / 'tools' / 'logo_png.mjs')], input=json.dumps([{'datei': str(d), 'svg': s} for d, s in bilder]), text=True, check=True)
for d in [CLIENT / 'logo.svg', CLIENT / 'favicon.svg'] + [d for d, _ in bilder]:
    print(f'{d.relative_to(REPO)}  {d.stat().st_size} Bytes')
