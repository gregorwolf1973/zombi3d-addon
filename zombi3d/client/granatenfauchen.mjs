// 19.12. Gregor: „Das Pfeifen der Artilleriegranaten ist zu fröhlich, es sollte ein kratziger, fauchender Ton sein.“
// Statt Sinuston: Rauschen durch einen fallenden Bandpass (Fauchen), darunter ein rauer Sägezahn, beides zerhackt (Flattern) und
// angezerrt (Kratzen). Wird lauter, bis die Granate einschlägt. Genutzt von client/anflug.mjs (Artillerie im Spiel) und client/stationui.mjs (Brandls Vorführung).
let rauschBuf = null;
function rauschen(C) {
  if (rauschBuf?.sampleRate === C.sampleRate) return rauschBuf;
  const n = C.sampleRate * 2, b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0);
  let braun = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1; braun = 0.97 * braun + 0.03 * w;
    d[i] = w * 0.55 + braun * 2.2 + (Math.random() < 0.003 ? (Math.random() * 2 - 1) * 2.5 : 0);   // weiß + tief + einzelne Knackser
  }
  return (rauschBuf = b);
}
let kurve = null;
function verzerrung() {
  if (kurve) return kurve;
  kurve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; kurve[i] = Math.tanh(3.2 * x); }
  return kurve;
}
// C = AudioContext, ziel = Ausgang, t = Start, s = Dauer bis zum Einschlag, laut = Spitzenpegel kurz vor dem Einschlag
export function fauchen(C, ziel, t, s, laut) {
  const q = C.createBufferSource(); q.buffer = rauschen(C); q.loop = true;
  const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.8;
  bp.frequency.setValueAtTime(2600, t); bp.frequency.exponentialRampToValueAtTime(420, t + s);
  const tief = C.createBiquadFilter(); tief.type = 'lowpass'; tief.frequency.value = 5200;
  const o = C.createOscillator(); o.type = 'sawtooth'; o.detune.value = (Math.random() - 0.5) * 80;
  o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(150, t + s);
  const og = C.createGain(); og.gain.value = 0.1;
  const mod = C.createGain(); mod.gain.value = 0.6;   // Flattern: der Pegel wird 30–60-mal je Sekunde zerhackt
  const lfo = C.createOscillator(); lfo.type = 'square'; lfo.frequency.setValueAtTime(30, t); lfo.frequency.linearRampToValueAtTime(58, t + s);
  const lg = C.createGain(); lg.gain.value = 0.3; lfo.connect(lg).connect(mod.gain);
  const ws = C.createWaveShaper(); ws.curve = verzerrung();
  const g = C.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut * 0.35, t + s * 0.45); g.gain.exponentialRampToValueAtTime(laut, t + s * 0.92); g.gain.exponentialRampToValueAtTime(0.0001, t + s + 0.04);
  q.connect(bp).connect(mod); o.connect(og).connect(mod); mod.connect(ws).connect(tief).connect(g).connect(ziel);
  for (const n of [q, o, lfo]) { n.start(t); n.stop(t + s + 0.08); }
}
