// 20.12. Gregor: „Ich bleibe immer an den Schützengräben hängen, ich will hineinfallen oder springen und im Dreck landen unten im Graben.“
// Körperhöhe der eigenen Figur im Bild: fällt der Boden unter ihr um mehr als FALL_AB weg (Grabenkante, Mauer), fällt sie mit Schwerkraft (1,8 m ≈ 0,6 s);
// die Leertaste springt (≈ 0,45 m hoch). Harte Landung: Kamera federt ein, Dreck spritzt, Schlammgeräusch. Nur Darstellung – den Ort (x, z) rechnet weiter
// gemeinsam/bewegung.mjs auf Server und Client gleich; Fallschaden gibt es bei Grabentiefe nicht.
export const SPRUNG = Object.freeze({ g: 9.81, v0: 3.0, fallAb: 0.25, hart: 3.6, dipS: 0.32, hoch: 0.35, kletterV: 3.6, versetzt: 12 });   // hoch/kletterV: höher als 0,35 m auf einmal (aus dem Graben) zieht man sich mit 3,6 m/s hoch statt zu springen
export class Sprung {
  constructor() { this.y = null; this.ort = null; this.v = 0; this.luft = false; this.dipT = 0; this.dipH = 0; this.dip = 0; }
  // boden: Höhe unter der Figur; frei: zu Fuß und nicht liegend; springen: Leertaste eben gedrückt; landung(tempo): harte Landung; x, z: Ort der Figur
  schritt(dt, boden, frei, springen, landung, x, z) {
    // 26.12. versetzt (Einstieg nach dem Tod, Testmenü): gleich auf den neuen Boden. In Wetrowsk (Hang, 70 m Höhenunterschied) stieg die Kamera sonst 15 s lang durch den Berg hinauf
    if (x !== undefined) { if (this.ort && Math.hypot(x - this.ort[0], z - this.ort[1]) > SPRUNG.versetzt) this.y = null; this.ort = [x, z]; }
    if (!frei || this.y === null || !Number.isFinite(this.y)) { this.y = boden; this.v = 0; this.luft = false; }
    else {
      if (!this.luft && springen && this.y <= boden + 0.05) { this.luft = true; this.v = SPRUNG.v0; }
      if (!this.luft && this.y > boden + SPRUNG.fallAb) { this.luft = true; this.v = 0; }
      if (this.luft) {
        this.v -= SPRUNG.g * dt; this.y += this.v * dt;
        if (this.y < boden - SPRUNG.hoch) { this.luft = false; this.v = 0; this.y = Math.min(boden, this.y + SPRUNG.kletterV * dt); }   // Boden kommt höher (Grabenwand): hochziehen statt hinaufschnellen
        else if (this.y <= boden) { const s = -this.v; this.y = boden; this.v = 0; this.luft = false; if (s >= SPRUNG.hart) { this.dipT = SPRUNG.dipS; this.dipH = Math.min(0.32, 0.045 * s); landung?.(s); } }
      } else this.y = boden > this.y + SPRUNG.hoch ? Math.min(boden, this.y + SPRUNG.kletterV * dt) : boden;
    }
    if (this.dipT > 0) { this.dipT = Math.max(0, this.dipT - dt); const u = 1 - this.dipT / SPRUNG.dipS; this.dip = this.dipH * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u * 0.3); } else this.dip = 0;
    return this.y;
  }
}
