// 18.12. Gregor: „Türen öffnen und durch Fenster steigen soll ohne E gehen.“ Reine Logik ohne three/DOM (Test: tests/autozugang.test.mjs).
// Tür: Wer auf eine geschlossene Tür zuläuft (höchstens AUTO.tuerR m davor, nicht seitlich daran vorbei), öffnet sie – einmal je Annäherung: erst wenn man
// sich AUTO.weg m entfernt hat, versucht es die Tür erneut (verbarrikadiert, zerbrochen: die Meldung des Servers kommt so nur einmal). Eine Tür, die man
// selbst mit E geschlossen hat, bleibt zu, bis man weggegangen ist. Schließen geht weiter nur mit E. Fenster im Safehouse (t.fenster) bleiben bei E.
// Fenster: Wer AUTO.druck s lang gegen ein Kletterfenster (zerschossen, offen, verbrettert) läuft, steigt durch; danach dasselbe Fenster erst nach dem Weggehen wieder.
export const AUTO = { tuerR: 1.3, tuerQuer: 0.9, fensterR: 1.1, druck: 0.5, weg: 2.5, richtung: 0.55 };

// Läuft man (Eingabe dx, dz) bei (x, z) auf die Fläche durch o (o.x, o.z, Normale o.nx, o.nz – gleich, wohin sie zeigt) zu?
export function drueckt(o, x, z, dx, dz) {
  const l = Math.hypot(dx, dz); if (!o || l < 0.1) return false;
  const s = (x - o.x) * o.nx + (z - o.z) * o.nz, hin = -(dx * o.nx + dz * o.nz) / l * Math.sign(s || 1);
  return hin > AUTO.richtung;
}
const abstand = (o, x, z) => Math.abs((x - o.x) * o.nx + (z - o.z) * o.nz);
const quer = (o, x, z) => Math.abs(-(x - o.x) * o.nz + (z - o.z) * o.nx);

export class AutoZugang {
  constructor() { this.versucht = new Set(); this.orte = new Map(); this.druckId = null; this.druckT = 0; }
  // eine Tür, die man gerade selbst mit E geschlossen hat (bleibt zu, bis man weggeht)
  zuGemacht(t) { if (t) this.merken(t); }
  merken(o) { this.versucht.add(o.id); this.orte.set(o.id, o); }
  // gemerkte Türen/Fenster wieder freigeben, sobald man weit genug weg ist
  freigeben(x, z) { for (const id of this.versucht) { const o = this.orte.get(id); if (!o || Math.hypot(o.x - x, o.z - z) > AUTO.weg) { this.versucht.delete(id); this.orte.delete(id); } } }
  // Ein Bildschritt. tuer = nächste Tür (innen.naechsteTuer) oder null; fenster = { o: {id, x, z, nx, nz}, a: Angebot } oder null.
  // → { art: 'tuer', t } | { art: 'fenster', a } | null
  schritt(dt, { x, z, dx, dz, tuer, fenster }) {
    this.freigeben(x, z);
    if (fenster && !this.versucht.has(fenster.o.id) && abstand(fenster.o, x, z) <= AUTO.fensterR && drueckt(fenster.o, x, z, dx, dz)) {
      if (this.druckId !== fenster.o.id) { this.druckId = fenster.o.id; this.druckT = 0; }
      this.druckT += dt;
      if (this.druckT >= AUTO.druck) { this.merken(fenster.o); this.druckId = null; return { art: 'fenster', a: fenster.a }; }
      return null;
    }
    this.druckId = null; this.druckT = 0;
    const t = tuer;
    if (!t || t.offen || t.fenster || this.versucht.has(t.id) || Math.hypot(t.x - x, t.z - z) > AUTO.tuerR || quer(t, x, z) > AUTO.tuerQuer || !drueckt(t, x, z, dx, dz)) return null;
    this.merken(t); return { art: 'tuer', t };
  }
  // Hinweis am Fadenkreuz für ein Kletterangebot („E: Durchs Fenster klettern“ → „Weiterlaufen oder E: …“)
  static hinweis(text) { return text?.startsWith('E: ') ? 'Weiterlaufen oder ' + text : text; }
}
