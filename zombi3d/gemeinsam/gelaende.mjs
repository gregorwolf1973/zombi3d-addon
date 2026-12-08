import { rahmen } from './karte.mjs';
// Gelände-Höhe aus dem Höhenraster (Float32, Zeile 0 = Nord, relativ zu zref). Bilinear, wie im Prototyp.
// Server und Client nutzen dieselbe Klasse; die Rohdaten laden sie jeweils selbst (fs bzw. fetch).
export class Gelaende {
  constructor(hoehe, meta) {
    this.innen = null;   // M4a: Innen.boden(x, z, t) hebt die Höhe in begehbaren Häusern und auf der Rampe vor der Haustür auf Hausboden-Niveau
    this.hoehe = hoehe; this.nh = meta.nh; this.raster = meta.raster; this.halb = meta.groesse / 2; this.r = rahmen(meta); this.zref = meta.zref;
  }
  // x = Ost, z = Süd, Ursprung = Kartenmitte
  hoeheAn(x, z, eb = 0) { const t = this.terrainAn(x, z); return this.innen ? this.innen.boden(x, z, t, eb) : t; }
  terrainAn(x, z) {
    const { hoehe: h, nh, raster, r: rf } = this;
    let fc = (x + rf.ox) / raster, fr = (z + rf.oz) / raster;
    fc = Math.min(Math.max(fc, 0), nh - 1.001); fr = Math.min(Math.max(fr, 0), nh - 1.001);
    const c = Math.floor(fc), r = Math.floor(fr), tc = fc - c, tr = fr - r, i = r * nh + c;
    return (h[i] * (1 - tc) + h[i + 1] * tc) * (1 - tr) + (h[i + nh] * (1 - tc) + h[i + nh + 1] * tc) * tr;
  }
}
