// Erzeugte Ersatztöne (Rechnung ohne Web Audio): erklingen im Spiel, wenn einem Ton keine Datei zugeordnet ist bzw. diese noch lädt,
// und lassen sich in der Verwaltung → Ton anhören (als WAV, client/verwaltung_tonprobe.mjs). Keine fremden Tondateien.
const zufall = () => Math.random() * 2 - 1;
const puffer = (sr, dauer) => new Float32Array(Math.floor(sr * dauer));

// Schuss: Rauschen mit schneller Abklingkurve (je dunkler, desto tiefer gefiltert) + fallender Sinus; hall = Nachhall-Anteil
function schuss(sr, { dauer, rauschen, tief, hall }) {
  const d = puffer(sr, dauer); let tp = 0, ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, hu = Math.exp(-t / (dauer * 0.12)), nachhall = hall * Math.exp(-t / (dauer * 0.5)) * zufall() * 0.15;
    tp += (zufall() - tp) * 0.35;                         // einfacher Tiefpass
    ph += 2 * Math.PI * (tief * (0.35 + 0.65 * Math.exp(-t * 14))) / sr;
    d[i] = (tp * rauschen * hu + Math.sin(ph) * Math.exp(-t * 18) * 0.9 + nachhall) * 0.8;
  }
  return d;
}
function klick(sr, zeiten, laenge = 0.05, hoch = 0.5) {
  const d = puffer(sr, Math.max(...zeiten) + 0.15);
  for (const t0 of zeiten) for (let i = 0; i < sr * laenge; i++) { const k = Math.floor(t0 * sr) + i; if (k < d.length) d[k] += zufall() * Math.exp(-i / (sr * laenge * 0.18)) * hoch + Math.sin(i * 0.5) * Math.exp(-i / (sr * 0.006)) * 0.3; }
  return d;
}
// dumpfer Schlag: gefiltertes Rauschen + fallender Sinus; ab = Verzögerung in s (in den Puffer d gemischt)
function wumms(d, sr, { freq = 110, fall = 10, ab = 0, laut = 0.8, rauschen = 0.9, glatt = 0.12, schnell = 22 }) {
  let tp = 0, ph = 0;
  for (let i = Math.floor(ab * sr); i < d.length; i++) {
    const t = i / sr - ab; tp += (zufall() - tp) * glatt; ph += 2 * Math.PI * (freq * Math.exp(-t * fall)) / sr;
    d[i] += (tp * rauschen + Math.sin(ph) * laut) * Math.exp(-t * schnell) * Math.min(1, t * 600);
  }
  return d;
}
// Luftzug eines Hiebs: Rauschen durch ein Bandfilter, dessen Mitte von f0 nach f1 gleitet
function zug(sr, dauer, f0, f1, laut, guete = 1.2) {
  const d = puffer(sr, dauer); let tief = 0, band = 0;
  for (let i = 0; i < d.length; i++) {
    const u = i / d.length, f = 2 * Math.sin(Math.PI * Math.min(f0 * (f1 / f0) ** u, sr / 7) / sr);
    tief += f * band; const hoch = zufall() - tief - band / guete; band += f * hoch;
    d[i] = Math.max(-1, Math.min(1, band * Math.sin(Math.PI * u) ** 2 * laut));
  }
  return d;
}
// Hülse: zwei helle, kurz klingende Aufschläge
function huelse(sr) {
  const d = puffer(sr, 0.32);
  for (const [t0, f, a] of [[0, 4200, 0.5], [0.11, 5100, 0.28], [0.18, 4700, 0.14]]) {
    for (let i = Math.floor(t0 * sr); i < d.length; i++) { const t = i / sr - t0; d[i] += (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 1.53 * t)) * Math.exp(-t * 60) * a * 0.6; }
  }
  return d;
}
// Messerstich: scharfer Zischer + kurzer dumpfer Stoß
function stich(sr) { const d = puffer(sr, 0.2); d.set(zug(sr, 0.07, 2500, 5200, 0.5)); return wumms(d, sr, { freq: 190, fall: 14, ab: 0.035, laut: 0.55, rauschen: 1.4, glatt: 0.35, schnell: 34 }); }
// Schlägertreffer: Knacken + tiefer Schlag
function knueppel(sr) { const d = puffer(sr, 0.28); for (let i = 0; i < sr * 0.03; i++) d[i] = zufall() * Math.exp(-i / (sr * 0.004)) * 0.55; return wumms(d, sr, { freq: 150, fall: 12, laut: 0.8, rauschen: 0.8, glatt: 0.16, schnell: 20 }); }

