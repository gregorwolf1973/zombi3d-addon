#!/usr/bin/env python3
"""18.12.2026 Neuvertonung (PC-Fassung Gefecht3D, Gregors Wahl auf der Hörprobenseite): Chatterbox-Fassungen ins Spiel übernehmen.
Quelle: zombi3d-quellen/stimmen/verkauf/<auftrag>/ mit bericht.json (waehlen.py: beste Fassung je Satz per Whisper).
  scharf_de, scharf_en → client/toene/scharf/<sp>_<baustein>.ogg  (Funkklang wie tools/scharf_stimme.py)
  funk_en              → client/toene/en_funk_<id>.ogg            (Funkklang, Sprechtaste vorn, Nachlauf hinten)
  jan_en               → client/toene/eh/<schlüssel>.ogg + liste.json (sauber, Lautheit wie die deutschen Luvvoice-Sätze)
Sätze unter der Güte-Grenze werden nicht übernommen, sondern gemeldet (alte Datei bleibt).
Aufruf: python3 tools/chatterbox_einbauen.py [auftrag …] [--grenze 0.8]"""
import difflib, json, re, subprocess, sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent; TOENE = REPO / 'zombi3d/client/toene'
Q = Path.home() / 'code/zombi3d-quellen'; A = Q / 'stimmen/verkauf'; FFMPEG = str(Q / 'werkzeug/ffmpeg/ffmpeg')
KLANG = ('highpass=f=420,highpass=f=420,lowpass=f=2900,lowpass=f=2900,equalizer=f=1600:t=q:w=0.9:g=5,'
         'volume=3.2,asoftclip=type=tanh,volume=0.62')
STILLE = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse'


def funk(roh, ziel, vor, nach):
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(roh), '-f', 'lavfi', '-i', 'anoisesrc=c=pink:a=0.035:r=16000',
                    '-filter_complex', f'[0:a]{STILLE},adelay={int(vor * 1000)}:all=1,apad=pad_dur={nach},aresample=16000,{KLANG}[s];'
                    '[1:a]highpass=f=420,lowpass=f=2900[r];[s][r]amix=inputs=2:duration=first:normalize=0,volume=2.4,alimiter=limit=0.95:level=disabled',
                    '-ac', '1', '-ar', '16000', '-c:a', 'libvorbis', '-q:a', '3', str(ziel)], check=True)


def sauber(roh, ziel):
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(roh), '-af', f'{STILLE},adelay=150:all=1,apad=pad_dur=0.12,loudnorm=I=-18:TP=-1.5:LRA=11',
                    '-ar', '24000', '-ac', '1', '-c:a', 'libvorbis', '-q:a', '1', str(ziel)], check=True)


def ziel_und_art(auftrag, sid):
    if auftrag.startswith('scharf_'):
        sp = auftrag[-2:]
        vor, nach = (0.22, 0.04) if sid == 'achtung' else (0.0, 0.38) if sid.startswith('r') else (0.0, 0.04)
        return TOENE / 'scharf' / f'{sp}_{sid}.ogg', lambda r, z: funk(r, z, vor, nach)
    if auftrag in ('funk_en', 'funk_en_linie'):   # 20.12. funk_en_linie: Funk der gebauten Linie (0.99.317)
        return TOENE / f'en_funk_{sid}.ogg', lambda r, z: funk(r, z, 0.22, 0.42)
    if auftrag == 'jan_en':
        return TOENE / 'eh' / f'{sid}.ogg', sauber
    raise SystemExit(f'unbekannter Auftrag {auftrag}')


ZAHLEN = {w: str(i) for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split())}
ZAHLEN.update({'twenty': '20', 'thirty': '30', 'forty': '40', 'fifty': '50', 'sixty': '60', 'hundred': '100'})


def norm(t):
    """Vergleichsform: Ziffern statt Zahlwörter, ohne Satzzeichen (Whisper schreibt „30“, der Text „thirty“)."""
    t = re.sub(r"[^a-z0-9äöüß ]", ' ', t.lower().replace('one hundred', 'hundred').replace('centimetres', 'centimeters').replace('a e d', 'aed'))
    w = [ZAHLEN.get(x, x) for x in t.split()]
    return re.sub(r'(?<=\d) (?=\d)', '', ' '.join(w))   # „1 1 2“ → „112“


def wertung(g, text, gehoert):
    return max(g, difflib.SequenceMatcher(None, norm(text), norm(gehoert)).ratio())


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--') and not a.replace('.', '').isdigit()]
    grenze = float(sys.argv[sys.argv.index('--grenze') + 1]) if '--grenze' in sys.argv else 0.8
    for auftrag in args or ['scharf_de', 'scharf_en', 'funk_en', 'jan_en']:
        cfg = json.load(open(A / f'{auftrag}.json')); ordner = Path(cfg['aus'])
        bericht = json.load(open(ordner / 'bericht.json')); gut, schlecht = 0, []
        ids = {x['id'] for x in cfg['saetze']}   # 19.12.: nur Sätze, die es im Auftrag noch gibt
        for b in (b for b in bericht if b['id'] in ids):
            g, datei, gehoert = max(b['fassungen'], key=lambda f: wertung(f[0], b['text'], f[2]))
            g = round(wertung(g, b['text'], gehoert), 3)
            if g < grenze: schlecht.append((b['id'], g, b['text'][:60], gehoert[:60])); continue
            ziel, art = ziel_und_art(auftrag, b['id']); art(ordner / datei, ziel); gut += 1
        print(f'{auftrag}: {gut} übernommen, {len(schlecht)} unter {grenze}')
        for s in schlecht: print('   ', *s, sep=' | ')
        if auftrag == 'jan_en':
            liste = sorted(d.stem for d in (TOENE / 'eh').glob('*.ogg'))
            (TOENE / 'eh' / 'liste.json').write_text(json.dumps(liste, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
