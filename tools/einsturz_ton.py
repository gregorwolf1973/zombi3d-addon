#!/usr/bin/env python3
# Einsturzgeräusch eines Hauses, selbst gerechnet (0.99.394): brechender Beton, Stockwerke schlagen aufeinander, langes Grollen, Glas, nachrieselnder Schutt, Nachhall.
# Zutaten: gerechnetes Rauschen und Schläge, dazu tiefer gelegte Holz- und Glasschläge (Kenney „Impact Sounds“, CC0, client/toene/impact*.ogg).
# Aufruf: ~/.local/opt/chatterbox/venv/bin/python tools/einsturz_ton.py → client/toene/haus_einsturz_gross.ogg, haus_einsturz_klein.ogg, haus_knirschen_1.ogg, _2
import pathlib, sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample
SR = 32000; T = pathlib.Path(__file__).resolve().parent.parent / 'zombi3d/client/toene'; r = np.random.default_rng(7)
def band(x, lo, hi, n=2):
    s = butter(n, [lo, hi], 'band', fs=SR, output='sos') if lo else butter(n, hi, 'low', fs=SR, output='sos'); return sosfilt(s, x)
def lade(name):
    x, sr = sf.read(T / name); x = x if x.ndim == 1 else x.mean(1); return resample(x, int(len(x) * SR / sr)) / (np.abs(x).max() + 1e-9)
PLANK = [lade(f'impactPlank_medium_00{i}.ogg') for i in range(5)]; HOLZ = [lade(f'impactWood_heavy_00{i}.ogg') for i in range(5)]; GLAS = [lade(f'impactGlass_heavy_00{i}.ogg') for i in range(5)]
def tiefer(x, f): return resample(x, int(len(x) / f))
def dazu(aus, x, t, g):
    i = int(t * SR); n = min(len(x), len(aus) - i)
    if n > 0 and i >= 0: aus[i:i + n] += x[:n] * g
def huelle(n, punkte):   # [(s, Pegel)]
    return np.interp(np.arange(n) / SR, [p[0] for p in punkte], [p[1] for p in punkte])
def brocken(hell):   # ein Stück Beton schlägt auf: kurzes Rauschen in zufälliger Lage mit etwas Körper
    d = r.uniform(0.03, 0.16); n = int(SR * d * 4); f = r.uniform(180, 900) * hell; x = band(r.standard_normal(n), f * 0.6, min(f * 2.4, SR * 0.45)) * np.exp(-np.arange(n) / SR / d * 2.2)
    return x / (np.abs(x).max() + 1e-9)
def schlag(tief, dauer):   # Geschossdecke: tiefer Stoß, im Fallen langsamer werdend, mit Druckrauschen
    n = int(SR * dauer); t = np.arange(n) / SR; ph = 2 * np.pi * np.cumsum(tief * (0.55 + 0.9 * np.exp(-t * 9))) / SR
    return np.tanh(1.8 * np.sin(ph) * np.exp(-t * 5.5)) + 0.5 * band(r.standard_normal(n), 0, 420) * np.exp(-t * 7) * 3
def hall(x, dauer, g):
    n = int(SR * dauer); h = band(r.standard_normal(n), 60, 3800) * np.exp(-np.arange(n) / SR * 5.5 / dauer); h /= np.sqrt((h ** 2).sum()); return x + g * fftconvolve(x, h)[:len(x)]
