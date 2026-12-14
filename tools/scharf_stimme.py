#!/usr/bin/env python3
"""12.12. Scharfschützen-Warnung (server/scharfmeldung.mjs, client/scharfansage.mjs) aus Bausteinen:
<sprache>_achtung.ogg („Achtung, Scharfschütze!“), <sprache>_m<n>.ogg (n = 10 … 500 Meter in 10er-Schritten), <sprache>_r<i>.ogg (Himmelsrichtung 0 = Nord … 7 = Nordwest).
Vorläufige Stimme (Gregor 12.12.: „jetzt schon“): Piper (MIT), deutsch „Thorsten“ (Thorsten Müller, CC0), englisch „John“ (gemeinfrei); im Januar mit der Funkstimme
Thomas Stein (FreeTTS) ersetzen. Funkklang wie tools/funk_klang.py (Bandpass 420–2900 Hz, Anhebung 1,6 kHz, weiche Übersteuerung, Rauschen), hier mit ffmpeg.
Aufruf: ~/.local/opt/piper/venv/bin/python tools/scharf_stimme.py"""
import subprocess, tempfile, wave
from pathlib import Path

QUELLEN = Path.home() / "code/zombi3d-quellen"
MODELLE = {"de": QUELLEN / "stimmen/modelle/piper/de_DE-thorsten-high.onnx", "en": QUELLEN / "piper/en/en_US-john-medium.onnx"}
FFMPEG = str(QUELLEN / "werkzeug/ffmpeg/ffmpeg")
ZIEL = Path(__file__).resolve().parent.parent / "zombi3d/client/toene/scharf"
# Schreibhilfe „Scharf-Schütze“, langsamer: „Scharfschütze“ in einem Wort hörte Whisper als „Schafsch…“ (Probe 12.12.)
RICHTUNG = {"de": ["Nord", "Nordost", "Ost", "Südost", "Süd", "Südwest", "West", "Nordwest"],
            "en": ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]}
TEXTE = {"de": ("Achtung! Scharf-Schütze!", "{} Meter"), "en": ("Attention, sniper!", "{} meters")}
KLANG = ("highpass=f=420,highpass=f=420,lowpass=f=2900,lowpass=f=2900,equalizer=f=1600:t=q:w=0.9:g=5,"
         "volume=3.2,asoftclip=type=tanh,volume=0.62")


def bausteine(sp):
    anfang, meter = TEXTE[sp]
    yield "achtung", anfang, 0.22, 0.04   # Name, Text, Rauschen davor (Sprechtaste), danach in s
    for n in range(10, 501, 10):
        yield f"m{n}", meter.format(n), 0.0, 0.04
    for i, r in enumerate(RICHTUNG[sp]):
        yield f"r{i}", r + "!", 0.0, 0.38


def main():
    from piper import PiperVoice, SynthesisConfig
    ZIEL.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for sp, modell in MODELLE.items():
            stimme = PiperVoice.load(str(modell))
            for name, text, vor, nach in bausteine(sp):
                wav = Path(tmp) / "roh.wav"
                with wave.open(str(wav), "wb") as w:
                    stimme.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=(1.05 if name == "achtung" else 0.95) if sp == "de" else 0.92))
                still = ("silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
                         f"adelay={int(vor * 1000)}:all=1,apad=pad_dur={nach},aresample=16000,{KLANG}")
                subprocess.run([FFMPEG, "-v", "error", "-y", "-i", str(wav), "-f", "lavfi", "-i", "anoisesrc=c=pink:a=0.035:r=16000",
                                "-filter_complex", f"[0:a]{still}[s];[1:a]highpass=f=420,lowpass=f=2900[r];[s][r]amix=inputs=2:duration=first:normalize=0,"
                                "volume=2.4,alimiter=limit=0.95:level=disabled", "-ac", "1", "-ar", "16000", "-c:a", "libvorbis", "-q:a", "3", str(ZIEL / f"{sp}_{name}.ogg")], check=True)
    print(len(list(ZIEL.glob("*.ogg"))), "Bausteine in", ZIEL)


if __name__ == "__main__":
    main()
