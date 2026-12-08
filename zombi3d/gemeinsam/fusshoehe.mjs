// Höhe, auf der der Fuß einer Pflanze oder eines Baums steht (client/pflanzen.mjs): der tiefste Punkt unter dem Fuß (Mitte und 8 Punkte auf dem Kreis mit Radius r)
// minus `tiefer` Meter. Am Hang hing der Fuß bisher in der Höhe der Mitte und schwebte talseitig über dem Boden; jetzt steckt er bergseitig im Hang.
export const BUSCH_EINSENKEN = 0.13;   // Anteil der Höhe, um den große Büsche im Boden stehen: oben dichte Kuppeln, unten nur lose Blätter
export function fussHoehe(hoeheAn, x, z, r, tiefer = 0.04) {
  let m = hoeheAn(x, z);
  for (let k = 0; k < 8; k++) m = Math.min(m, hoeheAn(x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r));
  return m - tiefer;
}
