// 19.12.2026 Geplauder der Soldaten (gemeinsam/geplauder.mjs): nur Spielart Gefecht. Je Spieler (kein Bot) einmal je Sekunde: Ist ein Feind näher als GP.kampf m,
// gilt „gefecht“; ist danach GP.ruhe s lang keiner mehr da, kommt einmal „danach“; sonst „leise“ (Patrouille, Bereitstellung). Sprecher sind eigene Soldaten
// (Trupps, Streifen) und Bots derselben Seite, die nah genug am Spieler und beieinander stehen. Jede Zeile geht einzeln an alle Spieler der Seite in Hörweite
// des Sprechers ('gp' [Wechsel, Zeile, x cm, z cm]); die Gegenseite hört nichts. Ein Wechsel wiederholt sich erst, wenn alle seiner Art einmal dran waren.
import { WECHSEL, GP, UA_RUF, zeilenDauer } from '../gemeinsam/geplauder.mjs';
import { istUkrainer } from '../gemeinsam/gegner.mjs';
import { SEITE } from '../gemeinsam/front.mjs';

const zuf = ([a, b], rnd) => a + rnd() * (b - a);
const ab = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const seiteVon = o => o.seite ?? SEITE.BW;

export class GeplauderSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.t = 0; this.pruefT = 0; this.hoerer = new Map(); this.stapel = {}; this.laufend = []; }

  aktiv() { return this.raum.einst?.spielart === 'gefecht'; }

  // eigene Kämpfer der Seite (Soldaten und Bots), die reden können
  sprecher(seite) {
    const r = this.raum, l = [];
    for (const z of r.zombies?.liste?.values() ?? []) if (z.soldat && !z.tot && !z.gefangen && seiteVon(z) === seite && !istUkrainer(z)) l.push(z);   // Ukrainer reden nicht deutsch mit
    for (const b of r.lauf?.values() ?? []) if (b.bot && !b.unten && b.fz == null && !b.anBord && seiteVon(b) === seite) l.push(b);
    return l;
  }
  feindNah(l, seite) {
    for (const z of this.raum.zombies?.liste?.values() ?? []) if (z.soldat && !z.tot && !z.gefangen && seiteVon(z) !== seite && ab(z, l) <= GP.kampf) return true;
    return false;
  }
  // Ruf der Ukrainer nahe dem Ort `ort` (Spieler oder Auftrag); true = einer ruft
  uaRuf(ort, chance) {
    if (!this.aktiv() || this.t < (this.uaAb ?? 0) || this.rnd() > chance) return false;
    const alle = [...(this.raum.zombies?.liste?.values() ?? [])].filter(z => istUkrainer(z) && !z.tot && !z.gefangen && ab(z, ort) <= UA_RUF.weite); if (!alle.length) return false;
    const a = alle[Math.floor(this.rnd() * alle.length)]; this.uaSenden(a, 0); this.uaAb = this.t + UA_RUF.pause * (1 + this.rnd());
    const b = alle.filter(z => z !== a && ab(z, a) <= UA_RUF.antwortNah).sort((p, q) => ab(p, a) - ab(q, a))[0]; if (b && this.rnd() < UA_RUF.antwort) this.uaAntwort = { z: b, um: this.t + UA_RUF.antwortNach };
    return true;
  }
  uaSenden(z, art) {
    const m = [art, Math.floor(this.rnd() * UA_RUF.fassungen[art]), Math.round(z.x * 100), Math.round(z.z * 100)]; this.raum.geplaudert?.push(['ua', ...m]);
    for (const c of this.raum.clients ?? []) { const l = this.raum.lauf?.get(c.sessionId); if (l && !l.bot && ab(l, z) <= UA_RUF.weite) c.send('ua', m); }
  }
  // nächster Wechsel der Art mit höchstens n Zeilen (gemischter Stapel je Art)
  ziehen(art, n) {
    let s = this.stapel[art];
    if (!s?.length) { s = this.stapel[art] = WECHSEL.map((w, i) => i).filter(i => WECHSEL[i][1] === art); for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; } }
    const k = s.findIndex(i => WECHSEL[i][2].length <= n); if (k < 0) return -1;
    return s.splice(k, 1)[0];
  }
  starten(l, seite, art) {
    const alle = this.sprecher(seite).filter(s => s !== l && ab(s, l) <= GP.hoeren[art] * 0.8);
    if (alle.length < 2) return false;
    const a = alle[Math.floor(this.rnd() * alle.length)];
    const rest = alle.filter(s => s !== a && ab(s, a) <= GP.paar[art]).sort((p, q) => ab(p, a) - ab(q, a));
    if (!rest.length) return false;
    const nr = this.ziehen(art, 1 + rest.length); if (nr < 0) return false;
    const reden = [a, ...rest].slice(0, WECHSEL[nr][2].length);
    this.laufend.push({ nr, art, seite, reden, zeile: 0, naechst: this.t, hoerer: new Set() });
    return true;
  }
  // fällige Zeilen senden; fällt ein Sprecher aus, endet der Wechsel
  zeilenSenden() {
    const r = this.raum;
    this.laufend = this.laufend.filter(w => {
      if (this.t < w.naechst) return true;
      const s = w.reden[w.zeile];
      if (!s || s.tot || s.unten || s.gefangen) return false;
      const m = [w.nr, w.zeile, Math.round(s.x * 100), Math.round(s.z * 100)];
      for (const c of r.clients ?? []) {
        const l = r.lauf?.get(c.sessionId);
        if (!l || l.bot || seiteVon(l) !== w.seite || ab(l, s) > GP.hoeren[w.art]) continue;
        c.send('gp', m); w.hoerer.add(c.sessionId);
        const h = this.hoerer.get(c.sessionId); if (h) h.naechst = Math.max(h.naechst, this.t + zuf(GP.pause[w.art], this.rnd));
      }
      r.geplaudert?.push(m);   // Tests
      w.naechst = this.t + zeilenDauer(WECHSEL[w.nr][0], w.zeile) + zuf(GP.luecke, this.rnd);
      return ++w.zeile < w.reden.length;
    });
  }
  schritt(dt) {
    if (!this.aktiv()) { this.laufend = []; return; }
    this.t += dt; this.zeilenSenden();
    if (this.uaAntwort && this.t >= this.uaAntwort.um) { const z = this.uaAntwort.z; this.uaAntwort = null; if (!z.tot && !z.gefangen) this.uaSenden(z, 1); }
    if ((this.pruefT -= dt) > 0) return; this.pruefT = 1;
    const r = this.raum, belegt = new Set(this.laufend.flatMap(w => [...w.hoerer]));
    for (const c of r.clients ?? []) {
      const sid = c.sessionId, l = r.lauf?.get(sid); if (!l || l.bot) continue;
      let h = this.hoerer.get(sid); if (!h) this.hoerer.set(sid, h = { naechst: this.t + GP.erst, kampf: false, ende: -1e9, danach: false });
      const seite = seiteVon(l);
      const feind = this.feindNah(l, seite);
      if (feind) { if (!h.kampf) { h.kampf = true; h.danach = false; h.naechst = Math.min(h.naechst, this.t + 4 + this.rnd() * 6); } h.ende = this.t; }
      else if (h.kampf && this.t - h.ende >= GP.ruhe) { h.kampf = false; h.danach = true; h.naechst = this.t + 2; }
      if (h.danach && this.t - h.ende > GP.danachBis) h.danach = false;
      if (l.unten || this.t < h.naechst || belegt.has(sid) || (h.kampf && !feind)) continue;   // eben noch Gefecht: still, bis es ruhig ist
      const art = h.kampf ? 'gefecht' : h.danach ? 'danach' : 'leise';
      if (art === 'danach' && this.uaRuf(l, UA_RUF.nachGefecht)) { h.danach = false; h.naechst = this.t + 6; continue; }
      if (this.starten(l, seite, art)) { if (art === 'danach') h.danach = false; h.naechst = this.t + 5; belegt.add(sid); }   // die gesendeten Zeilen schieben die nächste Pause hinaus
      else h.naechst = this.t + 5;
    }
    for (const sid of this.hoerer.keys()) if (!r.lauf?.has(sid)) this.hoerer.delete(sid);
  }
}
