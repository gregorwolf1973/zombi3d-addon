// 16.12. Gregor: „Der Ton vom Funk mit den Mitspielern ist abgehackt, die brauchen Vorrang.“ Reine Logik ohne Browser (tests/sprachpuffer.test.mjs).

// Jitter-Puffer für Sprachpakete über den Server: Vorlauf `ziel` wächst, wenn Pakete nach einem Hänger als Schub ankommen (so groß wie der Hänger war, höchstens ZIEL_MAX),
// und schrumpft beim Sprechen langsam wieder. Rückstand wird durch etwas schnelleres Abspielen aufgeholt; nie überlappen zwei Pakete, erst über STAU_MAX fällt eins weg.
export const ZIEL_MIN = 0.15, ZIEL_MAX = 0.5, STAU_MAX = 1.0, SCHUB_ZEIT = 1.0, SCHRUMPF = 0.01;   // Sekunden (SCHRUMPF je Sekunde Sprache)
export class SprachPuffer {
  constructor() { this.ziel = ZIEL_MIN; this.naechste = 0; this.anfang = -Infinity; this.risse = 0; this.verworfen = 0; }
  // Paket mit `dauer` s kommt zur Zeit `jetzt` (s) an → { start, rate } oder null (verwerfen)
  plan(jetzt, dauer) {
    if (this.naechste < jetzt + 0.005) { this.naechste = jetzt + this.ziel; this.anfang = jetzt; }   // Sprechpause oder leergelaufen: mit Vorlauf neu beginnen
    const stau = this.naechste - jetzt;
    if (stau > STAU_MAX) { this.verworfen++; return null; }
    if (stau > this.ziel + 0.06 && jetzt - this.anfang < SCHUB_ZEIT) {   // kurz nach dem Anfang schon Rückstand: die Pakete kamen als Schub nach einem Hänger
      if (this.gerissen !== this.anfang) { this.gerissen = this.anfang; this.risse++; }
      this.ziel = Math.min(ZIEL_MAX, stau);
    } else this.ziel = Math.max(ZIEL_MIN, this.ziel - dauer * SCHRUMPF);
    const rate = stau > this.ziel + 0.3 ? 1.15 : stau > this.ziel + 0.05 ? 1.08 : 1, start = this.naechste;
    this.naechste += dauer / rate;
    return { start, rate };
  }
}

// Vorrang der Mitspieler: solange einer hörbar spricht, werden alle anderen Töne leiser (Faktor LEISE), danach in etwa 0,6 s wieder lauter.
// Wer DAUER ms ohne Pause „spricht“, hat wohl ein rauschendes offenes Mikrofon: dann kein Vorrang mehr bis zu seiner nächsten Pause.
export const LEISE = 0.45, DAUER_MS = 20000, LAUTER = 0.09;
export class Vorrang {
  constructor() { this.seit = new Map(); this.faktor = 1; this.spricht = false; }
  // sprecher: hörbar sprechende Mitspieler (ids); jetzt in ms; je 100 ms aufrufen → Faktor für die übrigen Töne
  schritt(sprecher, jetzt) {
    const da = new Set(sprecher);
    for (const id of this.seit.keys()) if (!da.has(id)) this.seit.delete(id);
    for (const id of da) if (!this.seit.has(id)) this.seit.set(id, jetzt);
    this.spricht = [...this.seit.values()].some(t => jetzt - t < DAUER_MS);
    return (this.faktor = this.spricht ? LEISE : Math.min(1, this.faktor + LAUTER));
  }
}
