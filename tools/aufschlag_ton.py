#!/usr/bin/env python3
# Dreck nach einem Einschlag und der abgesprengte Panzerturm (26.12. Gregor: „einige Töne klingen wie Glockenspiel“). Vorher: reine Sinustöne, die nachklangen, und jeder Treffer in anderer Tonhöhe.
# Jetzt ohne einen einzigen Dauerton: echte Aufschläge (Kenney „Impact Sounds“, CC0; nur Aufnahmen ohne Klingeln) und Kieskörner aus unseren Schritten, dazu Rauschstöße.
# Stahl = viele dicht liegende, sofort gedämpfte Schwingungen (dumpfes „Klonk“ statt Glocke). Probe am Ende: Anteil einzelner Töne (Ziel unter 12 %, vorher Turm 60 %, Helm 74 %).
# Aufruf: ~/.local/opt/chatterbox/venv/bin/python tools/aufschlag_ton.py <Ordner mit impact*.ogg> [Zielordner] → turm_aufschlag_1/2, dreck_helm_1–6, dreck_klumpen_1–8, dreck_regen_1/2
import pathlib, sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample
from scipy.ndimage import median_filter
SR = 32000; Q = pathlib.Path(sys.argv[1]); T = pathlib.Path(__file__).resolve().parent.parent / 'zombi3d/client/toene'; ZIEL = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else T
def lade(p): x, sr = sf.read(p); x = x if x.ndim == 1 else x.mean(1); return resample(x, int(len(x) * SR / sr)) / (np.abs(x).max() + 1e-9)
satz = lambda n, nr=range(5): [lade(Q / f'{n}_00{i}.ogg') for i in nr]
PLATTE, BLECH, DUMPF, KLEIN = satz('impactPlate_heavy', (0, 3, 4)), satz('impactTin_medium'), satz('impactSoft_heavy'), satz('impactGeneric_light'); KIES = [lade(T / f'schritt_kies_{i}.ogg') for i in range(10)]
def filt(x, art, f, n=2): return sosfilt(butter(n, f, art, fs=SR, output='sos'), x)
def tiefer(x, f): return resample(x, max(8, int(len(x) / f)))
def dazu(a, x, t, g):
    i = int(t * SR); n = min(len(x), len(a) - i)
    if n > 0: a[i:i + n] += x[:n] * g
def stoss(r, d, lo, hi, schnell):   # Rauschstoß
    n = int(SR * d); x = filt(r.standard_normal(n + 400), 'band', [lo, hi])[400:] * np.exp(-np.arange(n) / SR * schnell); return x / (np.abs(x).max() + 1e-9)
def koerner(r, d, zahl, spanne, laut):   # einzelne Kieskörner aus echten Schritten, anfangs dicht
    a = np.zeros(int(SR * d))
    for _ in range(zahl):
        k = KIES[r.integers(10)]; n = int(SR * r.uniform(0.012, 0.05)); i = r.integers(0, max(1, len(k) - n)); s = k[i:i + n]; s = s / (np.abs(s).max() + 0.05) * np.exp(-np.linspace(0, 5, len(s))) * np.minimum(1, np.arange(len(s)) / 24); dazu(a, tiefer(s, r.uniform(0.7, 1.15)), min(d - 0.06, r.exponential(spanne)), r.lognormal(-0.7, 0.6) * laut)
    return a
def stahl(r, d, zahl=110, lo=130, hi=3600, dauer=0.085):   # schwerer Stahl auf Erde: dichtes Gemisch, tiefe Anteile etwas länger, nichts klingt nach
    t = np.arange(int(SR * d)) / SR; a = np.zeros(len(t))
    for f in np.exp(r.uniform(np.log(lo), np.log(hi), zahl)): a += np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * np.exp(-t / (dauer * r.uniform(0.5, 1.2) * (400 / f) ** 0.35)) * r.uniform(0.4, 1) * (300 / (300 + f)) ** 0.5
    return a / np.abs(a).max() * np.minimum(1, t * 1500)
def schaben(r, d, dichte):   # Stahl rutscht über den Boden
    a = np.zeros(int(SR * d))
    for _ in range(int(d * dichte)): f = r.uniform(220, 1500); dazu(a, stoss(r, r.uniform(0.006, 0.035), f * 0.6, f * 1.7, r.uniform(80, 220)), r.beta(1.2, 2.2) * d * 0.95, r.lognormal(-0.7, 0.6))
    return a / (np.percentile(np.abs(a), 99.7) + 1e-9)
