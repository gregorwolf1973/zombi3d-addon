// LVL3 Kertsch (24.12. Gregor: „Ziel Feind zurückdrängen und das Schiff zerstören, bevor der Feind fliehen kann“): der Endkampf am Frachter.
// Statt des Großangriffs auf unsere Linie (server/einsatz.mjs) heißt es im Gebiet mit Schiff (hafen.json, gemeinsam/hafen.mjs): Der Feind will über See entkommen.
// Weg 1: drei Sprengladungen an Bord anbringen (E, VERSENKEN.laden s), danach VERSENKEN.zuender s bis zur Sprengung – runter vom Schiff.
// Weg 2: den Rumpf mit Panzerkanone oder Panzerfaust zerschießen (nur Treffer von Spielern zählen, sonst erledigen es die eigenen Panzer allein).
// Läuft die Zeit ab (truppen.schiffMin), läuft das Schiff aus: Niederlage. Nachricht an alle: 'schiff' [Phase, Ladungen (Bits), Rumpf 0–100, Rest s]
import { SEITE } from '../gemeinsam/front.mjs';
import { SCHIFF as S, LADUNGEN, schiffPunkt, schiffLage, amSchiff, schiffWeg } from '../gemeinsam/hafen.mjs';
import { aktionStarten } from './aktionen.mjs';
import { funk, bwSpieler, angriffsTrupp, hinterhaltAn } from './auftraege.mjs';
import { zeit } from './evakuierung.mjs';

export const PHASE = { liegt: 0, kampf: 1, zuender: 2, sinkt: 3, gesunken: 4, ausgelaufen: 5 };
// laden/zuender/sinkt: s; nah: m zur Stelle; Schaden am Rumpf (von 100) je Treffer; wache: [u, v, Mann] auf dem Vordeck, auf dem Achterdeck und am Kai; welle: s zwischen den Verstärkungen
export const VERSENKEN = { minuten: 15, laden: 5, nah: 2.2, zuender: 40, sinkt: 14, treffer: { kanone: 12, rakete: 10, mk: 0.6 }, wache: [[33, 0, 5], [-36, 7.4, 4], [-22, 19, 6], [14, 20, 6]], welle: 75, mann: 6, hoechstens: 30, warnen: [600, 300, 120, 60, 30],
  knall: { radius: 15, soldat: 600, spieler: 220 } };

export class SchiffSystem {
  constructor(raum) { this.raum = raum; this.neuStart(true); }
  get s() { return this.raum.welt.gelaende.schiff ?? null; }
  get da() { return !!this.s && !this.s.kulisse && this.raum.einst.spielart === 'gefecht'; }   // LVL4: der Frachter in Wetrowsk ist nur Kulisse
  get zeitGesamt() { return Math.max(3, Number(this.raum.einst.truppen?.schiffMin) || VERSENKEN.minuten) * 60; }
  neuStart(erst = false) {
    this.phase = 'liegt'; this.ladungen = LADUNGEN.map(() => 0); this.rumpf = 100; this.rest = 0; this.wellen = 0; this.trupps = []; this.gewarnt = 0; this.sendT = 0;
    if (this.s) { schiffWeg(this.raum.welt.gelaende, this.raum.welt.kollision, false); if (!erst) this.senden(); }
  }
  zeile() { return [PHASE[this.phase], this.ladungen.reduce((a, l, i) => a | (l ? 1 << i : 0), 0), Math.round(this.rumpf), Math.max(0, Math.ceil(this.rest))]; }
  senden() { this.raum.broadcast('schiff', this.zeile()); if (this.raum.aufgaben) this.raum.aufgaben.geaendert = true; }
  beitritt(client) { if (this.s) client.send('schiff', this.zeile()); }