// Zerbrechendes Glas: heller Knall, dann viele klirrende Splitter
function glasbruch(sr) {
  const d = puffer(sr, 0.7); let tp = 0;
  for (let i = 0; i < d.length; i++) { const t = i / sr, r = zufall(); tp += (r - tp) * 0.25; d[i] = (r - tp) * Math.exp(-t * 14) * 0.7; }
  for (let k = 0; k < 40; k++) {
    const ab = Math.floor((k < 8 ? Math.random() * 0.03 : Math.random() ** 1.6 * 0.5) * sr), f = 2500 + Math.random() * 4500, a = 0.28 * (1 - ab / d.length);
    for (let i = 0; i < sr * 0.06 && ab + i < d.length; i++) d[ab + i] += Math.sin(2 * Math.PI * f * i / sr) * Math.exp(-i / (sr * 0.012)) * a;
  }
  return d.map(v => Math.max(-1, Math.min(1, v)));
}
// Schlag gegen eine Scheibe: dumpfer Schlag mit kurzem Klirren
function scheibe(sr) {
  const d = wumms(puffer(sr, 0.22), sr, { freq: 130, fall: 8, laut: 0.7, rauschen: 0.9, glatt: 0.2, schnell: 28 });
  for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] += (Math.sin(2 * Math.PI * 1150 * t) + 0.6 * Math.sin(2 * Math.PI * 2730 * t)) * Math.exp(-t * 45) * 0.18; }
  return d;
}

// Schritt: dumpfer Tritt (thud) und/oder viele kleine Körner (Kies, Laub); glatt = Tiefpass (klein = dumpf)
function tritt(sr, { dauer = 0.12, thud = 0.9, freq = 70, schnell = 38, rauschen = 0.7, glatt = 0.18, koerner = 0, korn = 0.4 }) {
  const d = wumms(puffer(sr, dauer), sr, { freq, fall: 20, laut: thud, rauschen, glatt, schnell });
  for (let k = 0; k < koerner; k++) {
    const ab = Math.floor(Math.random() * sr * dauer * 0.6), a = korn * (0.4 + Math.random() * 0.6); let tp = 0;
    for (let i = 0; i < sr * 0.012 && ab + i < d.length; i++) { tp += (zufall() - tp) * Math.min(1, glatt * 2.5); d[ab + i] += tp * a * Math.exp(-i / (sr * 0.003)); }
  }
  return d;
}

