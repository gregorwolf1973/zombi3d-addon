// 14.12. Gregor: „es blitzt rot und ich bin tot“ – woher kam der Schuss? Bei einem Treffer durch einen Schützen zeigt ein roter Pfeil am Kreis um die Bildmitte
// in seine Richtung (dreht sich beim Umsehen mit) und verblasst in PFEIL_S s. Mehrere Schützen: der letzte zählt.
export const PFEIL_S = 3;
// Winkel (Grad, im Uhrzeigersinn, 0 = geradeaus) zum Punkt (x, z) von (hx, hz) bei Blickrichtung (bx, bz) – wie fahrklient.mjs richtungsPfeil
export function pfeilWinkel(hx, hz, bx, bz, x, z) {
  const dx = x - hx, dz = z - hz, l = Math.hypot(bx, bz) || 1, fx = bx / l, fz = bz / l;
  return Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz) * 180 / Math.PI;
}
export class TrefferPfeil {
  constructor(el) { this.el = el; this.ziel = null; this.t = 0; }
  setzen(x, z) { this.ziel = { x, z }; this.t = PFEIL_S; }
  // hoerer: [x, y, z] (Kopf der Figur), blick: [bx, bz] (client/ton.mjs)
  aktualisieren(dt, hoerer, blick) {
    const el = this.el; if (!el) return;
    if (!this.ziel || (this.t -= dt) <= 0 || !hoerer) { if (!el.hidden) el.hidden = true; this.ziel = this.t > 0 ? this.ziel : null; return; }
    const w = Math.round(pfeilWinkel(hoerer[0], hoerer[2], blick[0], blick[1], this.ziel.x, this.ziel.z));
    el.hidden = false; el.style.setProperty('--w', w + 'deg'); el.style.opacity = String(Math.min(1, this.t / 1.2));
  }
}
