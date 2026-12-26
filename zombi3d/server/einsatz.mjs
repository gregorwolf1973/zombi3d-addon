// 0.99.81 Paket 1 „Einsatz mit Ende“ (Gregor 9.12.: „3 Runden, dann Abschluss-Großangriff“, Niederlage „alle Menschen am Boden“).
// Im Krieg endet ein Einsatz jetzt: Nach `truppen.siegRunden` Runden (server/aufgaben.mjs rundeZaehlen) folgt statt der nächsten Runde der Endkampf –
// ein letzter, verstärkter Großangriff (server/grossangriff.mjs starten(…, { endkampf })). Sieg, wenn höchstens ENDKAMPF.rest der Angreifer übrig sind
// oder die Bundeswehr ENDKAMPF.halten s durchhält. Niederlage, wenn alle Menschen der Bundeswehr zugleich am Boden liegen: NIEDERLAGE.allein s, wenn
// niemand mehr helfen kann, sonst NIEDERLAGE.hilfe s (0.99.183 Gregor: „ich werde wiederbelebt, kämpfe weiter und erscheine plötzlich in der Kirche“ – vorher 25 s,
// der Bot kam zu spät, die Niederlage stand schon fest). Helfen kann, wer von der Bundeswehr steht und ein großes Medikit dafür hat (leben.mjs belebenMit);
// solange jemand gerade wiederbelebt (Fortschritt steigt), ruht die Uhr.
// 24.12. Feldzug (server/feldzug.mjs): Nach dem Sieg geht es im nächsten Gebiet weiter, Texte je Gebiet in gemeinsam/feldzug.mjs.
// Danach das Abschlussbild wie bei der Evakuierung ('abschluss', client/evakklient.mjs) und nach `truppen.siegNeu` s ein neues Spiel. siegRunden 0 = endlos.
import { SEITE } from '../gemeinsam/front.mjs';
import { feldzugText, SCHLUSS } from '../gemeinsam/feldzug.mjs';
import { funk } from './auftraege.mjs';
import { zeit } from './evakuierung.mjs';
import { belebenMit } from './leben.mjs';
import { UNTEN_MAX } from '../gemeinsam/regeln.mjs';

export const ENDKAMPF = { halten: 600, rest: 0.2, versuch: 15, mann: 1.5, panzer: 1 };   // s, Anteil, s zwischen Startversuchen, Faktor Infanterie, Panzer mehr je Stelle
export const NIEDERLAGE = { allein: 3, hilfe: UNTEN_MAX };                                // s (hilfe: so lange wie bis zur Neustart-Frage)

const bw = l => (l.seite ?? SEITE.BW) !== SEITE.N;
export const mensch = l => !l.bot && !l.verwaist && bw(l);

// Endkampf mit eigenem Ziel: Frachter (server/schiff.mjs, Kertsch) oder Raketenstellung (server/raketenstellung.mjs, Wetrowsk), sonst null (Großangriff)
export const endziel = r => (r.schiff?.da ? r.schiff : r.stellung?.da ? r.stellung : null);

