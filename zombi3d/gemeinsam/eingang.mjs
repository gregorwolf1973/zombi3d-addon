// Hauseingänge (Gregor 13.12.): Außenlampe neben der Tür, Fußmatte, Blumenkübel – feste Auswahl per hash01 aus haeuser_info (Wohnhäuser mit `tuer` = [x, y, z, nx, nz],
// Normale nx/nz zeigt nach außen). Reine Rechnung, Server und Client gleich; Darstellung client/eingang.mjs, Licht client/nachtlicht.mjs (eingangQuellen).
import { hash01 } from './front.mjs';

export const SAAT = 417, LAMPE_ANTEIL = 0.6, MATTE_ANTEIL = 0.7, KUEBEL_ANTEIL = 0.45;
export const LAMPE_ABSTAND = 0.95, LAMPE_HOEHE = 2.05;
const FARBE_LAMPE = [1, 0.8, 0.5];

// → [{ haus, x, y, z, nx, nz, lampe: ±1 (Seite) | 0, matte: bool, kuebel: ±1 | 0, kuebelArt: 0|1 }]
export function eingaenge(haeuser) {
  const aus = [];
  haeuser.forEach((h, i) => {
    if (h.kl !== 'wohn' || !h.tuer) return;
    const [x, y, z, nx, nz] = h.tuer, seite = hash01(i, 1, SAAT) < 0.5 ? 1 : -1;
    const lampe = hash01(i, 2, SAAT) < LAMPE_ANTEIL ? seite : 0, matte = hash01(i, 3, SAAT) < MATTE_ANTEIL;
    const kuebel = hash01(i, 4, SAAT) < KUEBEL_ANTEIL ? (lampe ? -lampe : seite) : 0;
    aus.push({ haus: i, x, y, z, nx, nz, lampe, matte, kuebel, kuebelArt: hash01(i, 5, SAAT) < 0.5 ? 0 : 1 });
  });
  return aus;
}
// Lichtquellen für die Lichtkarte (Format wie fensterQuellen): schwaches warmes Licht der Außenlampen
export function eingangQuellen(haeuser) {
  const aus = [];
  for (const e of eingaenge(haeuser)) {
    if (!e.lampe) continue;
    const tx = -e.nz * e.lampe, tz = e.nx * e.lampe;
    aus.push({ art: 'fenster', x: e.x + tx * LAMPE_ABSTAND + e.nx * 0.25, z: e.z + tz * LAMPE_ABSTAND + e.nz * 0.25, nx: e.nx, nz: e.nz, b: 0.3, hoehe: LAMPE_HOEHE - 0.2, rgb: FARBE_LAMPE, stark: 0.35, phase: 0 });
  }
  return aus;
}
