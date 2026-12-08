// 0.89.0 Großangriff (Gregor): Die Seite N greift an 2–3 Stellen der Demarkationslinie zugleich an – je Stelle ein Kampfpanzer und ein Schützenpanzer
// (Kolonne, server/kolonne.mjs) und ein Trupp Infanterie (server/gegner.mjs), die Stellen 70–130 m auseinander, um einen Spieler der Bundeswehr herum.
// Gegenstoß: Hat der Angriff ein Drittel verloren oder läuft er GROSS.nach s, stößt die Bundeswehr gegen die stärkste Stelle vor – Leopard voraus,
// der Marder bleibt zurück und gibt Feuerschutz, zwei Trupps Infanterie greifen an. Läuft für beide Seiten auch ohne Spieler der Gegenseite.
import { SEITE, frontQuer, frontPunkt, linieAn } from '../gemeinsam/front.mjs';
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { einfallStrassen, EINFALL } from './einfall.mjs';

export const GROSS = { stellen: [2, 3], abstand: [70, 130], tief: 90, trupp: 6, gegenTrupps: 2, gegenTief: 70, nach: 120, verlust: 0.33, ende: 900, panzer: ['t80', 'btr82'], gegen: ['leopard', 'marder'] };

export class GrossAngriff {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { this.lauf = null; this.t = null; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  schritt(dt) {
    const r = this.raum, alle = r.einst.truppen?.grossangriff;
    if (!this.krieg) { this.lauf = null; return; }
    if (this.lauf) { this.verfolgen(dt); return; }
    if (!(alle > 0) || !r.gegner.spieler(SEITE.N).size) { this.t = null; return; }   // nur wenn jemand für die Bundeswehr spielt
    if ((this.t = (this.t ?? alle) - dt) <= 0) this.t = this.starten() ? alle * (0.8 + this.rnd() * 0.4) : 30;
  }
  // freier Platz (kein Haus, nicht blockiert) nahe der Linie: n m nach Nordosten (relativ zur Linie), t entlang
  platz(n, t, streu = 12) {
    const r = this.raum, f = r.gegner.front, k = r.welt.kollision;
    for (let v = 0; v < 60; v++) {
      const q = t + (this.rnd() - 0.5) * (streu + v), o = frontPunkt(f, linieAn(f, q) + n + (this.rnd() - 0.5) * (8 + v / 2), q);
      if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, ZOMBIE_RADIUS + 0.3) || (r.welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) continue;
      return o;
    }
    return null;
  }
  // Angriff auslösen (ziel: Bezugspunkt, sonst ein Spieler der Bundeswehr); liefert die Zahl der Stellen
  starten(ziel = null) {
    const r = this.raum, f = r.gegner.front, bw = [...r.gegner.spieler(SEITE.N).values()], p = ziel ?? bw[Math.floor(this.rnd() * bw.length)]; if (!p) return 0;
    const [a, b] = GROSS.stellen, n = a + Math.floor(this.rnd() * (b - a + 1)), q0 = frontQuer(f, p), stellen = [];
    // Paket 4 (Gregor 7.12.): zuerst die nächsten Einfallstraßen (server/einfall.mjs), die übrigen Stellen wie früher daneben, mindestens GROSS.abstand[0] auseinander
    const E = einfallStrassen(r.welt, f).map(e => ({ t: e.t, d: Math.abs(e.t - q0) })).filter(o => o.d <= EINFALL.weit).sort((x, y) => x.d - y.d).slice(0, n).map(o => o.t), plan = [...E];
    for (let q = q0 - (n - 1) / 2 * 100, v = 0; plan.length < n && v < 12; v++, q += GROSS.abstand[0] + this.rnd() * (GROSS.abstand[1] - GROSS.abstand[0])) if (plan.every(t => Math.abs(t - q) >= GROSS.abstand[0])) plan.push(q);
    plan.sort((x, y) => x - y);
    for (const q1 of plan) {
      let q = q1, auf = frontPunkt(f, linieAn(f, q), q), K = null; const einfall = E.includes(q1);
      for (const dq of einfall ? [0] : [0, 35, -35, 70, -70, 105, 140]) {   // keine Anfahrt außer Sicht: die Stelle etwas verschieben (nicht zu nah an die vorige)
        if (!einfall && stellen.length && q + dq < stellen[stellen.length - 1].q + GROSS.abstand[0] * 0.8) continue;
        const p2 = frontPunkt(f, linieAn(f, q + dq), q + dq); K = r.kolonnen.starten(SEITE.N, p2, [150, 800], GROSS.panzer, true);
        if (K) { q += dq; auf = p2; break; }
      }
      const o = this.platz(GROSS.tief, q), vor = r.gegner.trupps.length;
      const m = o ? r.gegner.trupp(r.gegner.spieler(SEITE.N), GROSS.trupp, 0, false, false, SEITE.N, o) : 0;
      const t = m ? r.gegner.trupps[r.gegner.trupps.length - 1] : null; if (t && r.gegner.trupps.length > vor) t.ziel = { x: auf.x, z: auf.z };
      if (K && r.einst.truppen?.vorruecken) r.vorruecken?.binden(K, SEITE.N, { zusatz: true });   // 0.98.2 auf dem T-90 sitzt oft Infanterie auf (server/vorruecken.mjs)
      if (K || t) stellen.push({ q, auf, K, trupp: t, start: (K?.glieder.length ?? 0) + m, einfall });
    }
    if (!stellen.length) return 0;
    this.lauf = { seit: 0, stellen, gegen: null };
    r.gegner.funk(`📻 Funk: „Achtung, Großangriff! Feind greift mit Panzern und Infanterie an ${stellen.length} Stellen der Linie an!“`, SEITE.N);
    r.gegner.funk(`📻 Funk: „Sturm! Angriff an ${stellen.length} Stellen, Panzer voraus!“`, SEITE.BW);
    return stellen.length;
  }
  // lebende Kräfte einer Stelle
  staerke(s) {
    const g = s.K ? s.K.glieder.filter(x => !x.platt && x.kolonne?.K === s.K).length : 0;
    let m = 0; if (s.trupp) for (const z of this.raum.zombies.liste.values()) if (z.trupp === s.trupp && !z.tot) m++;
    return g + m;
  }
  verfolgen(dt) {
    const L = this.lauf; L.seit += dt;
    const jetzt = L.stellen.reduce((x, s) => x + this.staerke(s), 0), start = L.stellen.reduce((x, s) => x + s.start, 0);
    if (!L.gegen && (L.seit > GROSS.nach || jetzt < start * (1 - GROSS.verlust))) L.gegen = this.gegenstoss() ?? { fehl: true };
    if (L.seit > GROSS.ende || (!jetzt && L.gegen)) this.lauf = null;
  }
  // Gegenstoß der Bundeswehr gegen die stärkste Stelle (s: Stelle erzwingen)
  gegenstoss(s = null) {
    const r = this.raum, L = this.lauf;
    s ??= L ? L.stellen.reduce((x, y) => (this.staerke(y) > this.staerke(x) ? y : x)) : null; if (!s) return null;
    let K = null; for (const dq of [0, 40, -40, 80, -80]) if ((K = r.kolonnen.starten(SEITE.BW, frontPunkt(r.gegner.front, linieAn(r.gegner.front, s.q + dq), s.q + dq), [150, 800], GROSS.gegen, true))) break;
    if (K) K.feuerschutz = true;   // der Marder hält hinter dem Leopard und schießt (kolonne.mjs)
    let m = 0;
    if (K && r.einst.truppen?.vorruecken) {   // 0.98.2 die Infanterie geht im Einzelfile hinter dem Leopard, der Panzer wartet seit 0.99.37 nicht mehr auf sie (server/vorruecken.mjs)
      const v = r.vorruecken.binden(K, SEITE.BW, { trupps: GROSS.gegenTrupps });
      for (const t of v.trupps) { t.ziel = { x: s.auf.x, z: s.auf.z }; m += r.zombies ? [...r.zombies.liste.values()].filter(z => z.trupp === t && !z.tot).length : 0; }
    } else
    for (let i = 0; i < GROSS.gegenTrupps; i++) {
      const o = this.platz(-GROSS.gegenTief, s.q + (i - 0.5) * 40); if (!o) continue;
      const vor = r.gegner.trupps.length, n = r.gegner.trupp(r.gegner.spieler(SEITE.BW), GROSS.trupp, 0, false, false, SEITE.BW, o);
      if (n && r.gegner.trupps.length > vor) { r.gegner.trupps[r.gegner.trupps.length - 1].ziel = { x: s.auf.x, z: s.auf.z }; m += n; }
    }
    if (!K && !m) return null;
    r.gegner.funk(`📻 Funk: „Gegenstoß! Leopard und Marder mit ${m} Mann Infanterie greifen an, Marder gibt Feuerschutz.“`, SEITE.N);
    r.gegner.funk('📻 Funk: „Feindpanzer im Gegenstoß! Panzerabwehr nach vorn!“', SEITE.BW);
    return { K, m, s };
  }
}