  // Beginn des Endkampfs (server/einsatz.mjs)
  starten() {
    this.phase = 'kampf'; this.rest = this.zeitGesamt; this.wellen = VERSENKEN.welle; const A = this.raum.aufgaben;
    for (const [u, v, n] of VERSENKEN.wache) { const [x, z] = schiffPunkt(this.s, u, v), t = hinterhaltAn(A, { x, z }, n); if (t) this.trupps.push(t); }
    this.senden();
  }
  // je Takt im Endkampf → null | { sieg, grund }
  schritt(dt) {
    if (this.phase === 'liegt') this.starten();
    this.rest -= dt; if ((this.sendT -= dt) <= 0) { this.sendT = 5; this.senden(); }
    if (this.phase === 'kampf') {
      const w = VERSENKEN.warnen, n = w.filter(q => this.rest <= q && q < this.zeitGesamt).length;
      if (n > this.gewarnt) { this.gewarnt = n; funk(this, `Der Frachter macht die Leinen los in ${zeit(w[n - 1])}. Beeilt euch! Ende.`); }
      if ((this.wellen -= dt) <= 0) { this.wellen = VERSENKEN.welle; this.verstaerkung(); }
      if (this.rest <= 0) return this.auslaufen();
    } else if (this.phase === 'zuender') { if (this.rest <= 0) this.untergang(); } else if (this.phase === 'sinkt' && this.rest <= 0) { this.phase = 'gesunken'; this.senden(); return { sieg: true, grund: null }; }
    return null;
  }
  get rnd() { return this.zufall ?? this.raum.aufgaben.rnd; } set rnd(f) { this.zufall = f; }   // setzbar für Tests mit festem Zufall
  verstaerkung() {
    const da = this.raum.gegner.soldaten(SEITE.N).filter(z => !z.tot && z.lp > 0 && Math.hypot(z.x - this.s.x, z.z - this.s.z) < 160).length; if (da >= VERSENKEN.hoechstens) return;
    const [x, z] = schiffPunkt(this.s, S.gang.u[1], S.breit / 2 + S.gang.l + 3), t = angriffsTrupp(this.raum.aufgaben, { x, z }, VERSENKEN.mann, 0, [70, 130]); if (t) this.trupps.push(t);
  }

  // ---- Weg 1: Sprengladungen
  stelle(i) { const l = LADUNGEN[i], [x, z] = schiffPunkt(this.s, l.u, l.v); return { x, z }; }
  ladungStart(sid, i) {
    const l = this.raum.lauf.get(sid); i = Number(i);
    if (this.phase !== 'kampf' || !LADUNGEN[i] || this.ladungen[i] || !l || l.unten || l.fz != null || l.aktion || (l.seite ?? 'bw') === 'n') return false;
    const p = this.stelle(i); if (Math.hypot(p.x - l.x, p.z - l.z) > VERSENKEN.nah + 0.5) return false;
    return aktionStarten(this.raum, sid, 'ladung', VERSENKEN.laden, { nr: i });
  }
  ladungFertig(sid, i) {
    if (this.phase !== 'kampf' || !LADUNGEN[i] || this.ladungen[i]) return; this.ladungen[i] = 1; const n = this.ladungen.filter(Boolean).length;
    if (n < LADUNGEN.length) funk(this, `Sprengladung im Bereich ${LADUNGEN[i].name} sitzt, ${n} von ${LADUNGEN.length}. Ende.`);
    else this.scharf(VERSENKEN.zuender, `Alle Ladungen sind scharf. Runter vom Schiff, ihr habt ${VERSENKEN.zuender} Sekunden! Ende.`);
    this.senden();
  }
  scharf(s, text) { this.phase = 'zuender'; this.rest = s; funk(this, text); this.senden(); }

