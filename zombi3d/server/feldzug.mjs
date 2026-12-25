// 24.12. Feldzug im Krieg: Level nacheinander (Reihenfolge und Schalter der Level: Einstellungen levelFolge). Der Fortschritt im Gebiet (erfüllte Aufträge, daraus Runde und
// Endkampf) liegt in feldzug.json neben den Einstellungen und übersteht das Schließen des Raums, Neustart und Update. Gewonnener Endkampf (server/einsatz.mjs) → nächstes
// Gebiet; nach dem letzten beginnt der Feldzug von vorn. Eine Niederlage kostet einen Auftrag. Den Wechsel der Welt im laufenden Server macht server/index.mjs (wechseln).
import { jsonLesen, jsonSchreiben } from './jsonspeicher.mjs';
import { katalogEintrag } from '../gemeinsam/levelkatalog.mjs';
import { feldzugText, frontAbstand, frontVor } from '../gemeinsam/feldzug.mjs';

const zahl = x => Math.max(0, Math.round(Number(x) || 0));

export class Feldzug {
  // einst(): laufende Einstellungen; folge(): aktive Level in Reihenfolge; wechseln(id, { neu }): Welt tauschen (Promise)
  constructor({ datei = null, einst, folge, wechseln }) {
    Object.assign(this, { datei, einst, folge, wechseln });
    const d = jsonLesen(datei); this.d = { level: typeof d?.level === 'string' ? d.level : null, erfuellt: zahl(d?.erfuellt) };
  }
  get T() { return this.einst().truppen ?? {}; }
  get level() { return this.einst().level; }
  get runden() { return zahl(this.T.siegRunden); }
  get proRunde() { return zahl(this.T.rundeAuftraege); }
  get an() { const f = this.folge(); return this.einst().spielart === 'gefecht' && this.T.feldzug !== false && this.T.auftraege !== false && this.runden > 0 && this.proRunde > 0 && f.length > 1 && f.includes(this.level); }
  get text() { return feldzugText(this.level); }

  // Stand im laufenden Gebiet: { erfuellt, runde, endkampf } – null, wenn kein Feldzug gespielt wird
  stand() {
    if (!this.an) return null;
    const n = this.proRunde, R = this.runden, erfuellt = Math.min(n * R, this.d.level === this.level ? this.d.erfuellt : 0), endkampf = erfuellt >= n * R;
    return { erfuellt, runde: endkampf ? R : 1 + Math.floor(erfuellt / n), endkampf };
  }
  merken(erfuellt) { if (this.an) this.setzen(this.level, erfuellt); }
  setzen(level, erfuellt) { this.d = { level, erfuellt: zahl(erfuellt) }; jsonSchreiben(this.datei, this.d); }
  // Liefert den neuen Stand, wenn ein erfüllter Auftrag verloren geht, sonst null
  niederlage() { const s = this.stand(); if (!s?.erfuellt) return null; this.merken(s.erfuellt - 1); return s.erfuellt - 1; }

  // nächstes Gebiet nach dem laufenden; null = das laufende ist das letzte
  naechstes() { const f = this.folge(); return f[f.indexOf(this.level) + 1] ?? null; }
  // Abschlussbild: wohin geht es weiter?
  weiterText() { const n = this.naechstes(); return n ? katalogEintrag(n).name : null; }
  async weiter() {
    const n = this.naechstes(), ziel = n ?? this.folge()[0]; this.setzen(ziel, 0);
    await this.wechseln(ziel, { neu: !n });
  }
  // Demarkationslinie: in Gebieten mit `zurueck` rückt sie je Runde näher (basis = eingestellter Abstand)
  linie(basis, runde) { if (this.an && this.text.vor) return frontVor(Math.max(basis, this.text.basis ?? 0), runde, this.runden, this.text.vor); return this.an && this.text.zurueck ? frontAbstand(basis, runde, this.runden, zahl(this.T.feldzugFront)) : basis; }

  // für /info (Startseite)
  info() {
    const s = this.stand(); if (!s) return null;
    const f = this.folge(), t = this.text;
    return { nr: f.indexOf(this.level) + 1, von: f.length, titel: t.titel, lage: t.lage, runde: s.runde, runden: this.runden, erfuellt: s.erfuellt, ziel: this.runden * this.proRunde, endkampf: s.endkampf };
  }
}
