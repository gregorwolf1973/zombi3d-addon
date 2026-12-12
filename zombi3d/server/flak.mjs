// 0.89.0 Skyranger 30: Flugabwehr der Bundeswehr (nur Krieg). Jeder aufgestellte, heile Skyranger sucht feindliche Drohnen in FLAK.weit m:
// Aufklärer der Seite N (server/aufklaerung.mjs) und FPV-Drohnen der N-Spieler (server/drohne.mjs). Turm und Rohr richten sich aus (server/fahren.mjs: f.flak
// mit f.turmZiel/f.rohrZiel), dann Feuerstöße mit Leuchtspur ('kn' wie die Bordkanone, Einschlag „Luft“). Je Schuss trifft er mit FLAK.p,
// weiter weg und gegen schnelle FPV-Drohnen seltener. Sitzt jemand im Skyranger, schießt er nicht von selbst (dann bedient der Schütze die Kanone).
import { funkSenden } from './funksenden.mjs';
import { TURM, FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { muendung, zielWinkel, WAFFEN_TURM } from '../gemeinsam/kanone.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { DROHNE } from '../gemeinsam/drohne.mjs';

export const FLAK = Object.freeze({
  art: 'skyranger', seite: SEITE.BW,
  weit: 900, such: 0.5, takt: 0.08, stoss: 10, pause: [1.0, 1.8],   // m Reichweite, s zwischen den Zielsuchen, s zwischen zwei Schüssen, Schuss je Stoß, s Pause
  zielen: 0.05, zielenRohr: 0.06,                                     // rad: so genau muss Turm und Rohr stehen, ehe er feuert
  p: 0.13, fern: 0.6, schnell: 0.5, streu: 6,                        // Trefferchance je Schuss (0.96.0 Airburst-Munition: 0,09 → 0,13), Abzug am Rand der Reichweite, Abzug bei voller FPV-Geschwindigkeit, m daneben (Fehlschuss)
});
const zuCm = v => Math.round(v * 100), norm = w => Math.atan2(Math.sin(w), Math.cos(w));

export class FlakSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { this.stand = new Map(); this.abschuesse = 0; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  boden(x, z) { return this.raum.welt.gelaende.terrainAn(x, z); }
  // feindliche Drohnen (aus Sicht der Seite `seite`) mit aktueller Lage
  drohnen(seite) {
    const r = this.raum, aus = [];
    for (const q of r.aufklaerung?.liste ?? []) if (!q.faellt && q.seite !== seite) aus.push({ art: 'aufkl', q, x: q.x, y: q.y, z: q.z, v: 0 });
    for (const [sid, l] of r.lauf) if (l.drohne && (l.seite ?? SEITE.BW) !== seite) aus.push({ art: 'fpv', sid, x: l.drohne.x, y: l.drohne.y, z: l.drohne.z, v: l.drohne.v ?? 0 });
    if (seite !== SEITE.N) for (const q of r.drohnen?.ki.fliegend() ?? []) aus.push({ art: 'fpv', sid: q.sid, x: q.d.x, y: q.d.y, z: q.d.z, v: q.d.v });
    return aus;
  }
  // dasselbe Ziel neu nachschlagen (es fliegt weiter oder ist weg)
  aktuell(z, seite) { return this.drohnen(seite).find(d => (d.art === 'aufkl' ? d.q === z.q : d.sid === z.sid)) ?? null; }
  sieht(f, y0, d) {
    const k = this.raum.welt.kollision, a = [f.x, y0 + FAHRZEUGE[f.art].h + 0.3, f.z];   // knapp über dem eigenen Fahrzeug (sein Kasten deckt sonst die Sicht)
    return Math.hypot(d.x - f.x, d.y - y0, d.z - f.z) <= FLAK.weit && k.durchsicht({ x: a[0], y: a[1], z: a[2] }, { x: d.x, y: d.y, z: d.z }, (x, z) => this.boden(x, z));
  }
  schritt(dt) {
    if (!this.krieg) return;
    const r = this.raum;
    for (const f of r.fahr.liste) {
      if (f.art !== FLAK.art || f.platt || f.x > 1e5 || f.kolonne || f.flakAus) continue;   // flakAus: Auftrag „Drohnenschwarm“, da muss jemand ans Geschütz
      const s = this.stand.get(f.k) ?? { ziel: null, suchT: 0, lade: 0, stoss: FLAK.stoss }; this.stand.set(f.k, s);
      if (f.insassen?.length) { f.flak = false; s.ziel = null; continue; }   // besetzt: der Schütze bedient die Kanone
      const y0 = this.boden(f.x, f.z);
      if (s.ziel) s.ziel = this.aktuell(s.ziel, FLAK.seite);
      if (s.ziel && !this.sieht(f, y0, s.ziel)) s.ziel = null;
      if (!s.ziel && (s.suchT -= dt) <= 0) {
        s.suchT = FLAK.such;
        let bd = Infinity;
        for (const d of this.drohnen(FLAK.seite)) { const w = Math.hypot(d.x - f.x, d.y - y0, d.z - f.z); if (w < bd && this.sieht(f, y0, d)) { bd = w; s.ziel = d; } }
      }
      if (!s.ziel) { if (f.flak) { f.flak = false; f.turmZiel = null; f.rohrZiel = null; } continue; }
      const zw = zielWinkel(f, y0, [s.ziel.x, s.ziel.y, s.ziel.z]);
      f.flak = true; f.turmZiel = zw.turm; f.rohrZiel = zw.rohr;
      if ((s.lade -= dt) > 0 || Math.abs(norm(zw.turm - f.turm)) > FLAK.zielen || Math.abs(zw.rohr - f.rohr) > FLAK.zielenRohr) continue;
      this.schuss(f, y0, s.ziel);
      if (--s.stoss > 0) s.lade = FLAK.takt; else { s.stoss = FLAK.stoss; s.lade = FLAK.pause[0] + this.rnd() * (FLAK.pause[1] - FLAK.pause[0]); }
    }
  }
  schuss(f, y0, d) {
    const r = this.raum, mu = muendung(f, y0), m = mu.m, w = Math.hypot(d.x - m[0], d.y - m[1], d.z - m[2]) || 1;
    const tempo = d.art === 'fpv' ? Math.min(1, d.v / DROHNE.schnell) : 0;
    const p = FLAK.p * (1 - FLAK.fern * Math.min(1, w / FLAK.weit)) * (1 - FLAK.schnell * tempo), trifft = this.rnd() < p;
    let ziel = [d.x, d.y, d.z];
    if (trifft) {
      if (d.art === 'aufkl') {
        const dir = ziel.map((c, i) => (c - m[i]) / w);
        if (r.aufklaerung.beschuss({ seite: FLAK.seite }, m, dir, w + 5) === 2) this.abschuesse++;
      } else {
        r.einschlaege.ausloesen(d.x, d.y, d.z, 1); r.drohnen.ende(d.sid, 'abgeschossen'); this.abschuesse++;
        for (const c of r.clients ?? []) if ((r.lauf.get(c.sessionId)?.seite ?? SEITE.BW) === FLAK.seite) funkSenden(c, '📻 Funk: „Skyranger: Feinddrohne abgeschossen. Ende.“', d, null, r);
      }
    } else ziel = ziel.map((c, i) => c + (this.rnd() - 0.5) * 2 * FLAK.streu * (i === 1 ? 0.5 : 1));
    // Leuchtspur ein Stück über das Ziel hinaus, Einschlag in der Luft
    const e = ziel.map((c, i) => m[i] + (c - m[i]) * (1 + 40 / w));
    const wd = WAFFEN_TURM[TURM[f.art].waffe], laerm = r.fahr.einst?.laerm ?? 1;
    r.fahr.laerm?.(f.x, f.z, wd.laerm * laerm); r.menschen?.schuss(f.x, f.z, 100);
    r.broadcast('kn', [f.k, 1, ...m.map(zuCm), ...e.map(zuCm), 0]);
    r.broadcast('luftz', [...ziel.map(zuCm), ...[0, 1, 2].map(i => Math.round((ziel[i] - m[i]) / w * 100))]);   // 0.96.0 Airburst: Blitz und Splitterwolke am Zielpunkt
    return trifft;
  }
}
