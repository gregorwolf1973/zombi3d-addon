// LVL4 Wetrowsk (26.12.): der Endkampf an der Raketenstellung über der Stadt, Gegenstück zum Frachter in Kertsch (server/schiff.mjs, gleiche Schnittstelle, gemeinsam/raketenstellung.mjs).
// Weg 1: an beiden Startfahrzeugen und am Leitstand Sprengladungen anbringen (E), RAKETEN.zuender s bis zur Sprengung.
// Weg 2: die Ziele mit Panzerkanone, Panzerfaust oder Maschinenkanone zerschießen (nur Treffer von Spielern). Ein zerstörtes Ziel zählt wie eine Ladung; sind alle drei zerschossen, geht es sofort hoch.
// Läuft die Zeit ab (truppen.schiffMin), starten die Raketen: Niederlage. Nachricht an alle: 'raketen' [Phase, Ladungen (Bits), [Zustand 0–100 je Ziel], Rest s]
import { SEITE } from '../gemeinsam/front.mjs';
import { stellungPlan } from '../gemeinsam/raketenstellung.mjs';
import { aktionStarten } from './aktionen.mjs';
import { funk, bwSpieler, angriffsTrupp, hinterhaltAn } from './auftraege.mjs';
import { zeit } from './evakuierung.mjs';

export const PHASE = { liegt: 0, kampf: 1, zuender: 2, brennt: 3, zerstoert: 4, gestartet: 5 };
// laden/zuender/brennt/start: s (start: so lange sieht man die Raketen steigen, bevor es verloren ist); Schaden je Treffer; wache: [dx zur Mitte, dz zur Bunkerfront, Mann]
export const RAKETEN = { minuten: 15, laden: 5, nah: 2.2, zuender: 40, brennt: 10, start: 9, treffer: { kanone: 34, rakete: 34, mk: 3 }, wache: [[-18, 24, 5], [18, 24, 5], [-37, 47, 5], [31, 48, 5]], welle: 75, mann: 6, hoechstens: 30, warnen: [600, 300, 120, 60, 30],
  knall: { radius: 15, soldat: 600, spieler: 220 } };

export class RaketenStellung {
  constructor(raum) { this.raum = raum; this.neuStart(true); }
  get T() { return this.raum.welt.gelaende.terrasse ?? null; }
  get P() { const T = this.T; if (!T) return null; if (this.planT !== T) { this.planT = T; this.plan = stellungPlan(T); } return this.plan; }
  get da() { return !!this.T && this.raum.einst.spielart === 'gefecht'; }
  get zeitGesamt() { return Math.max(3, Number(this.raum.einst.truppen?.schiffMin) || RAKETEN.minuten) * 60; }
  neuStart(erst = false) {
    this.phase = 'liegt'; this.ladungen = [0, 0, 0]; this.zustand = [100, 100, 100]; this.rest = 0; this.wellen = 0; this.trupps = []; this.gewarnt = 0; this.sendT = 0;
    if (!erst && this.T) this.senden();
  }
  zeile() { return [PHASE[this.phase], this.ladungen.reduce((a, l, i) => a | (l ? 1 << i : 0), 0), this.zustand.map(Math.round), Math.max(0, Math.ceil(this.rest))]; }
  senden() { this.raum.broadcast('raketen', this.zeile()); if (this.raum.aufgaben) this.raum.aufgaben.geaendert = true; }
  beitritt(client) { if (this.T) client.send('raketen', this.zeile()); }
  erledigt(i) { return !!this.ladungen[i] || this.zustand[i] <= 0; }

  // Beginn des Endkampfs (server/einsatz.mjs)
  starten() {
    this.phase = 'kampf'; this.rest = this.zeitGesamt; this.wellen = RAKETEN.welle;
    for (const [dx, dz, n] of RAKETEN.wache) { const t = hinterhaltAn(this.raum.aufgaben, { x: this.P.cx + dx, z: this.P.zf + dz }, n); if (t) this.trupps.push(t); }
    this.senden();
  }
  // je Takt im Endkampf → null | { sieg, grund }
  schritt(dt) {
    if (this.phase === 'liegt') this.starten();
    this.rest -= dt; if ((this.sendT -= dt) <= 0) { this.sendT = 5; this.senden(); }
    if (this.phase === 'kampf') {
      const w = RAKETEN.warnen, n = w.filter(q => this.rest <= q && q < this.zeitGesamt).length;
      if (n > this.gewarnt) { this.gewarnt = n; funk(this, `Die Raketen starten in ${zeit(w[n - 1])}. Beeilt euch! Ende.`); }
      if ((this.wellen -= dt) <= 0) { this.wellen = RAKETEN.welle; this.verstaerkung(); }
      if (this.rest <= 0) { this.phase = 'gestartet'; this.rest = RAKETEN.start; funk(this, 'Raketenstart! Sie schießen! Ende.'); this.senden(); }
    } else if (this.phase === 'zuender') { if (this.rest <= 0) this.sprengung(); }
    else if (this.phase === 'brennt') { if (this.rest <= 0) { this.phase = 'zerstoert'; this.senden(); return { sieg: true, grund: null }; } }
    else if (this.phase === 'gestartet' && this.rest <= 0) { this.rest = 0; return { sieg: false, grund: 'Die Raketen sind gestartet. Wir kamen zu spät.' }; }
    return null;
  }
  get rnd() { return this.zufall ?? this.raum.aufgaben.rnd; } set rnd(f) { this.zufall = f; }   // setzbar für Tests mit festem Zufall
  verstaerkung() {
    const o = { x: this.P.cx, z: this.P.zf + 30 }, da = this.raum.gegner.soldaten(SEITE.N).filter(z => !z.tot && z.lp > 0 && Math.hypot(z.x - o.x, z.z - o.z) < 160).length; if (da >= RAKETEN.hoechstens) return;
    const t = angriffsTrupp(this.raum.aufgaben, o, RAKETEN.mann, 0, [70, 130]); if (t) this.trupps.push(t);
  }

