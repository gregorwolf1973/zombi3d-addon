// 23.12.2026 Hilfen für Strahlen über ein Suchgitter (Kollision.strahl, Innen.strahl/strahlHoch): früher sah jeder Strahl alle 16 m in 3 × 3 Zellen nach und merkte sich die geprüften
// Häuser in einem Set – im großen Gefecht ein Fünftel der Rechenzeit des Servers. Jetzt der Reihe nach nur die Zellen, durch die er läuft; die Häuser stehen mit 2–3 m Rand in jeder
// Zelle, die sie berühren (Kollision-Aufbau, Innen-Aufbau), das Ergebnis ist also dasselbe (tests/gitterstrahl.test.mjs vergleicht mit der alten Fassung).

// Läuft die Strecke ab (x0, z0) um (dx, dz) vor dem Anteil `bis` durch den Kasten [ax, bx] × [az, bz]?
export function streckeKasten(x0, z0, dx, dz, ax, az, bx, bz, bis = 1) {
  let t0 = 0, t1 = bis;
  if (Math.abs(dx) < 1e-12) { if (x0 < ax || x0 > bx) return false; }
  else { let a = (ax - x0) / dx, b = (bx - x0) / dx; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
  if (Math.abs(dz) < 1e-12) { if (z0 < az || z0 > bz) return false; }
  else { let a = (az - z0) / dz, b = (bz - z0) / dz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
  return true;
}

// Zellen (cx, cz) der Reihe nach, durch die die Strecke läuft: const g = new Zellgang(…); do { g.cx, g.cz … } while (g.weiter(best)); – hört auf, sobald die nächste Zelle hinter `best` beginnt
export class Zellgang {
  constructor(x0, z0, x1, z1, groesse) {
    const dx = x1 - x0, dz = z1 - z0; this.cx = Math.floor(x0 / groesse); this.cz = Math.floor(z0 / groesse);
    this.rest = Math.abs(Math.floor(x1 / groesse) - this.cx) + Math.abs(Math.floor(z1 / groesse) - this.cz);
    this.sx = dx > 0 ? 1 : -1; this.sz = dz > 0 ? 1 : -1; this.jx = dx ? groesse / Math.abs(dx) : Infinity; this.jz = dz ? groesse / Math.abs(dz) : Infinity;
    this.tx = dx ? ((this.cx + (dx > 0 ? 1 : 0)) * groesse - x0) / dx : Infinity; this.tz = dz ? ((this.cz + (dz > 0 ? 1 : 0)) * groesse - z0) / dz : Infinity;
  }
  weiter(best) {
    if (!(this.rest-- > 0)) return false;
    if (this.tx < this.tz) { if (this.tx > best) return false; this.cx += this.sx; this.tx += this.jx; } else { if (this.tz > best) return false; this.cz += this.sz; this.tz += this.jz; }
    return true;
  }
}
