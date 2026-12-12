// 0.99.140 Gregor: Bachs „Air“ in der Safehouse-Kirche – nur innen, blendet beim Betreten ein und beim Verlassen aus, folgt dem Musikregler.
// Aufnahme: Streicher der U.S. Air Force Band (gemeinfrei, CREDITS.md), 45-s-Ausschnitt mit Ein- und Auslauf und leichtem Hall (in der Datei eingerechnet), läuft in Schleife.
const DATEI = 'toene/kirche_air.mp3', EIN = 2.5, AUS = 1.5;   // Sekunden

export class Kirchenmusik {
  constructor(ton, einst) { this.ton = ton; this.einst = einst; this.anteil = 0; this.el = null; this.g = null; this.pause = 0; }
  anlegen() {
    if (this.el) return true;
    try {
      const ctx = this.ton.listener.context; this.el = new Audio(DATEI); this.el.loop = true; this.el.setAttribute('playsinline', ''); this.el.muted = !!this.ruht;
      this.g = ctx.createGain(); this.g.gain.value = 0; ctx.createMediaElementSource(this.el).connect(this.g); this.g.connect(this.ton.listener.getInput());
      return true;
    } catch { this.el = null; return false; }
  }
  // jedes Bild: drin = steht in der Kirche
  aktualisieren(dt, drin) {
    const an = drin && (this.einst.lautMusik ?? 1) > 0;
    this.anteil = Math.max(0, Math.min(1, this.anteil + (an ? dt / EIN : -dt / AUS)));
    this.pause -= dt;
    if (!this.anteil) { if (this.el && !this.el.paused) this.el.pause(); if (!an) return; }
    if (!this.anlegen()) return;
    if (an && this.el.paused && !this.ruht && this.pause <= 0) { this.pause = 1; Promise.resolve(this.el.play()).catch(() => {}); }
    this.g.gain.value = this.anteil * (this.einst.lautMusik ?? 1);
  }
  ruhe(an) { this.ruht = an; if (this.el) this.el.muted = an; }
}
