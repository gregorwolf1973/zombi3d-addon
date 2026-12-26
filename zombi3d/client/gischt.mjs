// 26.12. Gregor („… Gischt usw.“): Spritzer, wo die Dünung gegen Kaimauer, Mole oder Rumpf schlägt – nur in der Nähe des Betrachters und nur, wenn dort gerade ein Wellenberg ankommt
// (client/meer.mjs duenung, dieselbe Welle wie im Bild). Schaumsäume und -kronen zeichnet das Wasser selbst.
import { duenung } from './meer.mjs';
import { DRECK_FARBEN } from './effekte.mjs';
import { FEGEN } from './schnee.mjs';

const NAH = 60, SCHRITT = 3, RATE = 5;   // m um den Betrachter, m zwischen zwei Stellen, Versuche je s (gut die Hälfte fällt ins Wellental und bleibt aus)
export class Gischt {
  // wand: Ergebnis von wandFeld (client/meer.mjs) oder null; schiff: { x, z, w }; laeuft(): liegt das Schiff noch da?
  constructor({ wand, meer, schiff = null, effekte, laeuft = () => true, sparsam = false }) {
    Object.assign(this, { meer, effekte, laeuft }); this.rate = sparsam ? RATE * 0.3 : RATE; this.orte = []; this.nah = []; this.rest = 0; this.t = 0;
    for (const s of wand?.stuecke ?? []) for (let l = SCHRITT / 2; l < s.L; l += SCHRITT) { const x = s.a[0] + s.ux * l, z = s.a[1] + s.uz * l, n = [s.uz, -s.ux], v = s.seite(x + n[0] * 0.5, z + n[1] * 0.5) > 0 ? 1 : -1; this.orte.push([x + n[0] * v * 0.25, z + n[1] * v * 0.25, n[0] * v, n[1] * v, false]); }
    if (schiff) { const c = Math.cos(schiff.w), n = Math.sin(schiff.w); for (let u = -50; u <= 54; u += SCHRITT) for (const q of [-1, 1]) { const b = (9.75 - 0.215 * Math.max(u - 22, 0) - 0.33 * Math.max(-30 - u, 0)) * q; this.orte.push([schiff.x + u * n + b * c, schiff.z + u * c - b * n, c * q, -n * q, true]); } }
  }
  // x, z: Betrachter; zeit: s wie im Wasser (performance.now() / 1000)
  aktualisieren(dt, x, z, zeit) {
    if (!this.orte.length) return 0; if ((this.t -= dt) <= 0) { this.t = 1; this.nah = this.orte.filter(o => Math.abs(o[0] - x) < NAH && Math.abs(o[1] - z) < NAH); }
    if (!this.nah.length) { this.rest = 0; return 0; } const sturm = FEGEN.value.z; this.rest = Math.min(3, this.rest + dt * this.rate * (1 + 1.5 * sturm) * Math.min(1, this.nah.length / 25)); let n = 0;
    while (this.rest >= 1) { this.rest--; const o = this.nah[Math.floor(Math.random() * this.nah.length)]; if (o[4] && !this.laeuft()) continue; const h = duenung(o[0], o[1], zeit); if (h < 0.03) continue; this.spritzen(o, h, Math.min(1, h / 0.18) * (0.7 + 0.5 * Math.random()) * (1 + 0.5 * sturm)); n++; }
    return n;
  }
  spritzen([x, z, nx, nz], h, k) {
    const D = this.effekte?.dreck; if (!D) return; const p = [x, this.meer + h, z], o = { dir: [nx * 0.35, 1, nz * 0.35], boden: this.meer - 0.3 };
    D.wurf(p, Math.round(6 + 12 * k), 'tropfen', { ...o, streu: 0.42, v0: 1.6 + 2.2 * k, gr: 0.014, farben: DRECK_FARBEN.wasser, leben: 0.9, deck: 0.8, um: 0.5 });
    D.wurf(p, k > 0.6 ? 3 : 2, 'schleier', { ...o, streu: 0.5, v0: 1 + 1.6 * k, gr: 0.22 + 0.16 * k, farben: DRECK_FARBEN.gischt, leben: 0.9, deck: 0.38, um: 0.5 });
  }
}
