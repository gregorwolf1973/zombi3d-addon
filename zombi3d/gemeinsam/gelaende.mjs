import { rahmen } from './karte.mjs';
// Gelände-Höhe aus dem Höhenraster (Float32, Zeile 0 = Nord, relativ zu zref). Bilinear, wie im Prototyp.
// Server und Client nutzen dieselbe Klasse; die Rohdaten laden sie jeweils selbst (fs bzw. fetch).
export const VERDECKT_RAND = 1.5;
export class Gelaende {
  constructor(hoehe, meta) {
    this.innen = null;   // M4a: Innen.boden(x, z, t) hebt die Höhe in begehbaren Häusern und auf der Rampe vor der Haustür auf Hausboden-Niveau
    this.hoehe = hoehe; this.nh = meta.nh; this.raster = meta.raster; this.halb = meta.groesse / 2; this.r = rahmen(meta); this.zref = meta.zref;
  }
  // x = Ost, z = Süd, Ursprung = Kartenmitte
  hoeheAn(x, z, eb = 0) { const t = this.terrainAn(x, z); return this.innen ? this.innen.boden(x, z, t, eb) : t; }
  // 0.99.117 Gregor („lag hinter einem Hügel und wurde trotzdem getroffen“): liegt der Boden zwischen den Punkten a und b { x, y (Welt), z } über der Sichtlinie?
  // Geprüft je Rasterweite; die ersten und letzten VERDECKT_RAND m zählen nicht (eigene Kuhle, Bordstein-Rauschen)
  verdeckt(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 2 * VERDECKT_RAND + 1) return false;
    for (let t = VERDECKT_RAND; t <= L - VERDECKT_RAND; t += this.raster || 2) { const f = t / L; if (this.terrainAn(a.x + dx * f, a.z + dz * f) > a.y + (b.y - a.y) * f + 0.05) return true; }
    return false;
  }
  // dasselbe für zwei Figuren am Boden: Höhe der Augen hA über a, des Ziels hB über b
  kuppeZwischen(a, hA, b, hB) { return this.verdeckt({ x: a.x, y: this.hoeheAn(a.x, a.z, a.ebene ?? a.e ?? 0) + hA, z: a.z }, { x: b.x, y: this.hoeheAn(b.x, b.z, b.ebene ?? b.e ?? 0) + hB, z: b.z }); }
  terrainAn(x, z) {
    const { hoehe: h, nh, raster, r: rf } = this;
    let fc = (x + rf.ox) / raster, fr = (z + rf.oz) / raster;
    fc = Math.min(Math.max(fc, 0), nh - 1.001); fr = Math.min(Math.max(fr, 0), nh - 1.001);
    const c = Math.floor(fc), r = Math.floor(fr), tc = fc - c, tr = fr - r, i = r * nh + c;
    return (h[i] * (1 - tc) + h[i + 1] * tc) * (1 - tr) + (h[i + nh] * (1 - tc) + h[i + nh + 1] * tc) * tr;
  }
}
