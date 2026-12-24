// 21.12. Bäume und Stämme unter Fahrzeugen: Geräusch und Ruckeln (Gregor: „Geräusche, wenn ein Baum umgefahren wird … bei größeren Bäumen soll es ruckeln“).
// Der Hauptton passt zum Bild: Bruch in dem Augenblick, in dem der Baum kippt, Aufschlag, wenn der Stamm liegt (client/pflanzen.mjs landung) –
// darum zwei Dateien je Baum, beide beginnen mit ihrem lautesten Teil. Gerufen von client/zerstoerung.mjs; Bremse und Schaden rechnet der Server (gemeinsam/baumstoss.mjs).
import { baumStufe, BAUM_STOSS } from '../gemeinsam/baumstoss.mjs';
import { FAHRZEUGE, FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';

const TON = ['baumDuenn', 'baumMittel', 'baumGross'], AUF = [null, 'baumMittelAuf', 'baumGrossAuf'];
const WANNE = [0.006, 0.02, 0.045], KAMERA = [0, 0.008, 0.022];   // rad je Stufe
const DICHT_MS = 150, DICHT_N = 4;                             // höchstens so viele Baumtöne auf einmal (Artillerie im Wald)
const K_AB = 5, K_HZ = [21, 27, 16];
export class BaumStoss {
  // k: { ton: () => Ton, fahrK: () => FahrKlient, kollision, gelaende }
  constructor(k) { Object.assign(this, k); this.zeit = new Map(); this.starts = []; this.kam = null; this.nr = 0; }
  spiele(id, x, z, hoehe, laut, tonhoehe, nr) {
    const t = performance.now(); this.starts = this.starts.filter(s => t - s < DICHT_MS); if (this.starts.length >= DICHT_N) return false;
    this.starts.push(t); return this.ton()?.spiele(id, [x, this.gelaende.terrainAn(x, z) + hoehe, z], laut, tonhoehe, { nr });
  }
  // der Baum k beginnt zu kippen
  faellt(k) {
    const b = this.kollision.baeume[k], r = this.kollision.baumR[k], hasel = !!this.kollision.baumHasel?.[k], s = hasel ? 0 : baumStufe(r), nr = this.nr++ % 2;
    this.zeit.set(k, { t: performance.now(), s, nr, hasel }); if (this.zeit.size > 300) this.zeit.delete(this.zeit.keys().next().value);
    this.spiele(TON[s], b[0], b[1], 0.8, hasel ? 0.7 : 1, tonhoehe(s, r), nr); this.ruckeln(b[0], b[1], s);
  }
  // … und liegt jetzt (b: Baum aus client/pflanzen.mjs, Index i)
  aufschlag(b) {
    const z = this.zeit.get(b.i); if (!z || !AUF[z.s]) return;
    const q = this.kollision.staemme?.find(s => s.k === b.i), x = q ? (q.x0 + q.x1) / 2 : b.x, y = q ? (q.z0 + q.z1) / 2 : b.z;
    this.spiele(AUF[z.s], x, y, 0.3, 1, tonhoehe(z.s, this.kollision.baumR[b.i]), z.nr);
  }
  // liegender Baum k wird überrollt; der eben umgefahrene kracht nicht gleich noch einmal
  stamm(k) {
    const z = this.zeit.get(k); if (this.kollision.baumHasel?.[k] || (z && performance.now() - z.t < BAUM_STOSS.frisch * 1000)) return;
    const q = this.kollision.staemme?.find(s => s.k === k), b = this.kollision.baeume[k]; this.rollt(q ? (q.x0 + q.x1) / 2 : b[0], q ? (q.z0 + q.z1) / 2 : b[1], q ? q.L / 2 : 2, this.kollision.baumR[k]);
  }
  // Stamm des Baumverhaus [x, z, w, l, d] (client/sperren.mjs)
  verhau(v) { if (v) this.rollt(v[0], v[1], v[3] / 2, v[4] / 2); }
  rollt(x, z, reich, r) {
    const f = this.panzerBei(x, z, reich), s = Math.min(1, baumStufe(r));
    this.spiele('stammBruch', f?.x ?? x, f?.z ?? z, 0.3, s ? 1 : 0.6, tonhoehe(1, r)); if (f) this.stossen(f, s);
  }
  panzerBei(x, z, reich = 0) {   // Kettenfahrzeug in Fahrt, das gerade dort ist
    let best = null, bd = Infinity;
    for (const f of this.fahrK()?.liste ?? []) {
      if (FAHRKLASSE[f.art] !== 'panzer' && !FAHRZEUGE[f.art]?.kl || Math.abs(f.v) < 0.5) continue;
      const d = Math.hypot(f.x - x, f.z - z); if (d < FAHRZEUGE[f.art].l / 2 + 2 + reich && d < bd) { bd = d; best = f; }
    }
    return best;
  }
  ruckeln(x, z, s) { const f = this.panzerBei(x, z); if (f) this.stossen(f, s); }
  stossen(f, s) {
    const k = this.fahrK(), voll = 0.5 + 0.5 * Math.min(1, Math.abs(f.v) / 10);   // schnell ruckelt mehr
    k.dar.stoss(f.k, WANNE[s] * voll); if (k.fahr.eigen?.k === f.k && KAMERA[s]) this.kam = { a: KAMERA[s] * voll, t0: performance.now(), p: Math.random() * 6 };
  }
  // Versatz der Kamera im eigenen Panzer (rad) oder null
  kamera() {
    if (!this.kam) return null; const t = (performance.now() - this.kam.t0) / 1000, a = this.kam.a * Math.exp(-t * K_AB), p = this.kam.p;
    if (a < 2e-4) { this.kam = null; return null; }
    return { nick: a * Math.sin(t * K_HZ[0] + p), gier: a * 0.4 * Math.sin(t * K_HZ[1] + p * 2), roll: a * 0.7 * Math.sin(t * K_HZ[2] + p * 3) };
  }
}
// dicker = tiefer, dazu etwas Zufall
function tonhoehe(s, r) { const q = [0.08, 0.22, 0.38][s]; return Math.max(0.85, Math.min(1.15, 1 - (r - q) * 0.6)) * (0.97 + Math.random() * 0.06); }