  // ---- Weg 1: Sprengladungen
  stelle(i) { const { x, z } = this.P.stellen[i]; return { x, z }; }
  ladungStart(sid, i) {
    const l = this.raum.lauf.get(sid); i = Number(i);
    if (this.phase !== 'kampf' || !this.P.stellen[i] || this.erledigt(i) || !l || l.unten || l.fz != null || l.aktion || (l.seite ?? 'bw') === 'n') return false;
    const p = this.stelle(i); if (Math.hypot(p.x - l.x, p.z - l.z) > RAKETEN.nah + 0.5) return false;
    return aktionStarten(this.raum, sid, 'ladung', RAKETEN.laden, { nr: i });
  }
  ladungFertig(sid, i) {
    if (this.phase !== 'kampf' || !this.P.stellen[i] || this.erledigt(i)) return; this.ladungen[i] = 1; this.weiter(`Sprengladung am Ziel ${this.P.stellen[i].name} sitzt`); this.senden();
  }
  // nach jedem erledigten Ziel: Meldung oder Ende des Kampfs
  weiter(text) {
    const n = [0, 1, 2].filter(i => this.erledigt(i)).length;
    if (n < 3) funk(this, `${text}, ${n} von 3. Ende.`);
    else if (this.zustand.every(z => z <= 0)) { funk(this, 'Alle Ziele zerstört, die Stellung fliegt in die Luft! Ende.'); this.sprengung(); }
    else { this.phase = 'zuender'; this.rest = RAKETEN.zuender; funk(this, `Alle Ladungen sind scharf. Weg von der Stellung, ihr habt ${RAKETEN.zuender} Sekunden! Ende.`); }
  }

  // ---- Weg 2: Treffer von Spielern (art: 'kanone' | 'rakete' | 'mk') an einem der Fahrzeuge
  treffer(x, y, z, art, von) {
    if (this.phase !== 'kampf' || von == null || !this.raum.lauf.has(von) || (this.raum.lauf.get(von).seite ?? 'bw') === 'n') return false;
    const i = this.P.fahrzeuge.findIndex(f => Math.abs(x - f.x) <= f.b / 2 + 0.9 && Math.abs(z - f.z) <= f.l / 2 + 0.9); if (i < 0 || this.zustand[i] <= 0) return false;
    const boden = this.raum.welt.gelaende.terrainAn(x, z), f = this.P.fahrzeuge[i]; if (y < boden - 1.5 || y > boden + f.h + 2.5) return false;
    const vor = this.zustand[i], schaden = RAKETEN.treffer[art] ?? 0; if (!schaden) return false;
    this.zustand[i] = Math.max(0, vor - schaden);
    if (this.zustand[i] <= 0) { this.weiter(`Ziel ${this.P.stellen[i].name} brennt`); this.senden(); }
    else if (art !== 'mk' || Math.floor(vor / 25) !== Math.floor(this.zustand[i] / 25)) this.senden();
    return true;
  }

  // ---- Ende: wer noch auf der Terrasse steht, nimmt Schaden; versetzt wird niemand
  sprengung() {
    const r = this.raum;
    this.P.stellen.forEach(p => { const y = r.welt.gelaende.terrainAn(p.x, p.z); r.einschlaege.ausloesen(p.x, y + 1, p.z, 3); r.einschlaege.sprengen(p.x, p.z, RAKETEN.knall, null, 'Sprengung der Raketenstellung'); });
    this.phase = 'brennt'; this.rest = RAKETEN.brennt; this.senden();
  }

  // Zeile der Auftragsliste: Ziel ist das nächste offene
  eintrag() {
    const n = [0, 1, 2].filter(i => this.erledigt(i)).length, z = 3;
    if (this.phase !== 'kampf' && this.phase !== 'liegt') {
      const text = this.phase === 'zuender' ? `Weg von der Stellung! Sprengung in ${Math.max(0, Math.ceil(this.rest))} s` : this.phase === 'gestartet' ? 'Die Raketen sind gestartet' : 'Die Raketenstellung brennt';
      return { id: 'runde', sym: '💥', text, f: n, z, ok: 0 };
    }
    const sp = bwSpieler({ raum: this.raum })[0], frei = [0, 1, 2].filter(i => !this.erledigt(i)).map(i => this.stelle(i)).sort((a, b) => (sp ? Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z) : 0))[0];
    return { id: 'runde', sym: '🚀', text: `Zerstört die Raketenstellung: Sprengladungen anbringen oder mit Panzer und Panzerfaust beschießen – Start in ${zeit(this.rest)}`, f: n, z, ok: 0, ...(frei ? { ort: [Math.round(frei.x * 10) / 10, Math.round(frei.z * 10) / 10] } : {}) };
  }
  // Ziel für die Bots (server/botauftrag.mjs)
  botZiel() { if (this.phase !== 'kampf') return null; const e = this.eintrag(); return e.ort ? { x: e.ort[0], z: e.ort[1] } : null; }
}