export class EinsatzSystem {
  constructor(raum) { this.raum = raum; this.neuStart(); }
  neuStart() { this.phase = this.raum.feldzug?.stand()?.endkampf ? 'endkampf' : 'laeuft'; this.t = 0; this.unten = 0; this.hilfeAlt = null; this.rest = 0; this.ergebnis = null; this.versuchT = 0; this.lauf = null; this.feinde = 0; this.feindeStart = 0; this.zieht = false; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  get T() { return this.raum.einst.truppen ?? {}; }
  get runden() { return Math.max(0, Math.round(Number(this.T.siegRunden) || 0)); }
  // Ein Ende gibt es nur mit Aufträgen und Runden (sonst gäbe es keinen Weg zum Endkampf)
  get an() { return this.krieg && this.runden > 0 && this.T.auftraege !== false && (this.raum.aufgaben?.proRunde ?? 0) > 0; }
  get endkampf() { return this.phase === 'endkampf'; }
  get vorbei() { return this.phase === 'sieg' || this.phase === 'niederlage'; }
  get text() { return this.raum.feldzug?.an ? this.raum.feldzug.text : feldzugText(endziel(this.raum) ? this.raum.einst.level : null); }   // 24.12. Feldzug: eigene Texte je Gebiet
  get neuNach() { return Math.max(5, Number(this.T.siegNeu) || 30); }

  // aus aufgaben.rundeZaehlen: Runde `runde` ist geschafft. true = jetzt beginnt der Endkampf (keine weitere Runde)
  rundeGeschafft(runde) {
    if (!this.an || this.phase !== 'laeuft' || runde < this.runden) return false;
    this.phase = 'endkampf'; this.t = 0; this.versuchT = 0; this.lauf = null;
    funk(this, this.text.funk);
    return true;
  }

  schritt(dt) {
    if (!this.krieg) { if (this.phase !== 'laeuft') this.neuStart(); return; }
    if (this.vorbei) { if (!this.zieht && (this.rest -= dt) <= 0) this.weiter(); return; }
    if (!this.an) { if (this.endkampf) this.neuStart(); return; }   // in der Verwaltung abgeschaltet
    if (this.raum.feldzug?.an && [...this.raum.lauf.values()].some(mensch)) this.raum.feldzug.zaehlen('zeit', dt);
    if (this.niederlagePruefen(dt)) return;
    if (this.endkampf) this.endkampfSchritt(dt);
  }

  // Nach dem Abschlussbild: im Feldzug geht es nach einem Sieg im nächsten Gebiet weiter (der Raum schließt), sonst ein neues Spiel
  weiter() {
    const F = this.raum.feldzug;
    if (this.phase !== 'sieg' || !F?.an) { this.raum.neuesSpiel(); return; }
    this.zieht = true;
    Promise.resolve(F.weiter()).catch(e => { console.error('[feldzug] Gebietswechsel gescheitert:', e?.message ?? e); this.zieht = false; if (this.vorbei && !this.raum.wechsel) this.raum.neuesSpiel(); });
  }

  niederlagePruefen(dt) {
    const alle = [...this.raum.lauf.values()], m = alle.filter(mensch);
    if (!m.length || m.some(l => !l.unten)) { this.unten = 0; this.hilfeAlt = null; return false; }
    const helfer = alle.filter(l => !l.unten && !l.verwaist && bw(l)), kann = helfer.some(h => m.some(u => belebenMit(h, u)));
    const fort = m.reduce((x, u) => x + (u.hilfe ?? 0), 0), wird = this.hilfeAlt != null && fort > this.hilfeAlt + 1e-9; this.hilfeAlt = fort;
    if (wird) return false;   // jemand belebt gerade wieder: Uhr ruht
    this.unten += dt;
    if (this.unten < (kann ? NIEDERLAGE.hilfe : NIEDERLAGE.allein)) return false;
    this.ende(false, m.length > 1 ? 'Alle Mitspieler liegen am Boden – die Stellung ist verloren.' : 'Du liegst am Boden, niemand konnte dir helfen – die Stellung ist verloren.');
    return true;
  }

  endkampfSchritt(dt) {
    const V = endziel(this.raum); if (V) { const e = V.schritt(dt); if (e) this.ende(e.sieg, e.grund ?? this.text.sieg.zerschlagen); return; }   // LVL3 Schiff, LVL4 Raketenstellung statt Großangriff abwehren
    const G = this.raum.grossangriff;
    if (!this.lauf) {
      if (G.lauf || (this.versuchT -= dt) > 0) return;   // ein laufender Großangriff wird erst zu Ende gekämpft
      if (G.starten(null, { endkampf: true })) { this.lauf = G.lauf; this.t = 0; this.feindeStart = this.feinde = this.lauf.stellen.reduce((x, s) => x + s.start, 0); }
      else this.versuchT = ENDKAMPF.versuch;
      this.raum.aufgaben.geaendert = true;
      return;
    }
    this.t += dt;
    const jetzt = G.lauf === this.lauf ? this.lauf.stellen.reduce((x, s) => x + G.staerke(s), 0) : 0;
    if (jetzt !== this.feinde) { this.feinde = jetzt; this.raum.aufgaben.geaendert = true; }
    if (jetzt <= Math.floor(this.feindeStart * ENDKAMPF.rest)) this.ende(true, this.text.sieg.zerschlagen);
    else if (this.t >= ENDKAMPF.halten) this.ende(true, this.text.sieg.gehalten);
  }

  // Zeile für die Auftragsliste (server/aufgaben.mjs ausgabe), solange der Einsatz läuft
  eintrag(A) {
    const n = A.proRunde;
    if (this.endkampf) {
      const V = endziel(this.raum); if (V) return V.eintrag();
      if (!this.lauf) return { id: 'runde', sym: '⚔️', text: 'Endkampf: Der Feind sammelt sich zum letzten Angriff', f: 0, z: 1, ok: 0 };
      const weg = Math.max(0, this.feindeStart - this.feinde), ziel = Math.max(1, this.feindeStart - Math.floor(this.feindeStart * ENDKAMPF.rest));
      return { id: 'runde', sym: '⚔️', text: `${this.text.zeile} – oder durchhalten (${zeit(ENDKAMPF.halten - this.t)})`, f: Math.min(weg, ziel), z: ziel, ok: 0 };
    }
    if (this.vorbei) return null;
    return { id: 'runde', sym: '🎖️', text: A.runde >= this.runden ? `Runde ${A.runde} von ${this.runden}: erfüllte Aufträge bis zum Endkampf` : `Runde ${A.runde} von ${this.runden}: erfüllte Aufträge bis zur nächsten`, f: A.erfuellt % n, z: n, ok: 0 };
  }

  ende(sieg, grund) {
    const r = this.raum, sids = [...r.lauf].filter(([, l]) => mensch(l)).map(([s]) => s);
    this.phase = sieg ? 'sieg' : 'niederlage'; this.rest = this.neuNach; this.unten = 0;
    const F = r.feldzug?.an ? r.feldzug : null, nach = sieg ? F?.weiterText() ?? null : null, rest = F && !sieg ? F.niederlage() : null;   // 24.12. Feldzug: Niederlage kostet einen Auftrag
    const rueck = sieg && F && nach === null ? F.rueckblick() : null; if (rueck) this.rest = Math.max(this.rest, SCHLUSS.zeit);   // letztes Gebiet: Schlussbild, Zeit zum Lesen
    const verlust = rest === null ? '' : ` Das kostet euch einen erfüllten Auftrag (jetzt ${rest} von ${F.runden * F.proRunde}).`;   // … und das steht jetzt auch da
    console.log(`[einsatz] ${this.phase}: ${grund}${verlust}`);
    if (sieg) r.punkte?.evakuiert(sids);   // die Spalte „Evakuiert“ heißt im Krieg „Sieg“ (client/punkteklient.mjs)
    r.punkte?.sichern(); r.punkte?.senden();
    this.ergebnis = { sieg, krieg: 1, titel: rueck ? SCHLUSS.titel : sieg ? this.text.sieg.titel : '💀 Niederlage', grund, ...(F && sieg ? { feldzug: nach ?? '' } : {}), ...(rueck ? { rueck } : {}), text: grund + verlust, gerettet: [], zurueck: [] };
    funk(this, sieg ? `Sieg! ${grund} Gut gemacht. Ende.` : `${grund}${verlust} Rückzug! Ende.`);
    r.aufgaben.geaendert = true;
    r.broadcast('abschluss', this.abschluss());
  }
  abschluss() { return { ...this.ergebnis, neuIn: Math.max(0, Math.ceil(this.rest)), punkte: this.raum.punkte?.zeilen() ?? [] }; }
  beitritt(client) {
    if (this.vorbei && this.ergebnis) client.send('abschluss', this.abschluss());
    else if (this.raum.feldzug?.an && !this.raum.aufgaben.erfuellt) client.send('meldung', `📻 ${this.text.titel}. ${this.text.lage}`);   // 24.12. Feldzug: Lage zu Beginn eines Gebiets
  }
}
