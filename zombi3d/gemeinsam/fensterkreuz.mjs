import { imPolygon } from './kollision.mjs';
// Paket 3 (Gregor 7.12.): „Fensterkreuze bei 70 % der Häuser weg“ – 1 = Fenster i behält Kreuzstock und Sprossen. Gleich für alle Fenster eines Hauses
import { amUmriss } from './sonderhaeuser.mjs';
export const KREUZ_ANTEIL = 0.3;
export function kreuzJeHaus(fenster, grund, dh, sonder = []) {   // sonder: Häuser mit kreuz: true haben immer Sprossen (Rathaus)
  const Z = 16, raster = new Map(), aus = new Uint8Array(fenster.length);
  (grund ?? []).forEach((p, h) => { if (!p?.length) return; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let a = Math.floor(x0 / Z); a <= Math.floor(x1 / Z); a++) for (let b = Math.floor(z0 / Z); b <= Math.floor(z1 / Z); b++) { const k = a * 100003 + b; (raster.get(k) ?? raster.set(k, []).get(k)).push(h); } });
  fenster.forEach((w, i) => {
    const x = w.x - Math.sin(w.yaw) * 0.4, z = w.z - Math.cos(w.yaw) * 0.4;
    const h = (raster.get(Math.floor(x / Z) * 100003 + Math.floor(z / Z)) ?? []).find(h => imPolygon(grund[h], x, z));
    aus[i] = dh(h ?? (Math.floor(w.x / 8) * 7919 + Math.floor(w.z / 8)) + 1e6 * (h == null), 0, 11) < KREUZ_ANTEIL ? 1 : 0;
  });
  for (const s of sonder) if (s.kreuz) fenster.forEach((w, i) => { if (Math.abs(w.x - s.ring[0][0]) < 80 && Math.abs(w.z - s.ring[0][1]) < 80 && amUmriss(s.ring, w.x, w.z, s.umriss)) aus[i] = 1; });
  return aus;
}
