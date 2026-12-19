#!/usr/bin/env python3
"""Vertont die Sätze von Ausbilder Jan (Zombi3D, Station Erste Hilfe).

Deutsch: Luvvoice, Stimme „Christoph“ (KI-Stimme, Ausgabe gehört dem Nutzer). Die MP3-Rohaufnahmen liegen außerhalb des Repos
in zombi3d-quellen/luvvoice/roh/<schlüssel>.mp3; vertont sind nur die Kernsätze (kern=true). Für die anderen deutschen Sätze
gibt es keine Datei (Client bleibt still) – nie mit Piper auffüllen, Jan behält eine Stimme.
Englisch: seit 18.12.2026 Chatterbox (Sprecher LibriTTS-R 7729) über zombi3d-quellen/stimmen/verkauf + tools/chatterbox_einbauen.py; der Piper-Weg unten ist nur noch Rückfall.

Ablauf:  node tools/eh_sprechtexte.mjs /tmp/eh_saetze.json
         ~/.local/opt/piper/venv/bin/python tools/eh_stimme.py /tmp/eh_saetze.json
Ziel: zombi3d/client/toene/eh/<schlüssel>.ogg (Vorbis, 16 kHz, mono) und liste.json (vorhandene Schlüssel für den Client).
Der Schlüssel ist eine Prüfsumme des Satzes: geänderte Sätze bekommen neue Dateien, nicht mehr gebrauchte werden entfernt.
Nach einer Änderung der Aussprache mit --alle alles neu vertonen. Prüfen (ich kann nicht hören): Stichprobe als WAV an Whisper auf HA (Wyoming, core-whisper).
Stimmen: Deutsch „thorsten“ high (Thorsten Müller, CC0), Englisch „John“ medium (Bryce Beattie, LibriVox, gemeinfrei).
Piper (MIT) ist nur Werkzeug und wird nicht mit dem Spiel ausgeliefert.
"""
import json
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path


REPO = Path(__file__).resolve().parent.parent
ZIEL = REPO / "zombi3d/client/toene/eh"
QUELLEN = Path.home() / "code/zombi3d-quellen"
MODELLE = {"de": QUELLEN / "stimmen/modelle/piper/de_DE-thorsten-high.onnx", "en": QUELLEN / "piper/en/en_US-john-medium.onnx"}
FFMPEG = QUELLEN / "werkzeug/ffmpeg/ffmpeg"
LUV_ROH = QUELLEN / "luvvoice/roh"
OGG = ["-ac", "1", "-c:a", "libvorbis", "-q:a", "1"]
# Was die Stimmen sonst falsch vorlesen
AUSSPRACHE = {
    "de": [(r"\bTourniquets?\b", "Turnikee"), (r"Ventil", "Wentil"), (r"Wundtamponade", "Wund-Tamponade"), (r"\bA\b(?=[ :])", "Ah,"), (r"\bB\b(?=[ :])", "Beh,"), (r"\bC\b(?=[ :])", "Zeh,"),
           (r"\b112\b", "eins, eins, zwei"), (r"\bAED\b", "A E D"), (r"\bMIST\b", "M I S T"), (r"\bFPV\b", "F P V"), (r"\s*\(Chest Seal\)", ""),
           (r"30 : 2", "dreißig zu zwei"), (r"(\d+)\s*–\s*(\d+)", r"\1 bis \2"), (r"\s–\s", ", "), (r"°C", " Grad"), (r"\bdrück H\b", "drück Ha"),
           (r"\bcm\b", "Zentimeter"), (r"\(", ", "), (r"\)", ","), (r"„|“", "")],
    "en": [(r"\b112\b", "one one two"), (r"\bAED\b", "A E D"), (r"\bMIST\b", "M I S T"), (r"\bFPV\b", "F P V"), (r"30 : 2", "thirty to two"),
           (r"(\d+)\s*–\s*(\d+)", r"\1 to \2"), (r"\s–\s", ", "), (r"°C", " degrees"), (r"\bcm\b", "centimetres"), (r"\(", ", "), (r"\)", ","), (r"“|”|„", "")],
}


def sprechbar(text: str, sprache: str) -> str:
    for muster, ersatz in AUSSPRACHE[sprache]:
        text = re.sub(muster, ersatz, text)
    return re.sub(r"\s+,", ",", text).strip(" ,")


def main() -> None:
    saetze = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    ZIEL.mkdir(parents=True, exist_ok=True)
    stimmen = {}
    neu = 0
    fehlt = []
    with tempfile.TemporaryDirectory() as tmp:
        for s in saetze:
            datei = ZIEL / f"{s['schluessel']}.ogg"
            sp = s["sprache"]
            if sp == "de":
                roh = LUV_ROH / f"{s['schluessel']}.mp3"
                if not s.get("kern") or not roh.exists():
                    if s.get("kern"):
                        fehlt.append(s["text"])
                    continue
                if datei.exists() and datei.stat().st_mtime > roh.stat().st_mtime and "--alle" not in sys.argv:
                    continue
                subprocess.run([str(FFMPEG), "-v", "error", "-y", "-i", str(roh), "-af", "silenceremove=start_periods=1:start_threshold=-50dB,"
                                "adelay=150:all=1,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.12,"
                                "loudnorm=I=-18:TP=-1.5:LRA=11", "-ar", "24000", *OGG, str(datei)], check=True)
                neu += 1
                continue
            if sp == "en":   # 18.12.2026: englisch jetzt Chatterbox (LibriTTS-R 7729, tools/chatterbox_einbauen.py) – nie mit Piper überschreiben
                if not datei.exists():
                    fehlt.append("[en, Chatterbox nötig] " + s["text"])
                continue
            if datei.exists() and "--alle" not in sys.argv:
                continue
            if sp not in stimmen:
                from piper import PiperVoice
                stimmen[sp] = PiperVoice.load(str(MODELLE[sp]))
            wav = Path(tmp) / "satz.wav"
            with wave.open(str(wav), "wb") as w:
                from piper import SynthesisConfig
                stimmen[sp].synthesize_wav(sprechbar(s["text"], sp), w, syn_config=SynthesisConfig(length_scale=1.05 if sp == "de" else 1.0))
            subprocess.run([str(FFMPEG), "-v", "error", "-y", "-i", str(wav), "-af", "adelay=150:all=1,apad=pad_dur=0.12", "-ar", "16000", *OGG, str(datei)], check=True)
            neu += 1
    if fehlt:
        print(f"{len(fehlt)} deutsche Kernsätze ohne Luvvoice-Aufnahme:", *fehlt[:10], sep="\n  ")
    gebraucht = {s["schluessel"] for s in saetze if s["sprache"] != "de" or (s.get("kern") and (LUV_ROH / f"{s['schluessel']}.mp3").exists())}
    weg = [d for d in ZIEL.glob("*.ogg") if d.stem not in gebraucht]
    for d in weg:
        d.unlink()
    vorhanden = sorted(d.stem for d in ZIEL.glob("*.ogg"))
    (ZIEL / "liste.json").write_text(json.dumps(vorhanden, separators=(",", ":")) + "\n")
    groesse = sum(d.stat().st_size for d in ZIEL.glob("*.ogg"))
    print(f"{neu} neu vertont, {len(weg)} entfernt, {len(vorhanden)} Dateien, {groesse / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
