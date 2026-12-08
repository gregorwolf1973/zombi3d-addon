// 0.63.0 Garagen (nur Optik): welche Dachfarbe jede bekommt, welche Tore offen stehen und ob ein Auto drin steht. Reine Rechnung über die Grundrisse
// (welt/haeuser_grund.json) und die Gebäudeklasse (haeuser_info.json); je Gebäude und Tor fest, also für alle Spieler gleich.
export const OFFEN_ANTEIL = 0.2, AUTO_ANTEIL = 0.3;                // jede fünfte Garage offen, davon 30 % mit Auto
export const FLACH_DACH = [[72, 74, 80], [148, 140, 126], [84, 112, 58], [104, 110, 120], [120, 96, 78]];   // Bitumen, Kies, begrünt, Blech, Braun
export const STEIL_DACH = [[158, 74, 52], [78, 78, 86], [128, 62, 48], [96, 74, 62]];
export const KANTE = [[198, 202, 206], [68, 72, 80], [122, 86, 62]];
export const TOR_FREI = 1.5, AUTO_FREI = 5.5;              // m freie Fläche vor dem Tor, damit es offen steht bzw. ein Auto drin sein darf (es muss herausfahren können)
export const GARAGEN_AUTOS = { limousine: 4.47, golf: 4.15, passat: 4.77, octavia: 4.69 };

export const zufall = (n, salz) => { let h = ((n + 1) * 2654435761 + salz * 40503) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const ZELLE = 8;
const drin = (x, z, p) => { let a = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) a = !a; return a; };
export function abstandRand(x, z, p) {
  let best = Infinity;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz)); }
  return best;
}
// Strahl (x, z) in Richtung (rx, rz): Abstand zum nächsten Rand
export function strahlRand(x, z, rx, rz, p) {
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], ex = b[0] - a[0], ez = b[1] - a[1], n = rx * ez - rz * ex; if (Math.abs(n) < 1e-9) continue;
    const t = ((a[0] - x) * ez - (a[1] - z) * ex) / n, u = ((a[0] - x) * rz - (a[1] - z) * rx) / n;
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.min(best, t);
  }
  return best;
}
export function garagenVerzeichnis(grund, info) {
  const raster = new Map(), nrn = [];
  (info ?? []).forEach((h, k) => {
    if (h.kl !== 'garage' || !grund[k]) return;
    nrn.push(k); const xs = grund[k].map(q => q[0]), zs = grund[k].map(q => q[1]);
    for (let i = Math.floor((Math.min(...xs) - 0.6) / ZELLE); i <= Math.floor((Math.max(...xs) + 0.6) / ZELLE); i++) for (let j = Math.floor((Math.min(...zs) - 0.6) / ZELLE); j <= Math.floor((Math.max(...zs) + 0.6) / ZELLE); j++) { const s = i + ',' + j; (raster.get(s) ?? raster.set(s, []).get(s)).push(k); }
  });
  const alle = new Map();   // alle Gebäude, für den Platz vor dem Tor
  grund.forEach((p, k) => { if (!p?.length) return; const xs = p.map(q => q[0]), zs = p.map(q => q[1]); for (let i = Math.floor(Math.min(...xs) / ZELLE); i <= Math.floor(Math.max(...xs) / ZELLE); i++) for (let j = Math.floor(Math.min(...zs) / ZELLE); j <= Math.floor(Math.max(...zs) / ZELLE); j++) { const s = i + ',' + j; (alle.get(s) ?? alle.set(s, []).get(s)).push(k); } });
  // freie Strecke (m, höchstens 8) vor dem Tor bis zum nächsten anderen Gebäude, gemessen an Mitte und beiden Seiten
  const platzDavor = (x, z, nx, nz, breite, selbst) => {
    const nah = new Set(); for (let i = Math.floor((x - 10) / ZELLE); i <= Math.floor((x + 10) / ZELLE); i++) for (let j = Math.floor((z - 10) / ZELLE); j <= Math.floor((z + 10) / ZELLE); j++) for (const k of alle.get(i + ',' + j) ?? []) if (k !== selbst) nah.add(k);
    let frei = 8;
    for (const q of [-0.4, 0, 0.4]) { const px = x + nx * 0.2 + nz * q * breite, pz = z + nz * 0.2 - nx * q * breite; for (const k of nah) frei = Math.min(frei, drin(px, pz, grund[k]) ? 0 : strahlRand(px, pz, nx, nz, grund[k]) + 0.2); }
    return frei;
  };
  // Garage, in der (oder bis `rand` m daneben) der Punkt liegt; -1 = keine
  const bei = (x, z, rand = 0.4) => (raster.get(Math.floor(x / ZELLE) + ',' + Math.floor(z / ZELLE)) ?? []).find(k => drin(x, z, grund[k]) || abstandRand(x, z, grund[k]) <= rand) ?? -1;
  // Tor-Instanz i an (x, z), Blickrichtung yaw (außen), Breite breite: null = zu bzw. kein Garagentor; sonst Maße des Innenraums und ggf. das Auto
  const offenes = (i, x, z, yaw, breite) => {
    const k = bei(x, z); if (k < 0 || zufall(i, 3) >= OFFEN_ANTEIL) return null;
    const p = grund[k], nx = Math.sin(yaw), nz = Math.cos(yaw), davor = platzDavor(x, z, nx, nz, breite, k); if (davor < TOR_FREI) return null;
    const weit = strahlRand(x - nx * 0.3, z - nz * 0.3, -nx, -nz, p);
    if (!Number.isFinite(weit)) return null;
    const tiefe = Math.min(7, weit + 0.3 - 0.15); if (tiefe < 1.8) return null;
    const mx = x - nx * tiefe / 2, mz = z - nz * tiefe / 2, seite = v => Math.min(strahlRand(mx, mz, nz * v, -nx * v, p), breite / 2 + 0.35) - 0.08;
    const links = seite(-1), rechts = seite(1); if (!(links > 0.8 && rechts > 0.8)) return null;
    const arten = Object.keys(GARAGEN_AUTOS).filter(a => GARAGEN_AUTOS[a] + 0.35 <= tiefe);
    const auto = davor >= AUTO_FREI && arten.length && links + rechts >= 2.1 && zufall(i, 5) < AUTO_ANTEIL ? arten[Math.floor(zufall(i, 7) * arten.length)] : null;
    return { k, tiefe, links, rechts, davor, auto, vorwaerts: zufall(i, 9) < 0.7 };
  };
  const innen = (x, z, k) => k >= 0 && drin(x, z, grund[k]);   // 0.98.1: liegt der Punkt wirklich im Grundriss (nicht nur am Rand)?
  return { nrn, bei, innen, offenes, grund };
}
