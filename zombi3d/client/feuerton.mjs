// 0.98.3 Feuergeräusch brennender Häuser (Gregor 6.12.): „Campfire“ von SaschaRettberg (freesound.org/s/661388, CC0) als Schleife.
// Die Aufnahme wird beim ersten Gebrauch zur nahtlosen Schleife gebaut (Anfang und Ende überblendet, einheitlicher Pegel); jedes der (höchstens) 3 nächsten
// brennenden Häuser bekommt eine eigene Schleife mit Richtung (Ton.richtKnoten), Lautstärke nach Abstand (hörbar bis FEUER_TON.weit m) und Größe des Brandes.
import { FEUER_DATEI } from '../gemeinsam/toene.mjs';

export const FEUER_TON = Object.freeze({ weit: 55, max: 3, ueber: 1.5, pegel: 0.9, ziel: 0.12 });   // m Hörweite, gleichzeitige Schleifen, s Überblendung, Höchstpegel, Ziel-Effektivwert
// Lautstärke eines Brandes: Abstand d (m), Größe 0..1 (brennende Fenster / Höchstzahl), Restfeuer 0..1 – quadratisch ausgeblendet, 0 jenseits der Hörweite
export function feuerPegel(d, groesse = 1, rest = 1) { const a = Math.max(0, 1 - d / FEUER_TON.weit); return a * a * (0.35 + 0.65 * Math.max(0, Math.min(1, groesse))) * Math.max(0, Math.min(1, rest)); }
// Schleifenpuffer: Mono, Ende läuft in den Anfang über (gleiche Leistung), auf Ziel-Effektivwert gebracht
export function schleifeBauen(kan, rate, ueber = FEUER_TON.ueber) {
  const n = kan[0].length, f = Math.min(Math.round(ueber * rate), Math.floor(n / 3)), m = n - f, aus = new Float32Array(m);
  const mono = i => { let s = 0; for (const k of kan) s += k[i]; return s / kan.length; };
  for (let i = 0; i < m; i++) {
    if (i < f) { const w = i / f; aus[i] = mono(i) * Math.sin(w * Math.PI / 2) + mono(m + i) * Math.cos(w * Math.PI / 2); } else aus[i] = mono(i);
  }
  let q = 0; for (let i = 0; i < m; i++) q += aus[i] * aus[i]; const rms = Math.sqrt(q / m) || 1, g = FEUER_TON.ziel / rms;
  let sp = 0; for (let i = 0; i < m; i++) { aus[i] *= g; sp = Math.max(sp, Math.abs(aus[i])); } if (sp > 0.95) for (let i = 0; i < m; i++) aus[i] *= 0.95 / sp;
  return aus;
}

export class FeuerTon {
  constructor(ton) { this.ton = ton; this.puffer = null; this.laedt = false; this.liste = new Map(); this.uhr = 0; }
  bauen() {
    if (this.puffer || this.laedt) return;
    this.laedt = true;
    this.ton.laden(FEUER_DATEI).then(buf => {
      if (!(buf instanceof AudioBuffer)) return;
      const kan = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), d = schleifeBauen(kan, buf.sampleRate), b = this.ton.listener.context.createBuffer(1, d.length, buf.sampleRate);
      b.copyToChannel(d, 0); this.puffer = b;
    }, () => {});
  }
  // jedes Bild: hoerer { x, z }, haeuser = Grossfeuer.haeuser (Map k → { x, y0, z, brennt, dauer, alter })
  schritt(dt, hoerer, haeuser) {
    if (!this.ton.bereit || !haeuser) return;
    if ((this.uhr -= dt) > 0) return;
    this.uhr = 0.2;
    const nah = [];
    for (const q of haeuser.values()) { const d = Math.hypot(q.x - hoerer.x, q.z - hoerer.z), p = feuerPegel(d, (q.brennt?.length ?? 1) / 7, Math.max(0, Math.min(1, (q.dauer - q.alter) / 30))); if (p > 0.004) nah.push({ q, d, p }); }
    nah.sort((a, b) => a.d - b.d); nah.length = Math.min(nah.length, FEUER_TON.max);
    if (nah.length) this.bauen();
    const soll = new Set(nah.map(e => e.q.k));
    for (const [k, s] of [...this.liste]) if (!soll.has(k)) { s.stopp(); this.liste.delete(k); }
    if (!this.puffer) return;
    const gruppe = this.ton.gruppen?.umgebung ?? 1;
    for (const e of nah) {
      let s = this.liste.get(e.q.k);
      if (!s) { s = this.starten(); this.liste.set(e.q.k, s); }
      s.setzen(e.q, e.p * FEUER_TON.pegel * gruppe);
    }
  }
  starten() {
    const ctx = this.ton.listener.context, q = ctx.createBufferSource(), g = ctx.createGain(), k = this.ton.richtKnoten();
    q.buffer = this.puffer; q.loop = true; q.loopStart = 0; q.loopEnd = this.puffer.duration; q.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = 0; q.connect(g); g.connect(k.ein); q.start(0, Math.random() * this.puffer.duration);
    return {
      setzen: (h, v) => { g.gain.setTargetAtTime(v, ctx.currentTime, 0.3); k.setzen([h.x, (h.y0 ?? 0) + 2, h.z], 0.85); },
      stopp: () => { try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.2); setTimeout(() => { try { q.stop(); q.disconnect(); g.disconnect(); k.trennen(); } catch { /* schon zu */ } }, 800); } catch { /* egal */ } },
    };
  }
}
