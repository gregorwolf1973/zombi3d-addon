// 23.12.2026 Bewohner, die in den Häusern ausharren (gemeinsam/bewohner.mjs, server/bewohner.mjs): Liste vom Server, gezeichnet wie die übrigen Zivilisten (client/menschenklient.mjs) –
// nur die nächsten in Reichweite; steht man selbst im Haus, nur auf dem eigenen Geschoss (das andere ist aufgeschnitten).
import { platzVon, hoeheVon, jeHaus, ART, ZUSTAND } from '../gemeinsam/bewohner.mjs';
import { MA } from '../gemeinsam/menschen.mjs';
import { SPAREN } from './sparen.mjs';

const WEIT = SPAREN ? 14 : 26, HOECHSTENS = SPAREN ? 2 : 4;   // m, Figuren zugleich
export class BewohnerKlient {
  constructor({ netz, innen, innenH }) {
    this.innen = innen; this.innenH = innenH; this.liste = new Map(); this.nahe = []; this.t = 0;
    netz.ereignis.bwl = l => this.setzen(l); netz.ereignis.bwz = ([nr, z, i]) => { const b = this.liste.get(nr * 1000 + i); if (b) b.zustand = z; };
  }
  setzen(l) {
    this.liste = new Map(l.map(([nr, i, typ, farbe, zustand]) => [nr * 1000 + i, { nr, i, typ, farbe, zustand, id: 'bw' + (nr * 1000 + i) }])); this.nahe = []; this.t = 0;
    if (this.innen?.bewohnerSetzen(jeHaus(l))) this.innenH?.moebelNeu();   // Couchen rücken von der Wand ab
  }
  // Einträge für MenschenDarstellung; v = Spieler, drin/eb = Haus-Index und Geschoss, in dem er steht (−1 = draußen)
  zeigen(dt, v, drin, eb) {
    if (!this.liste.size) return this.nahe;
    if ((this.t -= dt) <= 0) {
      this.t = 0.3; const l = [];
      for (const b of this.liste.values()) {
        const k = this.innen.nachNr.get(b.nr); if (k === undefined) continue;
        if (!b.platz) { b.platz = platzVon(this.innen.haeuser[k].plan, b.i); if (!b.platz) continue; b.k = k; b.y = hoeheVon(this.innen.haeuser[k].plan, b.platz.ebene); }
        const d = Math.hypot(b.platz.x - v.x, b.platz.z - v.z); if (d < WEIT) l.push([d, b]);
      }
      this.auswahl = l.sort((a, b) => a[0] - b[0]).slice(0, HOECHSTENS + 2).map(e => e[1]);
    }
    this.nahe = [];
    for (const b of this.auswahl ?? []) {
      if (this.nahe.length >= HOECHSTENS) break; if (b.k === drin && b.platz.ebene !== eb) continue;
      const p = b.platz, schaut = b.zustand === ZUSTAND.schaut;
      this.nahe.push({ id: b.id, typ: b.typ, farbe: b.farbe, x: p.x, y: b.y, z: p.z, blick: p.blick, anim: b.zustand === ZUSTAND.flach ? MA.deckung : schaut ? (p.art === ART.tisch ? MA.aufschauen_tief : MA.aufschauen) : MA.kauern, lp: 0, kopf: schaut ? Math.atan2(v.x - p.x, v.z - p.z) - p.blick : 0 });
    }
    return this.nahe;
  }
}