// Ton-Id (gemeinsam/toene.mjs) → Float32Array mit Abtastrate sr
// Ruf „Hilfe!“: gepresster Vokal – Grundton steigt (≈ 380 → 560 Hz) und fällt wieder, Vibrato, Obertöne, zwei Silben (Hil-fe)
function ruf(sr) {
  const d = puffer(sr, 0.9); let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, silbe = t < 0.42 ? t / 0.42 : (t - 0.45) / 0.45, huell = t < 0.42 ? Math.sin(Math.PI * silbe) : t > 0.45 ? 0.8 * Math.sin(Math.PI * Math.min(1, silbe)) : 0;
    const f = (t < 0.42 ? 380 + 180 * silbe : 520 - 120 * silbe) * (1 + 0.025 * Math.sin(2 * Math.PI * 6 * t));
    ph += 2 * Math.PI * f / sr;
    d[i] = (Math.sin(ph) * 0.5 + Math.sin(2 * ph) * 0.3 + Math.sin(3 * ph) * 0.18 + zufall() * 0.06) * Math.max(0, huell) * 0.7;
  }
  return d;
}
// Armbrust: kurzer Schlag der Sehne (gezupfter tiefer Ton, rasch verklingend) und das Zischen des Bolzens
function sehne(sr) {
  const d = puffer(sr, 0.28); let tp = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr; tp += (zufall() - tp) * 0.35;
    d[i] = (Math.sin(2 * Math.PI * 140 * t) * 0.6 + Math.sin(2 * Math.PI * 283 * t) * 0.25) * Math.exp(-t * 28) + tp * 0.5 * Math.exp(-t * 60) + tp * 0.12 * Math.sin(Math.PI * Math.min(1, t / 0.25));
  }
  return d;
}
// 14.12. Geschossknall („Crack“) einer nah vorbeifliegenden Überschallkugel: kurze N-Welle (Überdruck → Unterdruck, ~0,5 ms), Bodenecho 2,5 ms später,
// danach ein kurzes, helles Zischen/Klirren (Verwirbelung), insgesamt ~60 ms – peitschenartig, ganz anders als der dumpfe Mündungsknall
function geschossknall(sr) {
  const d = puffer(sr, 0.07), n = Math.max(4, Math.round(sr * 0.0005));
  const nwelle = (ab, laut) => { for (let i = 0; i < n; i++) { const k = ab + i; if (k < d.length) d[k] += laut * (1 - 2 * i / n); } };
  nwelle(Math.round(sr * 0.001), 1); nwelle(Math.round(sr * 0.0035), 0.45);
  let hp = 0, alt = 0;
  for (let i = 0; i < d.length; i++) { const t = i / sr, r = zufall(); hp = 0.6 * (hp + r - alt); alt = r; d[i] += hp * 0.5 * Math.exp(-t * 90) * Math.min(1, t * 2000); }
  return d;
}
// 16.12. Dreckregen nach einem Einschlag (client/truemmerregen.mjs): viele kurze dumpfe Aufschläge, anfangs dicht, dann einzeln – kleine Krümel hell, dicke Klumpen tief
function erdregen(sr) {
  const dauer = 3.4, d = puffer(sr, dauer);
  for (let k = 0; k < 420; k++) {
    const ab = Math.floor(Math.min(0.97, 0.02 + Math.random() ** 1.7 * 0.9 + Math.random() * 0.05) * (dauer - 0.15) * sr), g = Math.random() ** 3, l = Math.floor((0.012 + 0.07 * g) * sr), glatt = 0.5 - 0.42 * g, laut = (0.1 + 0.75 * g) * (0.6 + 0.4 * Math.random()); let tp = 0, ph = 0;
    for (let i = 0; i < l && ab + i < d.length; i++) { const h = Math.exp(-5 * i / l) * Math.min(1, i / (sr * 0.0008)); tp += (zufall() - tp) * glatt; ph += 2 * Math.PI * (170 - 90 * g) / sr; d[ab + i] += (tp * 1.3 + Math.sin(ph) * g * 0.7) * h * laut; }
  }
  for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * 1.2) * Math.min(1, i / (sr * 0.15)) * Math.min(1, (d.length - i) / (sr * 0.3));
  return d;
}
// Klumpen auf dem Helm, wie man ihn darunter hört: kurzes stumpfes „Tock“, danach rieseln Krümel ab. 26.12. nur noch Rauschen durch breite, stark gedämpfte Filter (vorher drei Sinustöne: Glockenspiel)
function helmTreffer(sr) {
  const d = puffer(sr, 0.42), zug = [[330, 0.55], [720, 0.35], [1350, 0.2]].map(([hz, a]) => ({ w: 2 * Math.sin(Math.PI * hz / sr), a, t: 0, b: 0 }));   // Zustandsfilter, Güte ≈ 1,6: kein Nachklingen
  for (let i = 0; i < d.length; i++) { const t = i / sr, e = zufall() * Math.exp(-t * 75) * Math.min(1, t * 3000); let v = 0; for (const z of zug) { z.t += z.w * z.b; z.b += z.w * (e - z.t - 0.62 * z.b); v += z.b * z.a; } d[i] = v * 2.2 + e * 0.12; }
  for (let k = 0; k < 9; k++) { const ab = Math.floor((0.05 + Math.random() * 0.28) * sr), a = 0.08 + 0.12 * Math.random(); let tp = 0; for (let i = 0; i < sr * 0.02 && ab + i < d.length; i++) { tp += (zufall() - tp) * 0.4; d[ab + i] += tp * Math.exp(-i / (sr * 0.004)) * a; } }
  return d;
}
// Hörprobe des erzeugten Motors in der Verwaltung (im Spiel rechnet ihn client/fahrklang.mjs laufend): Sägezahn und Rechteck, gedämpft, dazu das Nageln des Diesels
function motorProbe(sr, hz, zuend, laut = 0.5) {
  const d = puffer(sr, 1.6); let y = 0, r = 0;
  for (let i = 0; i < d.length; i++) { const t = i / sr, z = (t * zuend) % 1; r += (zufall() - r) * 0.12; y += (((t * hz) % 1) * 2 - 1 + ((t * hz * 0.5) % 1 < 0.5 ? 0.8 : -0.8) - y) * 0.045; d[i] = (y * 0.5 + (zuend ? r * 2.2 * Math.exp(-z * 7) : 0)) * laut * Math.min(1, t * 20, (1.6 - t) * 20); }
  return d;
}
function rotorProbe(sr) { const d = puffer(sr, 1.8); let r = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; r += (zufall() - r) * 0.045; d[i] = r * 2.6 * (0.55 + 0.45 * Math.sin(2 * Math.PI * 5.2 * t)) * Math.min(1, t * 10, (1.8 - t) * 10); } return d; }
export const ERSATZ = {
  motorSchwer: sr => motorProbe(sr, 30, 26), motorLeicht: sr => motorProbe(sr, 34, 28), motorLkw: sr => motorProbe(sr, 36, 31), motorPkw: sr => motorProbe(sr, 46, 0, 0.35), rotor: rotorProbe,
  erdregen, helmTreffer,
  erdklumpen: sr => tritt(sr, { dauer: 0.24, thud: 0.9, freq: 78, glatt: 0.13, rauschen: 1.3, schnell: 26, koerner: 9, korn: 0.35 }),
  geschossknall,
  schussArmbrust: sehne,
  schussPistole: sr => schuss(sr, { dauer: 0.35, rauschen: 1.0, tief: 130, hall: 0.4 }),
  schussGewehr: sr => schuss(sr, { dauer: 0.6, rauschen: 1.0, tief: 90, hall: 0.8 }),
  // 18.12. Einzelschüsse: Rückfall, solange die Dateien laden – kurzer Knall (Kopf, eigener Schuss) und leiser Nachhall
  ...Object.fromEntries(['G95', 'Mg3', 'Mg5', 'Ak', 'Pkm', 'G22', 'G28'].flatMap(k => [['schuss' + k, sr => schuss(sr, { dauer: 0.16, rauschen: 1.0, tief: 90, hall: 0.2 })], ['schuss' + k + 'Ego', sr => schuss(sr, { dauer: 0.16, rauschen: 1.0, tief: 90, hall: 0.2 })],
    ['schuss' + k + 'Hall', sr => schuss(sr, { dauer: 0.9, rauschen: 0.5, tief: 70, hall: 1 }).map((v, i) => v * Math.min(1, i / (0.03 * sr)) * 0.6)]])),
  schussSchrot: sr => schuss(sr, { dauer: 0.7, rauschen: 1.2, tief: 70, hall: 0.9 }),
  nachladen: sr => klick(sr, [0.05, 0.55, 1.1, 1.65, 2.2, 3.2], 0.07, 0.5),
  leer: sr => klick(sr, [0], 0.05, 0.6),
  huelse,
  treffer: sr => wumms(puffer(sr, 0.18), sr, {}),
  hiebFaust: sr => zug(sr, 0.18, 900, 400, 0.45),
  hiebMesser: sr => zug(sr, 0.15, 2600, 5000, 0.3, 1.6),
  hiebSchlaeger: sr => zug(sr, 0.26, 600, 240, 0.65),
  trefferFaust: sr => wumms(puffer(sr, 0.2), sr, { freq: 110, fall: 6, laut: 0.75, rauschen: 1.1, glatt: 0.1, schnell: 24 }),
  trefferMesser: stich,
  trefferSchlaeger: knueppel,
  schrittAsphalt: sr => tritt(sr, {}),
  schrittBeton: sr => tritt(sr, { freq: 110, glatt: 0.4, rauschen: 0.8, schnell: 50 }),
  schrittSchotter: sr => tritt(sr, { dauer: 0.18, thud: 0.25, glatt: 0.35, rauschen: 0.3, schnell: 30, koerner: 22, korn: 0.7 }),
  schrittGras: sr => tritt(sr, { dauer: 0.16, thud: 0.3, glatt: 0.08, rauschen: 1.3, schnell: 28 }),
  schrittWald: sr => tritt(sr, { dauer: 0.2, thud: 0.55, freq: 60, glatt: 0.1, rauschen: 0.8, schnell: 24, koerner: 8, korn: 0.5 }),
  schrittSchlamm: sr => tritt(sr, { dauer: 0.24, thud: 0.5, freq: 80, glatt: 0.06, rauschen: 0.9, schnell: 18 }),   // 20.12.
  schrittWasser: sr => tritt(sr, { dauer: 0.22, thud: 0.2, glatt: 0.05, rauschen: 1.4, schnell: 20 }),
  schrittHolz: sr => tritt(sr, { dauer: 0.16, thud: 1, freq: 150, glatt: 0.2, rauschen: 0.35, schnell: 30 }),
  kanone: sr => schuss(sr, { dauer: 1.6, rauschen: 1.5, tief: 42, hall: 1.5 }),      // Turmwaffen (0.16.0), wenn die Dateien fehlen
  einschlag: sr => schuss(sr, { dauer: 1.3, rauschen: 1.6, tief: 55, hall: 1.3 }),
  bordkanone: sr => schuss(sr, { dauer: 0.5, rauschen: 1.2, tief: 75, hall: 0.8 }),
  unfall: sr => schuss(sr, { dauer: 0.5, rauschen: 1.8, tief: 160, hall: 0.3 }),
  scheibeSchlag: scheibe,                                // Zombies an den Fahrzeugscheiben (0.31.0)
  scheibeBruch: glasbruch,
  hilferuf: ruf,   // 0.40.0
  tuerSchlag: knueppel, brettSchlag: knueppel, holzBruch: sr => schuss(sr, { dauer: 0.5, rauschen: 1.8, tief: 160, hall: 0.3 }), fensterBruch: glasbruch, annageln: knueppel,   // Türen/Barrikaden (0.39.1), wenn die Dateien fehlen
};

// Mono-WAV (16 Bit) für die Hörprobe
export function wav(daten, sr) {
  const b = new Uint8Array(44 + daten.length * 2), v = new DataView(b.buffer), text = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  text(0, 'RIFF'); v.setUint32(4, 36 + daten.length * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, daten.length * 2, true);
  for (let i = 0; i < daten.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, daten[i])) * 32767, true);
  return b;
}
