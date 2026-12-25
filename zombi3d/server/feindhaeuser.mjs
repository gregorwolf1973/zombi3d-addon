// Paket 4 (Gregor 7.12.): „Jedes 7. Haus im Feindgebiet mit 2–4 Mann besetzt: Posten an den Fenstern oben und unten, Feuer ab 50 m, danach Deckung hinter der
// Wand oder Wechsel ans andere Fenster.“ Welche Häuser, steht je Linie fest (jedes FEINDHAUS.jedes. Haus jenseits der Linie, nach Hausnummer) – wer sie einmal
// aufgeklärt hat, findet sie wieder. Besetzt wird erst, wenn ein Spieler der Bundeswehr auf FEINDHAUS.aktiv m herankommt (höchstens FEINDHAUS.max Häuser zugleich,
// die nächsten zuerst); sind alle weiter als FEINDHAUS.ruhe m weg und niemand kämpft, ziehen die Überlebenden ab (Zahl bleibt gemerkt). Ein Haus ohne Überlebende
// ist geräumt und bleibt leer bis zum nächsten Spiel. Das Verhalten am Fenster steht in server/gegner_ki.mjs stellungHalten (feuerAb, deckung).
// Solange das läuft, besetzt server/gegner.mjs besatzung keine zufälligen Häuser mehr (der Häuserkampf mit festem Haus bleibt).
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { artenMit, waehleArt, SEITEN_WAFFEN } from '../gemeinsam/gegner.mjs';
import { jenseits, SEITE } from '../gemeinsam/front.mjs';
import { stellungsPosten } from './gegner_stellung.mjs';

export const FEINDHAUS = { jedes: 7, versatz: 3, mann: [2, 4], aktiv: 160, ruhe: 260, max: 8, feuerAb: 50, takt: 2, tief: 8, erste: 6 };   // erste: s nach Spielbeginn (wie die zufällige Besatzung)

export class FeindHaeuser {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = null; this.front = null; this.t = FEINDHAUS.erste; }
  get an() { const r = this.raum; return r.einst.spielart === 'gefecht' && r.einst.truppen?.feindhaeuser === true && !!r.welt.innen && !!r.gegner?.front; }
  neuStart() { for (const H of this.liste ?? []) this.abziehen(H); this.liste = null; this.front = null; this.t = FEINDHAUS.erste; }
  // die festen Häuser der Seite N: jenseits der Linie, mit Fenstern; jedes 7. nach Hausnummer
  haeuser() {
    const f = this.raum.gegner.front; if (this.liste && this.front === f) return this.liste;
    for (const H of this.liste ?? []) this.abziehen(H);
    const kand = this.raum.welt.innen.haeuser.filter(h => { const p = h.plan; if (!p || p.halle || p.lager || h.einsturz || !(p.ring?.length >= 3)) return false; return jenseits(f, mitte(h)) >= FEINDHAUS.tief; }).sort((a, b) => a.nr - b.nr);
    this.liste = kand.filter((_, i) => i % FEINDHAUS.jedes === FEINDHAUS.versatz).map(h => ({ h, c: mitte(h), stand: 'leer', zahl: 0, trupp: null }));
    this.front = f; return this.liste;
  }
  schritt(dt) {
    if (!this.an) { if (this.liste) this.neuStart(); return; }
    if ((this.t -= dt) > 0) return; this.t = FEINDHAUS.takt;
    const L = this.haeuser(), bw = [...this.raum.gegner.spieler(SEITE.N).values()], abst = H => bw.reduce((m, q) => Math.min(m, Math.hypot(q.x - H.c.x, q.z - H.c.z)), Infinity);
    const zs = this.raum.zombies;
    for (const H of L) if (H.stand === 'besetzt') {
      const m = [...zs.liste.values()].filter(z => z.trupp === H.trupp && !z.tot);
      if (!m.length) { H.stand = 'geraeumt'; H.trupp = null; continue; }
      if (abst(H) > FEINDHAUS.ruhe && !m.some(z => z.ziel || z.s?.druck > 0)) this.abziehen(H);
    }
    let aktiv = L.filter(H => H.stand === 'besetzt').length; if (aktiv >= FEINDHAUS.max || !bw.length) return;
    const neu = L.filter(H => H.stand === 'leer').map(H => ({ H, d: abst(H) })).filter(o => o.d < FEINDHAUS.aktiv).sort((a, b) => a.d - b.d);
    for (const { H } of neu) { if (aktiv >= FEINDHAUS.max) break; if (this.besetzen(H)) aktiv++; }
  }
  // 2–4 Mann, abwechselnd oben und unten an die Fenster zum Feind; Posten je Mann: drei Fenster seines Geschosses (Wechselstellung)
  besetzen(H) {
    const r = this.raum, k = r.welt.kollision, innen = r.welt.innen, h = H.h;
    const og = h.plan.og ? stellungsPosten(innen, h, 1, k, SEITE.N) : [], eg = stellungsPosten(innen, h, 0, k, SEITE.N);
    if (og.length + eg.length < 2) { H.stand = 'geraeumt'; return false; }   // taugt nicht (keine Fenster)
    const [a, b] = FEINDHAUS.mann, n = H.zahl || a + Math.floor(this.rnd() * (b - a + 1));
    const zs = r.zombies, SW = SEITEN_WAFFEN[SEITE.N], mit = w => artenMit(SEITE.N, SW[w]), t = { ziel: null, art: 'stellung', seit: zs.zeit, haus: h.nr, seite: SEITE.N, feindhaus: true };
    let z0 = 0;
    for (let i = 0; i < n; i++) {
      const oben = og.length && (!eg.length || i % 2 === 0), P = oben ? og : eg, eb = oben ? 1 : 0, j = Math.floor(i / 2);
      const posten = P.map((_, q) => P[(j + q) % P.length]).slice(0, 3), p = posten[0];
      const waffe = i === 1 ? 'mg' : i === 3 && this.rnd() < 0.5 ? 'pzabw' : 'schuetze', art = waehleArt(mit(waffe), () => this.rnd());
      const z = zs.spawn(p.x, p.z, ZOMBIE_TYPEN.indexOf(art), eb, {}, 0); if (!z) continue;
      Object.assign(z, { trupp: t, seite: SEITE.N, blick: p.blick, stellung: { posten, alle: P, i: 0, stoesse: 0, wechselNach: 2 + Math.floor(this.rnd() * 2), feuerAb: FEINDHAUS.feuerAb, deckung: true } }); z0++;
    }
    if (!z0) { H.stand = 'geraeumt'; return false; }
    r.gegner.trupps.push(t); r.gegner.besetzt?.add(h.nr);
    Object.assign(H, { stand: 'besetzt', zahl: z0, trupp: t });
    return true;
  }
  abziehen(H) {
    if (H.stand !== 'besetzt' || !H.trupp) return;
    const zs = this.raum.zombies, g = this.raum.gegner; let n = 0;
    for (const z of [...zs.liste.values()]) if (z.trupp === H.trupp) { if (!z.tot) n++; zs.liste.delete(z.id); }
    const i = g.trupps.indexOf(H.trupp); if (i >= 0) g.trupps.splice(i, 1);
    Object.assign(H, { stand: n ? 'leer' : 'geraeumt', zahl: n, trupp: null });
  }
  // Übersicht (Tests, Testmenü)
  stand() { const L = this.liste ?? []; return { haeuser: L.length, besetzt: L.filter(H => H.stand === 'besetzt').length, geraeumt: L.filter(H => H.stand === 'geraeumt').length }; }
}
const mitte = h => ({ x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 });
