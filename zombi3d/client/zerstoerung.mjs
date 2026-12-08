// Zerstörbare Welt im Client (E6): Nachricht 'wz' des Servers (server/zerstoerung.mjs) anwenden – gefällte Bäume (Kollision der Vorhersage, Kippen in client/pflanzen.mjs)
// und Wandlöcher (gemeinsam/wandloch.mjs: Kollision/Schuss/Kamera; client/innenhaus.mjs: Wand mit Öffnung, Mauerwerk, Schutt). neu = 1: eben passiert (Animation, Staub),
// neu = 0: Stand beim Beitritt (sofort im Endzustand).
import { lochSetzen, LOCH_HOEHE } from '../gemeinsam/wandloch.mjs';

export class ZerstoerKlient {
  // k: { netz, kollision, innen, innenH, pflanzen, effekte, gelaende, behaelter: () => BehaelterKlient }
  constructor(k) {
    Object.assign(this, k); this.zaehler = { baeume: 0, loecher: 0 }; this.offen = new Map();   // offen: Wandlöcher von Häusern, deren Plan noch nicht geladen ist (Nummer → [[Wand, u0, u1]])
    this.innen?.beiNeu.push(neu => { for (const h of neu) { const l = this.offen.get(h.nr); if (l) { this.offen.delete(h.nr); for (const [wi, u0, u1] of l) this.loch(h.k, wi, u0, u1, 0); } } });
    this.netz.ereignis.wz = m => this.anwenden(m);
    if (this.pflanzen?.ereignis) this.pflanzen.ereignis.landung = (b, w) => this.effekte?.staub.ausstossen(b.x + Math.sin(w) * b.h * 0.6, b.y + 0.4, b.z + Math.cos(w) * b.h * 0.6, 26, { streu: 2.6, auf: 1.1, leben: 1.2 });   // Krone schlägt auf
  }
  anwenden(m) {
    const neu = !!m?.neu, zn = this.kollision.zaeune;
    if (zn && !neu && m?.z) zn.stellen();   // Stand beim Beitritt
    for (const k of m?.z ?? []) if (zn?.fallen(k) && neu) { const s = zn.seg[k], x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2; this.effekte?.staub.ausstossen(x, this.gelaende.terrainAn(x, z) + 0.5, z, 8, { streu: 1, auf: 0.8, leben: 0.7 }); }
    for (const [k, w100] of m?.b ?? []) {
      if (!this.kollision.baumFaellen(k, w100 / 100)) continue;
      this.zaehler.baeume++; this.pflanzen?.faellen(k, w100 / 100, !neu);
      if (neu) { const b = this.kollision.baeume[k]; this.effekte?.staub.ausstossen(b[0], this.gelaende.terrainAn(b[0], b[1]) + 0.6, b[1], 12, { streu: 1.2, auf: 1, leben: 0.8 }); }
    }
    for (const [nr, wi, u0, u1] of m?.l ?? []) {
      const hk = this.innen.nachNr.get(nr);
      if (hk === undefined) { (this.offen.get(nr) ?? this.offen.set(nr, []).get(nr)).push([wi, u0, u1]); continue; }   // Haus noch nicht geladen: gilt beim Laden (innen.beiNeu)
      this.loch(hk, wi, u0, u1, neu);
    }
  }
  // ein Wandloch im geladenen Haus hk (neu = 1: mit Animation)
  loch(hk, wi, u0, u1, neu) {
    {
      const loch = lochSetzen(this.innen, hk, wi, u0 / 100, u1 / 100); if (!loch) return;
      this.zaehler.loecher++; this.innenH?.lochNeu(hk);
      const beh = this.behaelter?.(); if (beh && loch.behaelter.length) beh.liste = beh.liste.filter(b => !loch.behaelter.includes(b.id));   // der Schrank im Durchgang ist Schutt
      if (neu && this.effekte) {   // Staubwolke und Splitter über die ganze Öffnung
        const yf = this.innen.haeuser[hk].plan.yf;
        for (const s of [-0.35, 0, 0.35]) { const x = loch.x + loch.ux * loch.b * s, z = loch.z + loch.uz * loch.b * s; this.effekte.staub.ausstossen(x, yf + LOCH_HOEHE * 0.5, z, 40, { v: [loch.nx * 2.5, 0.5, loch.nz * 2.5], streu: 3, auf: 1.6, leben: 1.8 }); this.effekte.funken.ausstossen(x, yf + 1, z, 10, { v: [loch.nx * 4, 1, loch.nz * 4], streu: 4, auf: 3, leben: 0.5 }); }
      }
    }
  }
}
