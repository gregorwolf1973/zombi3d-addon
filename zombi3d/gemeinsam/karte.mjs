// Rahmen der Karte (0.37.0): Die Karte ist ein Quadrat der Kantenlänge meta.groesse, aber nicht mehr um den Koordinaten-Ursprung zentriert.
// meta.xw = Westrand (x), meta.zn = Nordrand (z); ohne beide (alte Karten, Tests): symmetrisch ±groesse/2. Ursprung bleibt UTM32 E mitteE / N mitteN.
// Alle „+ halb“-Umrechnungen von Weltmetern in Rasterzellen sind hier `x + ox` bzw. `z + oz` (ox = −xw, oz = −zn).
export function rahmen(meta) {
  const g = meta.groesse, xw = meta.xw ?? -g / 2, zn = meta.zn ?? -g / 2;
  return { g, xw, xe: xw + g, zn, zs: zn + g, ox: -xw, oz: -zn, halb: g / 2, cx: xw + g / 2, cz: zn + g / 2 };
}
export const rahmenSym = halb => rahmen({ groesse: 2 * halb });
// meta-Objekt, fertiger Rahmen oder Zahl (halbe Breite, symmetrisch) → Rahmen
export const rahmenVon = v => (typeof v === 'number' ? rahmenSym(v) : v?.xe !== undefined ? v : rahmen(v));
// Abstand von x/z zum Kartenrand nach innen (negativ: außerhalb)
export const randAbstand = (r, x, z) => Math.min(x - r.xw, r.xe - x, z - r.zn, r.zs - z);
