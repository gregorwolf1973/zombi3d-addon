// Untergrund der Welt für Schrittgeräusche: draußen das 1-m-Raster welt/boden.bin (tools/boden_vorbereiten.py, Zeile 0 = Nord),
// drinnen nach Geschoss und Raumart (gemeinsam/innenwelt.mjs). Quellen des Rasters: siehe CREDITS.md.
import { rahmen } from './karte.mjs';
export const BODEN_ARTEN = ['gras', 'asphalt', 'schotter', 'wald', 'holz', 'beton'];   // Index = Byte im Raster
const FLIESEN_UNTEN = new Set(['flur', 'kueche', 'bad', 'halle', 'lagerhalle', 'abstell']);          // Erdgeschoss: Fliesen/Beton; Wohnräume und Obergeschoss: Holz (Bad immer Fliesen)

export class Boden {
  constructor(daten, meta) { this.daten = daten; this.n = Math.round(Math.sqrt(daten.length)); this.halb = meta.groesse / 2; this.r = rahmen(meta); this.zelle = meta.groesse / this.n; }
  bei(x, z) {   // x = Ost, z = Süd; außerhalb: Randzelle
    const i = Math.min(this.n - 1, Math.max(0, Math.floor((x + this.r.ox) / this.zelle))), j = Math.min(this.n - 1, Math.max(0, Math.floor((z + this.r.oz) / this.zelle)));
    return BODEN_ARTEN[this.daten[j * this.n + i]] ?? 'beton';
  }
}

export function untergrund(boden, innen, x, z, ebene = 0) {
  const k = innen?.hausAn(x, z) ?? -1;
  if (k < 0) return boden?.bei(x, z) ?? 'beton';
  const r = innen.raumAn(k, x, z, ebene ?? 0), plan = innen.haeuser[k].plan, typ = r >= 100 ? plan.og?.raeume[r - 100]?.typ : plan.raeume[r]?.typ;
  return typ === 'bad' || ((ebene ?? 0) <= 0 && FLIESEN_UNTEN.has(typ)) ? 'beton' : 'holz';
}
