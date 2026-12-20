// 20.12. Gregor: „3 Rollen Stacheldraht übereinander, darin bleibt man hängen, außer man kriecht langsam unten drunter durch“ – „ja, Pyramide, alle bleiben hängen“.
// Rollen [cx, cz, Gier, halbe Länge a] (LVL2 verteidigung.json V.draht, Stellungen server/stellungen.mjs) liegen als Pyramide (2 unten, 1 oben, client/raender.mjs drahtNetz).
// Wer im Drahtband (halbe Breite DRAHT.halb um die Mittellinie) steht oder hineingeht, kommt nur mit DRAHT.stehend des Schritts voran (hängt fest),
// liegend mit DRAHT.liegend (kriecht unter der untersten Lage durch). Gilt in Kollision.bewege – also für Spieler, Bots, Soldaten, Zombies und Gegner gleich,
// auf dem Server (maßgeblich) und in der Vorhersage des Clients. Fahrzeuge (eigene Bewegung, gemeinsam/fahren.mjs) walzen den Draht nieder, ohne Bremse.
export const DRAHT = Object.freeze({ halb: 0.85, stehend: 0.06, liegend: 0.45, R: 0.38, hoch: 0.45 });
const ZELLE = 8;
// 20.12. Gregor: „Die N-Soldaten stehen oder hängen alle im Stacheldraht … die sollen drunter durchkriechen oder ein Panzer soll ihn platt fahren, oder sie sprengen ihn.“
// Gassen [x, z, r, art] (art 0 = plattgewalzt: der Draht liegt flach am Boden, 1 = gesprengt: weg): dort hält der Draht nicht mehr auf. Der Server legt sie an
// (server/zerstoerung.mjs drahtWalzen/drahtSprengen; Soldaten werfen eine Handgranate auf den Draht voraus, server/zombie_ki.mjs) und schickt die Liste als 'dg';
// der Client zeichnet den Draht dort flach bzw. gar nicht (client/raender.mjs drahtGassenAnwenden). vorn: so weit voraus legt sich ein Soldat vor dem Draht hin.
export const GASSE = Object.freeze({ platt: 1.8, spreng: 2.6, max: 300, vorn: 1.4 });

// rollen aus Linien [[x, z], …] wie client/sperren.mjs (Rollen à Segment)
export function drahtRollen(linien) {
  const aus = [];
  for (const l of linien ?? []) for (let i = 0; i + 1 < l.length; i++) {
    const [ax, az] = l[i], [bx, bz] = l[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
    aus.push([(ax + bx) / 2, (az + bz) / 2, Math.atan2(bx - ax, bz - az), L / 2]);
  }
  return aus;
}

export class DrahtFeld {
  constructor() { this.quellen = new Map(); this.gitter = new Map(); this.zahl = 0; this.luecken = []; }
  setze(schluessel, rollen) { if (rollen?.length) this.quellen.set(schluessel, rollen); else this.quellen.delete(schluessel); this.bauen(); }
  bauen() {
    this.gitter.clear(); this.zahl = 0; const H = DRAHT.halb;
    for (const rollen of this.quellen.values()) for (const [cx, cz, w, a] of rollen) {
      const ux = Math.sin(w), uz = Math.cos(w), s = [cx - ux * a, cz - uz * a, cx + ux * a, cz + uz * a]; this.zahl++;
      const i0 = Math.floor((Math.min(s[0], s[2]) - H) / ZELLE), i1 = Math.floor((Math.max(s[0], s[2]) + H) / ZELLE), j0 = Math.floor((Math.min(s[1], s[3]) - H) / ZELLE), j1 = Math.floor((Math.max(s[1], s[3]) + H) / ZELLE);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i + '|' + j; (this.gitter.get(k) ?? this.gitter.set(k, []).get(k)).push(s); }
    }
  }
  imBand(x, z) {
    if (!this.zahl) return false;
    const l = this.gitter.get(Math.floor(x / ZELLE) + '|' + Math.floor(z / ZELLE)); if (!l) return false;
    const H2 = DRAHT.halb * DRAHT.halb;
    for (const [ax, az, bx, bz] of l) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const u = x - ax - t * dx, v = z - az - t * dz; if (u * u + v * v < H2) return !this.inGasse(x, z);
    }
    return false;
  }
  inGasse(x, z) { for (const [gx, gz, r] of this.luecken) if ((x - gx) ** 2 + (z - gz) ** 2 < r * r) return true; return false; }
  // nächster Punkt auf einer Drahtlinie in der Zelle von (x, z): [x, z, Abstand] oder null
  naechster(x, z) {
    if (!this.zahl) return null;
    const l = this.gitter.get(Math.floor(x / ZELLE) + '|' + Math.floor(z / ZELLE)); if (!l) return null; let best = null;
    for (const [ax, az, bx, bz] of l) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let t = l2 ? ((x - ax) * dx + (z - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz); if (!best || d < best[2]) best = [px, pz, d];
    }
    return best;
  }
  // Gasse am nächsten Drahtpunkt, wenn er höchstens `bis` m entfernt ist; liegt dort schon eine, wird sie nur stärker (platt → gesprengt). true = geändert ('dg' senden)
  gasse(x, z, r, art, bis = DRAHT.halb + 0.4) {
    const p = this.naechster(x, z); if (!p || p[2] > bis) return false;
    for (const g of this.luecken) if (Math.hypot(g[0] - p[0], g[1] - p[1]) < g[2] * 0.6) { if (art > g[3]) { g[3] = art; g[2] = Math.max(g[2], r); return true; } return false; }
    this.luecken.push([p[0], p[1], r, art]); if (this.luecken.length > GASSE.max) this.luecken.shift(); return true;
  }
  lueckenSetzen(l) { this.luecken = (l ?? []).map(([x, z, r, a]) => [x / 100, z / 100, r / 100, a]); }
  lueckenNetz() { return this.luecken.map(([x, z, r, a]) => [Math.round(x * 100), Math.round(z * 100), Math.round(r * 100), a]); }
  // Anteil des Schritts von (x, z) nach (nx, nz): 1 außerhalb, sonst stehend/liegend
  faktor(x, z, nx, nz, liegt = false) { return this.zahl && (this.imBand(nx, nz) || this.imBand(x, z)) ? (liegt ? DRAHT.liegend : DRAHT.stehend) : 1; }
}
