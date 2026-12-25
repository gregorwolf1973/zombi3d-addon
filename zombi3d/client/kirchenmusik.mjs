// 0.99.140 Gregor: Bachs „Air“ in der Safehouse-Kirche – nur innen, blendet beim Betreten ein und beim Verlassen aus, folgt dem Musikregler.
// Aufnahme: Streicher der U.S. Air Force Band (gemeinfrei, CREDITS.md), 45-s-Ausschnitt mit Ein- und Auslauf und leichtem Hall (in der Datei eingerechnet), läuft in Schleife.
// 0.99.239 Gregor 13.12.: Läuft die Trull-Rede (client/startmusik.js, window.__kirchenrede), ersetzt sie das Lied – gleiche Ein-/Ausblendung, beim Verlassen
// hält sie an der Stelle an und läuft beim Zurückkommen weiter. Ist sie nicht ladbar, kommt wie bisher die „Air“ (Lied bleibt erhalten, Gregor: „merke es dir“).
// 0.99.270: ebenso das Lied „Geretsried“ (Vorgabe der Anfangsmusik). 25.12.: Das Lied läuft nur noch einmal bis zum Ende (client/startlied.mjs), danach spielt hier wieder die „Air“.
// 0.99.241: eigener Regler einst.lautRede (Spielmenü „Rede (Kirche)“), 0 = aus → wieder die „Air“
const rede = einst => { const k = window.__kirchenrede; return k && !k.lied && k.ok !== false && (einst.lautRede ?? 0.5) > 0 ? k : null; };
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
    const k = rede(this.einst), an = drin && (k ? true : (this.einst.lautMusik ?? 1) > 0);
    this.anteil = Math.max(0, Math.min(1, this.anteil + (an ? dt / EIN : -dt / AUS)));
    this.pause -= dt;
    if (k) {
      const r = k.ton; if (this.el && !this.el.paused) this.el.pause();
      if (!this.redeGesehen) { this.redeGesehen = true; if (an && !r.paused) this.anteil = 1; }   // Spielstart in der Kirche: die Rede läuft schon, nicht neu einblenden
      if (!this.anteil) { if (!r.paused) r.pause(); return; }
      k.laden();
      if (an && r.paused && !this.ruht && this.pause <= 0) { this.pause = 1; Promise.resolve(r.play()).catch(() => {}); }
      r.volume = this.anteil * k.laut(this.einst) * (this.ton.vorrang ?? 1); return;   // 16.12. leiser, solange ein Mitspieler spricht
    }
    const r0 = window.__kirchenrede?.ton; if (r0 && !r0.paused) r0.pause();   // Regler auf 0: Rede anhalten, Lied übernimmt
    if (!this.anteil) { if (this.el && !this.el.paused) this.el.pause(); if (!an) return; }
    if (!this.anlegen()) return;
    if (an && this.el.paused && !this.ruht && this.pause <= 0) { this.pause = 1; Promise.resolve(this.el.play()).catch(() => {}); }
    this.g.gain.value = this.anteil * (this.einst.lautMusik ?? 1);
  }
  ruhe(an) { this.ruht = an; if (this.el) this.el.muted = an; const k = window.__kirchenrede; if (k) k.ton.muted = an; }
}
