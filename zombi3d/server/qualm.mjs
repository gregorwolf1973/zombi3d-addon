// 21.12. Gregor: „die Bots scheinen durch Rauch und Qualm hindurchsehen zu können“ – bis dahin sperrten nur Rauchgranaten und Nebelwände (granaten.nebel). Hier steht, wo sonst dichter Qualm
// liegt: brennende Wracks, frisch explodierte Fahrzeuge, Brandflächen (Molotow) und der Staub großer Einschläge. raum.nebelSperrt nimmt die Liste dazu (gemeinsam/nebel.mjs).
// Maße nach dem, was der Client in Augenhöhe zeichnet (client/rauchpool.mjs, client/grossfeuer.mjs, client/truemmer.mjs). Häuser: dort sperren schon die Wände.
import { QUALM, WIND, qualmWrack, qualmStaub } from '../gemeinsam/nebel.mjs';
import { TURMWURF, rauchDauer } from '../gemeinsam/fahrzeuge.mjs';
import { brandRadius } from '../gemeinsam/granaten.mjs';
import { FZ_BRAND } from './fahrschema.mjs';

export class Qualm {
  constructor(raum, uhr = () => performance.now()) { this.raum = raum; this.uhr = uhr; this.staubwolken = []; this.scheiben = []; this.bis = -Infinity; }
  staub(x, z, s) { this.staubwolken.push({ x, z, s, ab: this.uhr(), w: this.wind() }); if (this.staubwolken.length > 60) this.staubwolken.shift(); this.bis = -Infinity; }
  wind() { return this.raum.granaten?.windJetzt?.() ?? WIND; }
  neuStart() { this.staubwolken.length = 0; this.bis = -Infinity; }
  // [{ x, z, r, d }] (d = Dichte), höchstens alle QUALM.takt ms neu gerechnet
  liste() {
    const t = this.uhr(); if (t < this.bis) return this.scheiben; this.bis = t + QUALM.takt;
    const aus = this.scheiben = [], r = this.raum, w = this.wind();
    for (const f of r.fahr?.liste ?? []) {
      if (!(f.flags & FZ_BRAND) || f.brandAb == null || f.x > 1e5) continue; const alter = (t - f.brandAb) / 1000; if (alter > rauchDauer(f.art)) continue;
      const q = qualmWrack(!!TURMWURF[f.art], alter); if (q) aus.push({ x: f.x + w[0] * QUALM.lee, z: f.z + w[1] * QUALM.lee, r: q.r, d: q.d });
    }
    for (const b of r.granaten?.braende ?? []) if (!(b.ebene > 0) && b.t > 1) aus.push({ x: b.x, z: b.z, r: brandRadius(b.t) * QUALM.brand, d: 1 });
    let vorrat = QUALM.staub.vorrat; const bleibt = [];
    for (let i = this.staubwolken.length - 1; i >= 0; i--) {   // jüngste zuerst: im Trommelfeuer verdrängen neue Wolken die alten wie im Rauchpool des Clients
      const e = this.staubwolken[i], a = (t - e.ab) / 1000, q = vorrat > 0 ? qualmStaub(e.s, a) : null; if (!q) continue;
      vorrat -= QUALM.staub[e.s].n; bleibt.unshift(e); aus.push({ x: e.x + e.w[0] * a, z: e.z + e.w[1] * a, r: q.r, d: q.d });
    }
    this.staubwolken = bleibt;
    return aus;
  }
}
