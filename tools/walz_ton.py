#!/usr/bin/env python3
# Ein Auto wird unter Ketten zerdrückt (26.12. Gregor: „Beim Überfahren von Autos quietscht es zu sehr“): Blech gibt in vielen kleinen Rucken nach, Scheiben platzen, dumpfes Setzen – kein Reifenquietschen,
# keine langen hellen Töne. Zutaten: gerechnetes Knirschen, dazu tiefer gelegte Blech- und Glasschläge (Kenney „Impact Sounds“, CC0; Rohdateien nicht im Repo).
# Aufruf: ~/.local/opt/chatterbox/venv/bin/python tools/walz_ton.py <Ordner mit impactTin_*.ogg> → zombi3d/client/toene/auto_walzen_1/2/3.ogg
import pathlib, sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample
SR = 32000; Q = pathlib.Path(sys.argv[1]); T = pathlib.Path(__file__).resolve().parent.parent / 'zombi3d/client/toene'
def lade(n): x, sr = sf.read(Q / n); x = x if x.ndim == 1 else x.mean(1); return resample(x, int(len(x) * SR / sr)) / (np.abs(x).max() + 1e-9)
satz = lambda n: [lade(f'{n}_00{i}.ogg') for i in range(5)]
BLECH, PLATTE, GLAS, GLAS2, DUMPF = satz('impactTin_medium'), satz('impactPlate_heavy'), satz('impactGlass_heavy'), satz('impactGlass_light'), satz('impactSoft_heavy')
def filt(x, art, f, n=2): return sosfilt(butter(n, f, art, fs=SR, output='sos'), x)
def tiefer(x, f): return resample(x, int(len(x) / f))
def dazu(a, x, t, g): i = int(t * SR); n = min(len(x), len(a) - i); a[i:i + n] += x[:n] * g if n > 0 else 0
def knirschen(r, d, dichte):   # Blech faltet sich: kurze Rauschstöße verschiedener Tonlage, dicht an dicht
    a = np.zeros(int(SR * d))
    for _ in range(int(d * dichte)):
        n = int(SR * r.uniform(0.004, 0.03)); f = r.uniform(180, 1700); b = filt(r.standard_normal(n + 200), 'band', [f * 0.7, f * 1.5])[200:] * np.exp(-np.linspace(0, r.uniform(3, 7), n)); t = r.beta(1.5, 2.3) * (d - 0.05); dazu(a, b, t, r.lognormal(-0.6, 0.7))
    return a / (np.percentile(np.abs(a), 99.7) + 1e-9)
def bau(saat):
    r = np.random.default_rng(saat); D = 2.3; a = np.zeros(int(SR * D)); t = np.arange(len(a)) / SR
    dazu(a, knirschen(r, 1.75, 190), 0.02, 0.75)
    for k in range(4): dazu(a, tiefer(DUMPF[r.integers(5)], r.uniform(0.45, 0.7)), 0.02 + 0.3 * k + r.uniform(0, 0.12), 0.95 * 0.8 ** k)   # die Kette drückt Dach und Haube ein
    for _ in range(9): dazu(a, filt(tiefer(BLECH[r.integers(5)], r.uniform(0.42, 0.75)), 'low', 2600), r.beta(1.4, 2.4) * 1.6, r.uniform(0.25, 0.6))
    for _ in range(4): dazu(a, filt(tiefer(PLATTE[r.integers(5)], r.uniform(0.4, 0.6)), 'low', 1800), r.uniform(0.05, 1.1), r.uniform(0.25, 0.5))
    for z in (0.10 + r.uniform(0, 0.08), 0.42 + r.uniform(0, 0.15)): dazu(a, filt(tiefer(GLAS[r.integers(5)], r.uniform(0.7, 0.9)), 'low', 6000), z, r.uniform(0.3, 0.42))
    for _ in range(12): dazu(a, tiefer(GLAS2[r.integers(5)], r.uniform(0.8, 1.1)), 0.2 + r.exponential(0.4), r.uniform(0.02, 0.07))
    a += filt(r.standard_normal(len(a)), 'band', [35, 160]) * np.minimum(1, t * 12) * np.exp(-t * 1.7) * 1.5   # Last auf dem Boden
    a = filt(np.tanh(1.3 * a / np.percentile(np.abs(a), 99.5)), 'low', 5200); e = int(SR * 0.45); a[-e:] *= np.linspace(1, 0, e) ** 1.5; return (a / np.abs(a).max() * 0.93).astype(np.float32)
for i, s in enumerate((5, 17, 29), 1):
    x = bau(s); p = T / f'auto_walzen_{i}.ogg'; sf.write(p, x, SR, format='OGG', subtype='VORBIS'); S = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR)
    print(p.name, f'{len(x) / SR:.1f} s', p.stat().st_size // 1024, 'KB; Anteil über 2 kHz %.1f %%, Schwerpunkt %d Hz' % (100 * S[f > 2000].sum() / S.sum(), (S * f).sum() / S.sum()))
