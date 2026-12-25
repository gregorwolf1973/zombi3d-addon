// Zerstörbare Welt im Client (E6): Nachricht 'wz' des Servers (server/zerstoerung.mjs) anwenden – gefällte Bäume (Kollision der Vorhersage, Kippen in client/pflanzen.mjs)
// und Wandlöcher (gemeinsam/wandloch.mjs: Kollision/Schuss/Kamera; client/innenhaus.mjs: Wand mit Öffnung, Mauerwerk, Schutt). neu = 1: eben passiert (Animation, Staub),
// neu = 0: Stand beim Beitritt (sofort im Endzustand).
import { lochSetzen, LOCH_HOEHE } from '../gemeinsam/wandloch.mjs';
import { LIEGT, LOCH, ZK, ZA_MAUER } from '../gemeinsam/zaeune.mjs';

export class ZerstoerKlient {
  // k: { netz, kollision, innen, innenH, pflanzen, effekte, gelaende, behaelter: () => BehaelterKlient }
  constructor(k) {
    Object.assign(this, k); this.zaehler = { baeume: 0, loecher: 0 }; this.offen = new Map();   // offen: Wandlöcher von Häusern, deren Plan noch nicht geladen ist (Nummer → [[Wand, u0, u1, Höhe?]])
    this.innen?.beiNeu.push(neu => { for (const h of neu) { const l = this.offen.get(h.nr); if (l) { this.offen.delete(h.nr); for (const [wi, u0, u1, hoch] of l) this.loch(h.k, wi, u0, u1, 0, hoch); } } });
    this.netz.ereignis.wz = m => this.anwenden(m);
    const mb = this.kollision.moebelBruch;   // 9.12. umgefahrene Straßenmöbel: Staub (auch bei der eigenen Vorhersage), die Instanz blendet client/strassenmoebel.mjs aus
    if (mb) mb.hoerer.push((id, wirklich) => { const t = id >= 0 ? mb.teile[id] : null; if (t && wirklich) this.effekte?.staub.ausstossen(t.x, this.gelaende.terrainAn(t.x, t.z) + 0.4, t.z, 6, { streu: 0.8, auf: 0.7, leben: 0.6 }); });
    const gb = this.kollision.gartenBruch;   // 0.99.150 plattgewalzte Gartendinge (client/gartendinge.mjs zeichnet sie platt): Staubwolke
    if (gb) gb.hoerer.push((id, wirklich) => { const t = id >= 0 ? gb.teile[id] : null; if (t && wirklich) { const y = this.gelaende.terrainAn(t.x, t.z); this.effekte?.staub.ausstossen(t.x, y + 0.5, t.z, 18, { streu: 1.6, auf: 0.9, leben: 1.0 }); } });
    const pb = this.kollision.plakatBruch; if (pb) pb.hoerer.push((id, wirklich) => { const t = id >= 0 ? pb.teile[id] : null; if (t && wirklich) { const y = this.gelaende.terrainAn(t.x, t.z); this.effekte?.staub.ausstossen(t.x, y + 0.4, t.z, 14, { streu: 1.4, auf: 0.8, leben: 0.9 }); this.ton?.()?.spiele('stammBruch', [t.x, y + 1, t.z], 0.8, 1.5, { weite: 90 }); } });
    if (this.pflanzen?.ereignis) this.pflanzen.ereignis.landung = (b, w) => { this.baumStoss?.aufschlag(b); this.effekte?.staub.ausstossen(b.x + Math.sin(w) * b.h * 0.6, b.y + 0.4, b.z + Math.cos(w) * b.h * 0.6, 26, { streu: 2.6, auf: 1.1, leben: 1.2 }); };   // Krone schlägt auf
  }
  anwenden(m) {
    const neu = !!m?.neu, zn = this.kollision.zaeune;
    if (zn && !neu && m?.z) zn.stellen();   // Stand beim Beitritt
    const mb = this.kollision.moebelBruch;
    if (mb && !neu && (m?.m || m?.s)) mb.stellen();   // Stand beim Beitritt
    for (const id of m?.m ?? []) mb?.fallen(id, neu);
    const gb = this.kollision.gartenBruch;   // 0.99.150 Gartendinge (Lage in cm; der Client rechnet seine Liste selbst)
    if (gb && !neu && m?.g) gb.stellen();
    const pb = this.kollision.plakatBruch; if (pb && !neu && m?.pl) pb.stellen(); pb?.ausSeiten(m?.pl, neu);   // 25.12. umgefahrene Plakatwände (client/plakatwand.mjs kippt sie)
    for (const [x, z] of m?.g ?? []) gb?.fallenBei(x / 100, z / 100, neu, 0);
    for (const [x, z] of m?.s ?? []) mb?.fallenBei(x / 100, z / 100, neu);   // 9.12. Verkehrszeichen/Ampeln (Lage in cm)
    const zl = m?.zl?.length ? new Set(m.zl) : null;   // 25.12. davon aufgesprengt (client/zaunloch.mjs)
    for (const k of m?.z ?? []) if (zn?.fallen(k, zl?.has(k) ? LOCH : LIEGT) && neu) { const s = zn.seg[k], x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2; this.effekte?.staub.ausstossen(x, this.gelaende.terrainAn(x, z) + 0.5, z, 8, { streu: 1, auf: 0.8, leben: 0.7 }); if (zl?.has(k) && this.effekte) { const y = this.gelaende.terrainAn(x, z), hart = s.sub === ZK.BETON || s.art === ZA_MAUER; for (const q of [-0.3, 0, 0.3]) this.effekte.staub.ausstossen(x + s.dx * q, y + s.h * 0.45, z + s.dz * q, hart ? 26 : 9, { streu: 2.8, auf: 1.4, leben: hart ? 1.7 : 0.9 }); if (!s.durch) this.effekte.funken.ausstossen(x, y + s.h * 0.5, z, 12, { v: [0, 1.5, 0], streu: 4, auf: 3, leben: 0.5 }); } }
    for (const [k, w100] of m?.b ?? []) {
      if (!this.kollision.baumFaellen(k, w100 / 100)) continue;
      this.zaehler.baeume++; this.pflanzen?.faellen(k, w100 / 100, !neu, !!this.kollision.baumStumpf?.[k], this.kollision.baumKipp?.[k]);   // 0.99.44 auf 1 m abgeknickt: Stumpf bleibt
      if (neu) { const b = this.kollision.baeume[k]; this.effekte?.staub.ausstossen(b[0], this.gelaende.terrainAn(b[0], b[1]) + 0.6, b[1], 12, { streu: 1.2, auf: 1, leben: 0.8 }); this.baumStoss?.faellt(k); }
    }
    for (const k of m?.p ?? []) if (this.pflanzen?.plattWalzen?.(k, !neu) && neu) { const b = this.kollision.baeume[k]; this.effekte?.staub.ausstossen(b[0], this.gelaende.terrainAn(b[0], b[1]) + 0.5, b[1], 10, { streu: 2, auf: 0.6, leben: 0.9 }); this.baumStoss?.stamm(k); }   // 0.99.44 vom Panzer zusammengedrückt
    for (const i of m?.v ?? []) if (this.verhau?.()?.platt(i, !neu) && neu) this.baumStoss?.verhau(this.verhau().lage(i));   // 21.12. Stamm des Baumverhaus überrollt (client/sperren.mjs)
    for (const k of m?.u ?? []) { this.kollision.stumpfStauchen?.(k); this.pflanzen?.stumpfStauchen?.(k); }   // 20.12. Stumpf vom Panzer gestaucht (höchstens 0,5 m)
    for (const k of m?.k ?? []) if (this.pflanzen?.kahl?.(k) && neu) { const b = this.kollision.baeume[k]; this.effekte?.staub.ausstossen(b[0], this.gelaende.terrainAn(b[0], b[1]) + 1.8, b[1], 8, { streu: 1.6, auf: 0.4, leben: 1 }); }   // 12.12. Haselstrauch kahl (Gerippe), server/zerstoerung.mjs haselKahl
    for (const [k, n] of m?.a ?? []) if (this.pflanzen?.laubStufe?.(k, n) && neu) { const b = this.kollision.baeume[k]; this.effekte?.staub.ausstossen(b[0], this.gelaende.terrainAn(b[0], b[1]) + (b[2] ?? 6) * 0.6, b[1], 6, { streu: 2, auf: -0.2, leben: 1.4 }); }   // 19.12. Laub fällt (server/zerstoerung.mjs laubVerlieren)
    if (m?.e?.length) this.einsturz?.()?.fallen(m.e, neu);   // 25.12. eingestürzte Hausabschnitte (client/einsturz.mjs)
    for (const [nr, i, zehntel] of m?.ew ?? []) if (neu) this.einsturz?.()?.warnen(nr, i, zehntel / 10);
    if (m?.d) this.hallen?.anwenden(m.d, neu);   // 0.99.152 Paket F: Dachlöcher, Rauch und Feuer zerschossener Hallen (client/hallenschaden.mjs)
    for (const [nr, wi, u0, u1, hoch] of m?.l ?? []) {
      const hk = this.innen.nachNr.get(nr);
      if (hk === undefined) { (this.offen.get(nr) ?? this.offen.set(nr, []).get(nr)).push([wi, u0, u1, hoch]); continue; }   // Haus noch nicht geladen: gilt beim Laden (innen.beiNeu)
      this.loch(hk, wi, u0, u1, neu, hoch);
    }
  }
  // ein Wandloch im geladenen Haus hk (neu = 1: mit Animation)
  loch(hk, wi, u0, u1, neu, hoch = null) {
    {
      const loch = lochSetzen(this.innen, hk, wi, u0 / 100, u1 / 100, hoch ? hoch / 100 : null); if (!loch) return;
      this.zaehler.loecher++; this.innenH?.lochNeu(hk);
      if (neu) this.beiLoch?.(loch, hk);   // 19.12. Krater an der Innenwand dahinter (spiel.mjs → client/mkspuren.mjs innenKrater)
      const beh = this.behaelter?.(); if (beh && loch.behaelter.length) beh.liste = beh.liste.filter(b => !loch.behaelter.includes(b.id));   // der Schrank im Durchgang ist Schutt
      if (neu && this.effekte) {   // Staubwolke und Splitter über die ganze Öffnung
        const oben = !!loch.ebene, yf = oben ? loch.y - 0.3 : this.innen.haeuser[hk].plan.yf;
        for (const s of [-0.35, 0, 0.35]) { const x = loch.x + loch.ux * loch.b * s, z = loch.z + loch.uz * loch.b * s; this.effekte.staub.ausstossen(x, yf + LOCH_HOEHE * 0.5, z, 40, { v: [loch.nx * 2.5, 0.5, loch.nz * 2.5], streu: 3, auf: 1.6, leben: 1.8 }); this.effekte.funken.ausstossen(x, yf + 1, z, 10, { v: [loch.nx * 4, 1, loch.nz * 4], streu: 4, auf: 3, leben: 0.5 }); }
      }
    }
  }
}