def einsturz(dauer, fall, geschosse, dichte, grollen):
    n = int(SR * dauer); a = np.zeros(n)
    for _ in range(7): dazu(a, tiefer(PLANK[r.integers(5)], r.uniform(0.28, 0.5)), r.uniform(0, 0.55) ** 1.3, r.uniform(0.35, 0.8))   # Bruch: es reißt
    for k in range(geschosse): dazu(a, schlag(r.uniform(42, 62), 1.1), 0.25 + fall * ((k + 1) / geschosse) ** 0.6, 0.55 + 0.45 * (k + 1) / geschosse)
    dazu(a, schlag(34, 1.8), fall + 0.12, 1.5)
    braun = np.cumsum(r.standard_normal(n)); braun = band(braun, 24, 170); braun /= np.abs(braun).max(); welle = 0.7 + 0.3 * band(r.standard_normal(n), 0, 5) / 0.02
    a += grollen * braun * np.clip(welle, 0.3, 1.3) * huelle(n, [(0, 0), (0.4, 0.35), (fall, 1), (fall + 0.8, 0.8), (fall + dauer * 0.3, 0.32), (dauer * 0.8, 0.08), (dauer, 0)])
    mitte = band(r.standard_normal(n), 220, 1700); mitte /= np.abs(mitte).max(); a += 0.75 * mitte * huelle(n, [(0, 0), (0.3, 0.25), (fall * 0.8, 0.9), (fall + 0.4, 1), (fall + 1.6, 0.35), (fall + 3, 0.1), (dauer, 0)])
    zischen = band(r.standard_normal(n), 2200, 7500); zischen /= np.abs(zischen).max(); a += 0.22 * zischen * huelle(n, [(0, 0), (fall, 0.7), (fall + 0.5, 1), (fall + 2.2, 0.3), (dauer * 0.8, 0.05), (dauer, 0)])   # Staub und Sand
    for _ in range(dichte):   # prasselnde Brocken, dann immer seltener
        t = r.uniform(0.2, fall + 0.9) if r.random() < 0.62 else fall + 0.8 + r.exponential(dauer * 0.17); g = r.uniform(0.08, 0.5) * (1 if t < fall + 1 else 0.75 * np.exp(-(t - fall - 1) / dauer * 3))
        dazu(a, brocken(1.0) if r.random() < 0.8 else tiefer(HOLZ[r.integers(5)], r.uniform(0.35, 0.8)), t, g)
    for _ in range(max(3, geschosse * 2)): dazu(a, tiefer(GLAS[r.integers(5)], r.uniform(0.75, 1.3)), r.uniform(0.2, fall + 1.4), r.uniform(0.12, 0.34))
    return fertig(hall(a, 1.6, 0.4), 0.95)
def knirschen(dauer):   # Vorwarnung: Risse, einzelne Knacke, rieselnder Putz
    n = int(SR * dauer); a = np.zeros(n)
    for _ in range(5): dazu(a, tiefer(PLANK[r.integers(5)], r.uniform(0.22, 0.42)), r.uniform(0, dauer - 0.9), r.uniform(0.3, 0.9))
    for _ in range(70): dazu(a, brocken(2.2), r.uniform(0.1, dauer - 0.2), r.uniform(0.02, 0.14))
    x = band(np.cumsum(r.standard_normal(n)), 30, 140); a += 0.3 * x / np.abs(x).max() * huelle(n, [(0, 0), (dauer * 0.4, 1), (dauer, 0)]); return fertig(hall(a, 0.7, 0.3), 0.8)
def fertig(x, spitze):
    x = np.tanh(1.6 * x / np.percentile(np.abs(x), 99.7)); e = int(SR * 0.25); x[-e:] *= np.linspace(1, 0, e); return (x / np.abs(x).max() * spitze).astype(np.float32)
for name, x in (('haus_einsturz_gross', einsturz(11, 2.3, 6, 520, 1.5)), ('haus_einsturz_klein', einsturz(6.5, 1.3, 2, 240, 1.0)), ('haus_knirschen_1', knirschen(2.4)), ('haus_knirschen_2', knirschen(2.0))):
    p = T / f'{name}.ogg'; sf.write(p, x, SR, format='OGG', subtype='VORBIS'); rms = 20 * np.log10(np.sqrt((x[:int(SR * 4)] ** 2).mean())); print(p.name, f'{len(x) / SR:.1f} s', p.stat().st_size // 1024, 'KB', f'{rms:.1f} dB')
