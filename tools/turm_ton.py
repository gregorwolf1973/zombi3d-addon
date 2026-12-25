#!/usr/bin/env python3
# Ein abgesprengter Panzerturm (rund 10 t) schlägt auf: Wumms im Boden, schwerer Stahl dröhnt, dann hüpft er zweimal nach (client/turmwurf.mjs HUEPF) und klirrt aus.
# Zutaten: gerechnete Schläge und Eigenschwingungen einer dicken Stahlschale, dazu tiefer gelegte Metallschläge (Kenney „Impact Sounds“, CC0; Rohdateien nicht im Repo).
# Aufruf: ~/.local/opt/chatterbox/venv/bin/python tools/turm_ton.py <Ordner mit impactMetal_*.ogg> → zombi3d/client/toene/turm_aufschlag_1.ogg, _2
import pathlib, sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample
SR = 32000; Q = pathlib.Path(sys.argv[1]); T = pathlib.Path(__file__).resolve().parent.parent / 'zombi3d/client/toene'
def lade(n): x, sr = sf.read(Q / n); x = x if x.ndim == 1 else x.mean(1); return resample(x, int(len(x) * SR / sr)) / (np.abs(x).max() + 1e-9)
SCHWER = [lade(f'impactMetal_heavy_00{i}.ogg') for i in range(5)]; LEICHT = [lade(f'impactMetal_light_00{i}.ogg') for i in range(5)]
def band(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
def tiefer(x, f): return resample(x, int(len(x) / f))
def dazu(a, x, t, g): i = int(t * SR); n = min(len(x), len(a) - i); a[i:i + n] += x[:n] * g
def wumms(r, f, d): t = np.arange(int(SR * d)) / SR; ph = 2 * np.pi * np.cumsum(f * (0.6 + 1.1 * np.exp(-t * 11))) / SR; return np.tanh(2 * np.sin(ph) * np.exp(-t * 6)) + 1.4 * band(r.standard_normal(len(t)), 40, 480) * np.exp(-t * 9)
def stahl(r, f0, d, hell):   # Eigenschwingungen: unharmonische Teiltöne, je höher desto schneller verklungen
    t = np.arange(int(SR * d)) / SR; a = np.zeros(len(t))
    for v in (1, 1.52, 2.09, 2.74, 3.42, 4.31, 5.4, 6.83, 8.7, 11.2):
        f = f0 * v * r.uniform(0.97, 1.03); a += np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * np.exp(-t * (1.6 + f / 420)) * (hell ** (v - 1)) * r.uniform(0.5, 1)
        a += 0.6 * np.sin(2 * np.pi * (f + r.uniform(1.5, 5)) * t) * np.exp(-t * (1.8 + f / 420)) * (hell ** (v - 1))   # Schwebung: das Dröhnen großer Bleche
    return a / np.abs(a).max() * np.minimum(1, t * 900)
def bau(saat, f0):
    r = np.random.default_rng(saat); a = np.zeros(int(SR * 3.6))
    for t, g in ((0.0, 1.0), (0.70, 0.5), (1.05, 0.26)):   # HUEPF: Aufschläge
        dazu(a, wumms(r, 46, 0.9), t, 1.25 * g); dazu(a, stahl(r, f0 * r.uniform(0.95, 1.06), 2.4, 0.86), t, 0.75 * g)
        for _ in range(3): dazu(a, tiefer(SCHWER[r.integers(5)], r.uniform(0.32, 0.62)), t + r.uniform(0, 0.05), g * r.uniform(0.6, 0.95))
        for _ in range(int(5 + 7 * g)): dazu(a, tiefer(LEICHT[r.integers(5)], r.uniform(0.5, 1.1)), t + 0.04 + r.exponential(0.16), g * r.uniform(0.1, 0.34))   # lose Teile klirren
    for _ in range(9): dazu(a, tiefer(LEICHT[r.integers(5)], r.uniform(0.6, 1.2)), 1.2 + r.exponential(0.45), r.uniform(0.03, 0.1))
    n = int(SR * 1.3); h = band(r.standard_normal(n), 80, 3200) * np.exp(-np.arange(n) / SR * 4.5); h /= np.sqrt((h ** 2).sum()); a = a + 0.32 * fftconvolve(a, h)[:len(a)]
    a = np.tanh(1.5 * a / np.percentile(np.abs(a), 99.6)); e = int(SR * 0.4); a[-e:] *= np.linspace(1, 0, e); return (a / np.abs(a).max() * 0.95).astype(np.float32)
for i, (s, f) in enumerate(((11, 148), (23, 126)), 1): x = bau(s, f); p = T / f'turm_aufschlag_{i}.ogg'; sf.write(p, x, SR, format='OGG', subtype='VORBIS'); print(p.name, f'{len(x) / SR:.1f} s', p.stat().st_size // 1024, 'KB', [round(20 * np.log10(np.sqrt((x[int(SR * t):int(SR * (t + 0.25))] ** 2).mean()) + 1e-9)) for t in (0, 0.4, 0.7, 1.05, 1.6, 2.4)])