  // ---- Weg 2: Treffer von Spielern (art: 'kanone' | 'rakete' | 'mk') an Rumpf oder Aufbau
  treffer(x, y, z, art, von) {
    if (this.phase !== 'kampf' || von == null || !this.raum.lauf.has(von) || (this.raum.lauf.get(von).seite ?? 'bw') === 'n') return false;
    const meer = this.raum.welt.gelaende.meer; if (!amSchiff(this.s, x, z, 0.8) || y < meer - 1.5 || y > meer + 26) return false;
    const vor = this.rumpf; this.rumpf = Math.max(0, vor - (VERSENKEN.treffer[art] ?? 0)); if (this.rumpf === vor) return false;
    if (this.rumpf <= 0) this.scharf(4, 'Der Rumpf ist aufgerissen, der Frachter sinkt! Weg vom Kai! Ende.');
    else if (Math.floor(vor / 25) !== Math.floor(this.rumpf / 25) || art !== 'mk') this.senden();
    return true;
  }

  // ---- Ende
  anKai(alle) {   // wer noch an Bord ist, steht danach neben der nächsten Gangway auf dem Kai
    const r = this.raum; for (const [sid, l] of r.lauf) { if (l.fz != null || !amSchiff(this.s, l.x, l.z, 0.5)) continue; const [u] = schiffLage(this.s, l.x, l.z), g = S.gang.u.reduce((a, b) => (Math.abs(b - u) < Math.abs(a - u) ? b : a)), [x, z] = schiffPunkt(this.s, g + (r.lauf.size > 1 ? this.rnd() * 3 - 1.5 : 0), S.breit / 2 + S.gang.l + 3); l.x = x; l.z = z; l.queue && (l.queue.length = 0); alle?.(sid, l); }
    for (const m of [...r.zombies.liste.values()]) if (!m.tot && amSchiff(this.s, m.x, m.z, 0.5)) r.zombies.treffer(m, 1e6, this.s.x, this.s.z, null);
  }
  untergang() {
    const r = this.raum, y = r.welt.gelaende.meer + S.deck;
    LADUNGEN.forEach((_, i) => { const p = this.stelle(i); r.einschlaege.ausloesen(p.x, y, p.z, 3); r.einschlaege.sprengen(p.x, p.z, VERSENKEN.knall, null, 'Sprengladung auf dem Schiff'); });
    this.anKai(); schiffWeg(r.welt.gelaende, r.welt.kollision, true); this.phase = 'sinkt'; this.rest = VERSENKEN.sinkt; this.senden();
  }
  auslaufen() {
    this.anKai(); schiffWeg(this.raum.welt.gelaende, this.raum.welt.kollision, true); this.phase = 'ausgelaufen'; this.rest = 0; this.senden();
    return { sieg: false, grund: 'Das Schiff ist ausgelaufen, der Feind ist über See entkommen.' };
  }

  // Zeile der Auftragsliste: Ziel ist die nächste freie Stelle
  eintrag() {
    const n = this.ladungen.filter(Boolean).length, z = LADUNGEN.length;
    if (this.phase === 'zuender' || this.phase === 'sinkt') return { id: 'runde', sym: '💥', text: this.phase === 'sinkt' ? 'Das Schiff sinkt' : `Runter vom Schiff! Sprengung in ${Math.max(0, Math.ceil(this.rest))} s`, f: z, z, ok: 0 };
    const sp = bwSpieler({ raum: this.raum })[0], frei = LADUNGEN.map((_, i) => i).filter(i => !this.ladungen[i]).map(i => this.stelle(i)).sort((a, b) => (sp ? Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z) : 0))[0];
    return { id: 'runde', sym: '🚢', text: `Versenkt das Schiff: Sprengladungen an Bord anbringen${this.rumpf < 100 ? ` oder weiter beschießen (Rumpf ${Math.round(this.rumpf)} %)` : ' oder mit Panzer und Panzerfaust beschießen'} – es läuft aus in ${zeit(this.rest)}`, f: n, z, ok: 0, ...(frei ? { ort: [Math.round(frei.x * 10) / 10, Math.round(frei.z * 10) / 10] } : {}) };
  }
  // Ziel für die Bots (server/botauftrag.mjs)
  botZiel() { if (this.phase !== 'kampf') return null; const e = this.eintrag(); return e.ort ? { x: e.ort[0], z: e.ort[1] } : null; }
}
