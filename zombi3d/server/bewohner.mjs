// 23.12.2026 Bewohner in den Häusern (Gregor: „in 20 % soll noch ein Bewohner ausharren“): wer wo kauert, wird bei jedem neuen Spiel ausgelost (Plätze: plan.bw, gemeinsam/bewohner.mjs).
// Nur Krieg, nicht in Königsdorf (Auffanglager), nicht in ausgebrannten und vom Feind besetzten Häusern. Sie bewegen sich nicht fort und sind unverletzlich – daher keine Zustandssynchronisierung,
// nur Nachrichten: 'bwl' (ganze Liste) und 'bwz' [Haus-Nr., Zustand]. Findet ein Spieler einen, hebt er den Kopf und sagt etwas; bei Einschlägen in der Nähe wirft er sich hin.
import { ANTEIL, ZUSTAND, platzVon } from '../gemeinsam/bewohner.mjs';
import { gestaltWaehlen, zivilArten, MENSCH_ARTEN } from '../gemeinsam/menschen.mjs';
import { FRAUEN } from '../gemeinsam/stimmen.mjs';
import { lagerFuer } from '../gemeinsam/auffanglager.mjs';
import { sagen } from './stimmen.mjs';

export const BW = { takt: 0.25, erste: 3, nah: 1.6, sicht: 3.2, weg: 5, schaut: 3, spricht: [35, 70], knall: 13, flach: [8, 15] };   // s bzw. m: bemerkt ganz nah bzw. mit freier Sicht; schaut so lange nach; Pause zwischen zwei Sätzen
const NULL = [];

export class BewohnerSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = new Map(); this.bereit = false; this.t = BW.erste; }
  get an() { const r = this.raum; return r.einst.spielart === 'gefecht' && !r.stand && !!r.welt.innen && !lagerFuer(r.welt.vtg); }
  neuStart() { this.leeren(); this.bereit = false; this.t = BW.erste; }
  leeren() { if (!this.liste.size) return; this.liste.clear(); this.raum.welt.innen?.bewohnerSetzen(null); this.senden(); }
  aufraeumen() { this.liste.clear(); this.raum.welt.innen?.bewohnerSetzen(null); }
  // vom Feind besetzte Häuser: die festen Feindhäuser jenseits der Linie und zufällige Besatzungen
  besetzt() { const g = this.raum.gegner, f = this.raum.feindhaeuser; return new Set([...(f?.an ? f.haeuser().map(H => H.h.nr) : NULL), ...(g?.besetzt ?? NULL)]); }
  // ANTEIL der bewohnbaren Häuser; die drei Arten von Verstecken möglichst gleich oft
  auslosen() {
    const innen = this.raum.welt.innen, voll = this.besetzt(), wohn = innen.haeuser.filter(h => !h.plan.halle && !h.plan.rohbau && !h.plan.lager && !h.plan.thema && h.plan.zustand !== 'ausgebrannt');
    const kand = wohn.filter(h => h.plan.bw?.length && !voll.has(h.nr)).map(h => [this.rnd(), h]).sort((a, b) => a[0] - b[0]).map(e => e[1]), n = Math.round(wohn.length * ANTEIL), zahl = [0, 0, 0], gestalten = [];
    for (const h of kand) {
      if (this.liste.size >= n) break;
      const arten = [...new Set(h.plan.bw.map(p => p[0]))].sort((a, b) => zahl[a] - zahl[b]), art = arten[0], P = h.plan.bw.map((p, i) => [p[0], i]).filter(e => e[0] === art), i = P[Math.floor(this.rnd() * P.length)][1];
      zahl[art]++; const g = gestaltWaehlen(gestalten, this.rnd, zivilArten(this.raum.einst.level)); gestalten.push(g);
      this.liste.set(h.nr, { nr: h.nr, k: h.k, i, ...platzVon(h.plan, i), typ: g.typ, farbe: g.farbe, zustand: ZUSTAND.kauert, t: 0, sprichT: 0, erster: true });
    }
    innen.bewohnerSetzen(new Map([...this.liste.values()].map(b => [b.nr, b.i]))); this.zahl = zahl;
  }
  nachricht() { return [...this.liste.values()].map(b => [b.nr, b.i, b.typ, b.farbe, b.zustand]); }
  beitritt(client) { if (this.bereit) client.send('bwl', this.nachricht()); }
  senden() { this.raum.broadcast?.('bwl', this.nachricht()); }
  setzen(b, zustand, t) { b.t = t; if (b.zustand === zustand) return; b.zustand = zustand; this.raum.broadcast?.('bwz', [b.nr, zustand]); }
  schritt(dt) {
    if (!this.an) { if (this.bereit) this.neuStart(); return; }
    if ((this.t -= dt) > 0) return; const s = BW.takt - this.t; this.t = BW.takt;
    if (!this.bereit) { this.bereit = true; this.auslosen(); this.senden(); return; }
    const innen = this.raum.welt.innen, drin = new Map();   // Haus → Spieler darin
    for (const l of this.raum.lauf.values()) { if (l.bot || l.unten || l.verwaist) continue; const k = innen.hausAn(l.x, l.z); if (k >= 0) (drin.get(k) ?? drin.set(k, []).get(k)).push(l); }
    for (const b of this.liste.values()) {
      if (b.sprichT > 0) b.sprichT -= s; if (b.t > 0) b.t -= s;
      const da = drin.get(b.k)?.filter(l => (l.ebene ?? 0) === b.ebene); if (!da?.length && b.zustand === ZUSTAND.kauert) continue;
      if (b.zustand === ZUSTAND.flach && b.t > 0) continue;
      const nah = (da ?? NULL).some(l => { const d = Math.hypot(l.x - b.x, l.z - b.z); return d < BW.nah || (d < (b.zustand === ZUSTAND.schaut ? BW.weg : BW.sicht) && this.raum.welt.kollision.sichtfrei(l.x, l.z, b.x, b.z, b.ebene, b.ebene)); });
      if (nah) { this.setzen(b, ZUSTAND.schaut, BW.schaut); if (b.sprichT <= 0) this.sprechen(b); } else if (b.t <= 0) this.setzen(b, ZUSTAND.kauert, 0);
    }
  }
  sprechen(b) {
    const frau = MENSCH_ARTEN[b.typ].name.startsWith('frau'), [x, y] = BW.spricht; b.sprichT = x + this.rnd() * (y - x);
    sagen(this.raum, 'zivil', frau ? FRAUEN[0] : 'm', b.x, b.z, this.rnd, 'm', { ebene: b.ebene, tief: true, erster: b.erster ? 'nichtschiessen' : null }); b.erster = false;   // zuerst immer „Nicht schießen!“
  }
  // Einschlag oder lauter Knall bei (x, z): wer Platz hat, legt sich flach hin (unter dem Tisch bleibt er zusammengekauert)
  knall(x, z) { for (const b of this.liste.values()) if (Math.abs(b.x - x) < BW.knall && Math.abs(b.z - z) < BW.knall && Math.hypot(b.x - x, b.z - z) < BW.knall) this.setzen(b, b.flach ? ZUSTAND.flach : ZUSTAND.kauert, BW.flach[0] + this.rnd() * (BW.flach[1] - BW.flach[0])); }
}
