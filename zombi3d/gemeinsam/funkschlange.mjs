// Funk-Warteschlange (Gregor 8.12.): höchstens EIN Funkspruch gleichzeitig (Text und Stimme), danach mindestens PAUSE_MS Pause; wer länger als WARTE_MS wartet, wird verworfen;
// wichtige Meldungen (gemeinsam/funkfilter.mjs funkVorrang) kommen vor allen gewöhnlichen dran. Reine Logik ohne DOM und Uhr (jetzt in ms kommt von außen).
export const PAUSE_MS = 3000, WARTE_MS = 10000, HALTEN_MS = 10000;
// geschätzte Dauer von Anzeige und Stimme eines Spruchs (ms): Text 4 s, lange Sprüche länger
export const funkDauer = text => Math.max(4000, Math.min(9000, (text?.length ?? 0) * 70));
export class FunkSchlange {
  constructor({ pause = PAUSE_MS, warte = WARTE_MS, dauer = funkDauer } = {}) { Object.assign(this, { pause, warte, dauer }); this.liste = []; this.frei = -Infinity; this.verworfen = 0; }
  // text einreihen (derselbe Text, der schon wartet, zählt nicht doppelt)
  ein(text, jetzt, wichtig = false) {
    if (this.liste.some(e => e.text === text)) return false;
    this.liste.push({ text, t: jetzt, wichtig }); return true;
  }
  // Der nächste Spruch, der jetzt laufen darf, sonst null. Setzt die Sperre bis Ende des Spruchs + Pause.
  naechster(jetzt) {
    const vorher = this.liste.length; this.liste = this.liste.filter(e => jetzt - e.t <= this.warte); this.verworfen += vorher - this.liste.length;
    if (jetzt < this.frei || !this.liste.length) return null;
    let i = this.liste.findIndex(e => e.wichtig); if (i < 0) i = 0;
    const e = this.liste.splice(i, 1)[0]; this.frei = jetzt + this.dauer(e.text) + this.pause; return e.text;
  }
  // 10.12. Warnung, die nicht warten darf („Volle Deckung!“): läuft sofort, die anderen Sprüche warten bis dahinter
  sofort(text, jetzt) { this.frei = jetzt + this.dauer(text) + this.pause; return text; }
  // 16.12. ein Mitspieler spricht: wartende Sprüche laufen ms später an und verfallen so lange nicht (höchstens HALTEN_MS je Spruch)
  halten(ms) { for (const e of this.liste) { const z = Math.min(ms, HALTEN_MS - (e.halt ?? 0)); e.halt = (e.halt ?? 0) + z; e.t += z; } }
  leeren() { this.liste.length = 0; this.frei = -Infinity; }
  get wartend() { return this.liste.length; }
}
