// 0.90.2 Lage (Gregor: „Sehen wer online ist, Truppstärke“): alle 2 s an alle Clients, nur wenn sich etwas geändert hat.
// { sp: [[Name, Bot 0/1, Seite, Zustand 0 lebt / 1 am Boden / 2 im Fahrzeug]], krieg, s: { bw|n: { m: [Schützen, MG, Panzerabwehr, Scharfschützen], fz: { Name: Zahl } } },
//   ga: Großangriff { stellen, jetzt, start, gegen } | null }
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { FAHRNAME, zielSeite } from '../gemeinsam/fahrzeuge.mjs';
import { SEITE } from '../gemeinsam/front.mjs';

export const LAGE_TAKT = 2;
const KLASSE = { ak: 0, akgp: 0, gewehr: 0, pkm: 1, mg3: 1, mg5: 1, rpg7: 2, panzerfaust: 2, scharf: 3, g28: 3 };

export function lageBauen(r) {
  const krieg = r.einst.spielart === 'gefecht', sp = [];
  for (const [sid, l] of r.lauf) {
    const p = r.state?.spieler?.get(sid); if (!p) continue;
    sp.push([p.name ?? '?', l.bot ? 1 : 0, l.seite ?? SEITE.BW, l.unten ? 1 : l.fz != null || l.anBord ? 2 : 0]);
  }
  sp.sort((a, b) => a[1] - b[1] || String(a[0]).localeCompare(String(b[0])));
  const aus = { sp, krieg, s: null, ga: null };
  if (!krieg) return aus;
  const s = { [SEITE.BW]: { m: [0, 0, 0, 0], fz: {} }, [SEITE.N]: { m: [0, 0, 0, 0], fz: {} } };
  for (const z of r.zombies.liste.values()) {
    if (!z.soldat || z.tot || !s[z.seite]) continue;
    s[z.seite].m[KLASSE[GEGNER[z.soldat]?.waffe] ?? 0]++;
  }
  const zaehle = (seite, art) => { const n = FAHRNAME[art] ?? art, t = s[seite]?.fz; if (t) t[n] = (t[n] ?? 0) + 1; };
  for (const f of r.fahr?.liste ?? []) {
    if (f.nr === undefined || f.schema || f.platt || !(f.x < 1e5)) continue;   // nur Militärfahrzeuge im Spiel, keine Wracks
    zaehle(f.kolonne?.K?.seite ?? zielSeite(f.art), f.art);
  }
  const m = r.militaer;
  if (m && r.einst.militaer?.panzer) for (const [l, art] of [[m.panzer, 'leopard'], [m.marder, 'marder']]) for (const [p, f] of l.entries()) if (f && !f.zerstoert && !m.gefallen.has(p)) zaehle(SEITE.BW, art);
  for (const sd of [SEITE.BW, SEITE.N]) s[sd].wache = r.fahrzeugwache?.zahl(sd) ?? 0;   // 0.99.0 bewachte Fahrzeuge (Wachen zählen als Soldaten schon mit)
  aus.s = s;
  const G = r.grossangriff?.lauf;
  if (G) aus.ga = { stellen: G.stellen.length, jetzt: G.stellen.reduce((x, q) => x + r.grossangriff.staerke(q), 0), start: G.stellen.reduce((x, q) => x + q.start, 0), gegen: !!(G.gegen && !G.gegen.fehl) };
  return aus;
}

export class Lage {
  constructor(raum) { this.raum = raum; this.t = 0; this.alt = ''; }
  schritt(dt) {
    if ((this.t -= dt) > 0) return; this.t = LAGE_TAKT;
    if (!this.raum.clients?.length) return;
    const m = lageBauen(this.raum), j = JSON.stringify(m); if (j === this.alt) return;
    this.alt = j; this.raum.broadcast('lage', m);
  }
  // neuer Client: sofort den Stand
  senden(client) { if (this.alt) client.send('lage', JSON.parse(this.alt)); else this.t = 0; }
}
