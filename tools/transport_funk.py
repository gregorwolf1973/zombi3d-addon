#!/usr/bin/env python3
"""13.12. Funksprüche NH90-Pilot (Adler 1-1) und Lkw-Fahrer (Kranich 2) als Bausteine für client/transportfunk.mjs.
Quelle: Chatterbox-Fassungen in zombi3d-quellen/stimmen/transport/{pilot,lkw} (Auswahl per Whisper: bericht.json von waehlen.py).
Funkklang wie tools/scharf_stimme.py (Bandpass 420–2900 Hz, Anhebung 1,6 kHz, weiche Übersteuerung, Rauschen); Stille vorn/hinten weg,
Satzanfänge (*_a und ganze Sätze) mit Aufrauschen der Sprechtaste davor, Satzenden (*_b und ganze Sätze) mit Nachlauf, Ziffern mit kurzer Pause.
Aufruf: python3 tools/transport_funk.py  → zombi3d/client/toene/transport/<id>.ogg (16 kHz mono)"""
import json, re, subprocess, tempfile
from itertools import combinations
from pathlib import Path
QUELLEN = Path.home() / "code/zombi3d-quellen"
FFMPEG = str(QUELLEN / "werkzeug/ffmpeg/ffmpeg")
ZIEL = Path(__file__).resolve().parent.parent / "zombi3d/client/toene/transport"
KLANG = ("highpass=f=420,highpass=f=420,lowpass=f=2900,lowpass=f=2900,equalizer=f=1600:t=q:w=0.9:g=5,"
         "volume=3.2,asoftclip=type=tanh,volume=0.62")


def pausen(i):
    if "_z" in i: return 0.05, 0.08          # Ziffer
    if i.endswith("_a"): return 0.22, 0.12   # Satzanfang bis „Punkt“
    if i.endswith("_b"): return 0.1, 0.3     # Rest nach den Ziffern
    return 0.22, 0.3                         # ganzer Satz


def schneiden(wav, db):
    """Vier Pausen so wählen, dass jedes Stück mindestens 0,25 s Sprache hat („acht“, „sieben“ haben kleine Pausen in sich)."""
    log = subprocess.run([FFMPEG, "-v", "info", "-i", wav, "-af", f"silencedetect=noise={db}dB:d=0.05", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    an = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]; ab = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", log); dauer = 60 * int(m.group(2)) + float(m.group(3))
    stille = list(zip(an, ab + [dauer] * (len(an) - len(ab))))
    sprache = lambda x0, x1: (x1 - x0) - sum(max(0, min(b, x1) - max(a, x0)) for a, b in stille)
    luecken = [(a, b) for a, b in stille if a > 0.05 and b < dauer - 0.05]
    mitte = lambda w: [(a + b) / 2 for a, b in w]
    beste = max((w for w in combinations(luecken, 4) if all(sprache(x0, x1) >= 0.25 for x0, x1 in zip([0] + mitte(w), mitte(w) + [dauer]))),
                key=lambda w: sum(b - a for a, b in w), default=None)
    return beste and (wav, mitte(beste), dauer)


def ziffern(st, pre, tmp):
    """Einzeln gesprochene Ziffern taugen bei Chatterbox nicht (zu kurz) → Reihen „Null. Eins. … Vier.“ / „Fünf. … Neun.“
    aufnehmen und an den vier längsten Pausen zerschneiden. Gibt {id: wav} zurück (leer, wenn keine Reihen da sind)."""
    ordner = QUELLEN / "stimmen/transport" / f"{st}_ziffern"
    if not (ordner / "bericht.json").exists(): return {}
    aus = {}
    for s in json.load(open(ordner / "bericht.json")):
        erste = 0 if s["id"].endswith("_a") else 5
        fassungen = [f for f in s["fassungen"] if len(re.findall(r"\d", f[2])) == 5] or s["fassungen"][:1]   # Whisper schreibt Ziffern: genau fünf
        treffer = next((t for f in fassungen for db in (-38, -34, -42, -30) for t in [schneiden(str(ordner / f[1]), db)] if t), None)
        assert treffer, f"{s['id']}: keine passenden Pausen"
        wav, schnitte, dauer = treffer
        grenzen = [0] + schnitte + [dauer]
        for k in range(5):
            ziel = str(Path(tmp) / f"{pre}_z{erste + k}.wav")
            subprocess.run([FFMPEG, "-v", "error", "-y", "-i", wav, "-ss", f"{grenzen[k]:.3f}", "-to", f"{grenzen[k + 1]:.3f}", ziel], check=True)
            aus[f"{pre}_z{erste + k}"] = ziel
    return aus


def main():
    ZIEL.mkdir(parents=True, exist_ok=True); n = 0; tmp = tempfile.mkdtemp()
    for st, pre in (("pilot", "p"), ("lkw", "k")):
        ordner = QUELLEN / "stimmen/transport" / st; zf = ziffern(st, pre, tmp)
        for s in json.load(open(ordner / "bericht.json")):
            wav = ordner / s["fassungen"][0][1] if s["fassungen"][0][0] >= 0.9 else zf.get(s["id"]) or ordner / s["fassungen"][0][1]; vor, nach = pausen(s["id"])   # gute Einzelaufnahme vor Schnittstück
            still = ("silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                     f"adelay={int(vor * 1000)}:all=1,apad=pad_dur={nach},aresample=16000,{KLANG}")
            subprocess.run([FFMPEG, "-v", "error", "-y", "-i", str(wav), "-f", "lavfi", "-i", "anoisesrc=c=pink:a=0.035:r=16000",
                            "-filter_complex", f"[0:a]{still}[s];[1:a]highpass=f=420,lowpass=f=2900[r];[s][r]amix=inputs=2:duration=first:normalize=0,"
                            "volume=2.4,alimiter=limit=0.95:level=disabled", "-ac", "1", "-ar", "16000", "-c:a", "libvorbis", "-q:a", "3",
                            str(ZIEL / f"{s['id']}.ogg")], check=True)
            n += 1
    print(n, "Bausteine in", ZIEL)


if __name__ == "__main__":
    main()