def fertig(a, spitze, aus): e = int(SR * aus); a = a - a.mean(); a[-e:] *= np.linspace(1, 0, e) ** 1.5; return (a / np.abs(a).max() * spitze).astype(np.float32)
def turm(saat):
    r = np.random.default_rng(saat); a = np.zeros(int(SR * 3.4))
    for t, g in ((0.0, 1.0), (0.70, 0.5), (1.05, 0.26)):   # client/turmwurf.mjs HUEPF
        w = np.arange(int(SR * 0.6)) / SR; dazu(a, np.tanh(2.2 * np.sin(2 * np.pi * np.cumsum(30 + 42 * np.exp(-w * 16)) / SR) * np.exp(-w * 9)), t, 1.1 * g); dazu(a, stoss(r, 0.7, 38, 260, 9), t, 1.5 * g)   # Wucht im Boden
        dazu(a, stahl(r, 0.7), t, 1.05 * g); dazu(a, stahl(r, 0.4, 70, 200, 2600, 0.05), t + r.uniform(0.03, 0.07), 0.6 * g)   # Wanne und Rohr treffen kurz nacheinander auf
        for _ in range(3): dazu(a, filt(tiefer(PLATTE[r.integers(3)], r.uniform(0.38, 0.6)), 'low', 2400), t + r.uniform(0, 0.06), g * r.uniform(0.5, 0.8))
        dazu(a, schaben(r, 0.5, 170), t + 0.03, 0.42 * g)
        for _ in range(int(4 + 7 * g)): dazu(a, filt(tiefer(BLECH[r.integers(5)], r.uniform(0.45, 0.85)), 'low', 3200), t + 0.05 + r.exponential(0.14), g * r.uniform(0.12, 0.36))   # Kästen und Bleche am Turm
        dazu(a, koerner(r, 1.6, int(70 * g), 0.35, 0.3), t + 0.12, g)   # aufgeworfene Erde fällt zurück
    n = int(SR * 1.1); h = filt(r.standard_normal(n), 'band', [70, 2400]) * np.exp(-np.arange(n) / SR * 5); h /= np.sqrt((h ** 2).sum()); a = a + 0.26 * fftconvolve(a, h)[:len(a)]
    return fertig(np.tanh(1.4 * a / np.percentile(np.abs(a), 99.6)), 0.95, 0.5)
def helm(saat, g):   # g 0..1: Größe. Kurzes, stumpfes „Tock“, wie man es unter dem Helm hört, dann rieselt es ab
    r = np.random.default_rng(saat); a = np.zeros(int(SR * 0.42)); dazu(a, filt(tiefer(KLEIN[r.integers(5)], 0.72 - 0.14 * g), 'low', 2600), 0.002, 0.8); dazu(a, stoss(r, 0.09, 220, 1100, 70 - 22 * g), 0.002, 0.75); dazu(a, stoss(r, 0.02, 900, 4200, 260), 0.002, 0.4)
    if g > 0.4: dazu(a, filt(tiefer(DUMPF[r.integers(5)], 1.1), 'low', 900)[:int(SR * 0.16)], 0.002, 0.6 * g)
    dazu(a, koerner(r, 0.4, int(8 + 10 * g), 0.09, 0.2), 0.02, 1); return fertig(a, 0.95, 0.12)
def klumpen(saat, g, stein):   # Erde klatscht dumpf und zerfällt; Steinchen: trockener Schlag ohne Bass
    r = np.random.default_rng(saat); a = np.zeros(int(SR * (0.3 + 0.12 * g)))
    if stein: dazu(a, filt(tiefer(KLEIN[r.integers(5)], r.uniform(0.85, 1.05)), 'high', 350), 0.002, 0.45); dazu(a, stoss(r, 0.05, 500, 3600, 130), 0.002, 0.9); dazu(a, stoss(r, 0.03, 700, 4200, 200), r.uniform(0.06, 0.11), 0.35)
    else: dazu(a, filt(tiefer(DUMPF[r.integers(5)], 1.25 - 0.4 * g), 'low', 1500)[:int(SR * 0.2)], 0.002, 0.9); dazu(a, stoss(r, 0.13, 90, 700 - 250 * g, 45 - 15 * g), 0.002, 0.9)
    dazu(a, koerner(r, 0.28, int(14 + 16 * g), 0.05, 0.34), 0.008, 1); return fertig(a, 0.95, 0.12)
def regen(saat):
    r = np.random.default_rng(saat); D = 3.6; a = koerner(r, D, 620, 0.95, 0.42)
    for _ in range(130): g = r.random() ** 2.5; k = klumpen(r.integers(1 << 30), g, r.random() < 0.3); dazu(a, k, min(D - 0.3, 0.05 + r.exponential(0.85)), (0.12 + 0.6 * g) * r.uniform(0.6, 1))
    a = np.tanh(1.1 * a / np.percentile(np.abs(a), 99.7)) * np.minimum(1, np.arange(len(a)) / SR / 0.12); return fertig(a, 0.95, 0.7)
def einzeltoene(x):   # Anteil schmaler Spitzen an der Energie 200–6000 Hz
    n = max(len(x), SR); F = np.abs(np.fft.rfft(x, n)) ** 2; f = np.fft.rfftfreq(n, 1 / SR); m = (f > 200) & (f < 6000); L = np.log10(F[m] + 1e-12); sp = L - median_filter(L, 401) > 1.3; return 100 * F[m][sp].sum() / F[m].sum()
TEILE = {'turm_aufschlag_1': turm(11), 'turm_aufschlag_2': turm(23), **{f'dreck_helm_{i + 1}': helm(40 + i, g) for i, g in enumerate((0, 0.15, 0.3, 0.5, 0.75, 1))},
         **{f'dreck_klumpen_{i + 1}': klumpen(60 + i, g, s) for i, (g, s) in enumerate(((0, 0), (0.2, 0), (0.45, 0), (0.7, 0), (1, 0), (0, 1), (0.3, 1), (0.6, 1)))}, 'dreck_regen_1': regen(7), 'dreck_regen_2': regen(19)}
for n, x in TEILE.items(): p = ZIEL / f'{n}.ogg'; sf.write(p, x, SR, format='OGG', subtype='VORBIS'); print(f'{p.name:22s} {len(x) / SR:.2f} s {p.stat().st_size // 1024:3d} KB  Einzeltöne {einzeltoene(x):3.0f} %  RMS {20 * np.log10(np.sqrt((x ** 2).mean())):.0f} dB')
