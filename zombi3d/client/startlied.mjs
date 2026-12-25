// 25.12. Gregor: „Das Startlied bis zu Ende weiterlaufen lassen, bei Spielbeginn die Lautstärke langsam um 30 % drosseln. Lied stoppen, wenn es zu Ende ist. Dann die
// Hintergrundmusik starten.“ – client/startmusik.js spielt es ab dem Laden (window.__startlied); hier läuft es im Spiel weiter: 30 % leiser, Regler „Anfangsmusik“ gilt,
// leiser bei Eilmeldungen und wenn ein Mitspieler spricht. Solange es läuft, schweigen Levelmusik und Kirchenmusik (client/geraeusche.mjs).
export const LEISER = 0.7, SENKEN = 8;   // Anteil der Lautstärke im Spiel; s, über die sie nach dem Spielstart sinkt

export class Startlied {
  constructor(einst) { this.einst = einst; this.t = 0; this.duck = 1; this.pause = 0; }
  get l() { return globalThis.window?.__startlied ?? null; }
  // läuft es noch? (auch vor dem Spielstart: die Levelmusik wartet)
  get laeuft() { const l = this.l; return !!l && !l.vorbei && !(l.imSpiel && !l.ton); }
  // jedes Bild: ziel = Dämpfung 0..1 (Eilmeldung, Ausbildung), vorrang = Mitspieler spricht
  aktualisieren(dt, ziel = 1, vorrang = 1) {
    const l = this.l; if (!l?.imSpiel || l.vorbei || !l.ton) return; l.einst = this.einst; this.t += dt; this.duck += (ziel - this.duck) * Math.min(1, dt * 2);
    const g = l.grund(), v = Math.max(0, Math.min(1, g * (1 - (1 - LEISER) * Math.min(1, this.t / SENKEN)) * this.duck * vorrang)), r = l.ton;
    if (!(g > 0)) { l.vorbei = true; r.pause(); return; }   // Regler auf 0: Lied beenden, die Hintergrundmusik übernimmt
    if (Math.abs(r.volume - v) > 0.002) r.volume = v; this.pause -= dt;
    if (r.paused && !r.ended && !this.ruht && this.pause <= 0) { this.pause = 1; Promise.resolve(r.play()).catch(() => {}); }   // nach verdeckter Seite weiter
  }
  // noch einmal von vorn (Schlussbild des Feldzugs)
  nochmal() { const l = this.l; if (!l?.imSpiel || !l.ton || !(l.grund() > 0)) return; l.ton.currentTime = 0; l.vorbei = false; Promise.resolve(l.ton.play()).catch(() => {}); }
  ruhe(an) { this.ruht = an; const l = this.l; if (l?.imSpiel && l.ton) l.ton.muted = an; }
}
