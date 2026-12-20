#!/usr/bin/env python3
"""19.12.2026 Geplauder der Soldaten (gemeinsam/geplauder.mjs): Chatterbox-Fassungen ins Spiel übernehmen.
Quelle: zombi3d-quellen/stimmen/geplauder/<sp>_<stimme>_<art>/ mit bericht.json (waehlen.py: Whisper-Güte je Fassung).
Ziel: zombi3d/client/toene/stimme_gp_<Wechsel>_<Zeile>.ogg (deutsch) bzw. en_stimme_gp_… (englisch); Klang je Art:
  leise  – geflüstert: Tiefen und Höhen weg, leise ausgesteuert
  danach – gedämpft
  gefecht – gerufen: lauter, verdichtet
Danach schreibt es die Längen (die längere von de/en) in gemeinsam/geplauder.mjs (GP_DAUER).
Aufruf: python3 tools/geplauder_einbauen.py [--grenze 0.8]   (Sätze unter der Grenze werden trotzdem übernommen und gemeldet)"""
import difflib, json, re, subprocess, sys, tempfile, wave
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent; TOENE = REPO / 'zombi3d/client/toene'; MJS = REPO / 'zombi3d/gemeinsam/geplauder.mjs'
Q = Path.home() / 'code/zombi3d-quellen'; A = Q / 'stimmen/geplauder'; FFMPEG = str(Q / 'werkzeug/ffmpeg/ffmpeg')
STILLE = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse'
KLANG = {
    'leise': 'highpass=f=260,lowpass=f=5200,loudnorm=I=-25:TP=-3:LRA=7',
    'danach': 'highpass=f=120,loudnorm=I=-21:TP=-2:LRA=9',
    'gefecht': 'highpass=f=150,acompressor=threshold=-18dB:ratio=3:attack=5:release=120,loudnorm=I=-16:TP=-1.5:LRA=7',
}


def norm(t):
    return re.sub(r'[^a-z0-9äöüß ]', ' ', t.lower()).split()


def wertung(g, text, gehoert):
    return max(g, difflib.SequenceMatcher(None, ' '.join(norm(text)), ' '.join(norm(gehoert))).ratio())


def bearbeiten(roh, ziel, art):
    with tempfile.TemporaryDirectory() as t:
        w = Path(t) / 'a.wav'
        subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(roh), '-af', f'{STILLE},{KLANG[art]},adelay=60:all=1,apad=pad_dur=0.08',
                        '-ar', '24000', '-ac', '1', str(w)], check=True)
        with wave.open(str(w)) as f: dauer = f.getnframes() / f.getframerate()
        subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(w), '-c:a', 'libvorbis', '-q:a', '1', str(ziel)], check=True)
    return dauer


def main():
    grenze = float(sys.argv[sys.argv.index('--grenze') + 1]) if '--grenze' in sys.argv else 0.8
    dauer, schlecht, n = {}, [], 0
    for cfg_datei in sorted(A.glob('*_*_*.json')):
        if cfg_datei.stem.endswith('_nach'): continue
        sp, _, art = cfg_datei.stem.split('_'); cfg = json.load(open(cfg_datei)); ordner = Path(cfg['aus'])
        bericht = {b['id']: b for b in json.load(open(ordner / 'bericht.json'))}
        for s in cfg['saetze']:
            b = bericht.get(s['id'])
            if not b: schlecht.append((cfg_datei.stem, s['id'], 'fehlt', s['text'])); continue
            g, datei, gehoert = max(b['fassungen'], key=lambda f: wertung(f[0], b['text'], f[2]))
            g = round(wertung(g, b['text'], gehoert), 3)
            if g < grenze: schlecht.append((cfg_datei.stem, s['id'], g, f'{b["text"]} → {gehoert}'))
            ziel = TOENE / f'{"en_" if sp == "en" else ""}stimme_gp_{s["id"]}.ogg'
            d = bearbeiten(ordner / datei, ziel, art); n += 1
            w, z = s['id'].rsplit('_', 1); dauer.setdefault(w, {})[int(z)] = max(dauer.get(w, {}).get(int(z), 0), round(d, 2))
    zeilen = ', '.join(f"{w}: [{', '.join(str(v[i]) for i in sorted(v))}]" for w, v in dauer.items())
    s = MJS.read_text()
    s = re.sub(r'(// DAUER-ANFANG\n).*?(\n// DAUER-ENDE)', lambda m: f'{m[1]}export const GP_DAUER = Object.freeze({{ {zeilen} }});{m[2]}', s, flags=re.S)
    MJS.write_text(s)
    print(f'{n} Dateien übernommen, {len(schlecht)} unter {grenze} oder fehlend')
    for x in schlecht: print('   ', *x, sep=' | ')


if __name__ == '__main__':
    main()
