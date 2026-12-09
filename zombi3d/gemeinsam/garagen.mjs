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

// Begehbare Garagen (Gregor 8.12.): jede offene Garage ohne Auto bekommt im Grundriss eine rechteckige Bucht hinter dem Tor – der Ring wird zum U.
// Damit stimmen Laufen, Schüsse, Sicht und Kamera von selbst (gemeinsam/kollision.mjs setzeGaragen). Für Server und Client dieselbe Rechnung über die Tor-Instanzen
// (gemeinsam/binaer.mjs instanzenVon(…, 'tor')). Ergebnis: Map Grundriss-Nummer → neuer Ring; die Grundrisse selbst bleiben unverändert.
export const BUCHT = { wand: 0.3, rueck: 0.3, torRand: 0.05, rand: 0.25, tiefMin: 1.6 };
export function garagenBuchten(grund, info, tore) {
  const v = garagenVerzeichnis(grund, info), aus = new Map(); if (!tore?.st) return aus;
  for (let i = 0; i < tore.n; i++) {
    const o = i * tore.st, x = tore.a[o], z = tore.a[o + 2], yaw = tore.a[o + 3], breite = tore.a[o + 4], auf = v.offenes(i, x, z, yaw, breite); if (!auf || auf.auto) continue;
    const ring = aus.get(auf.k) ?? grund[auf.k], nx = Math.sin(yaw), nz = Math.cos(yaw), hb = breite / 2 - BUCHT.torRand, tief = auf.tiefe - BUCHT.rueck; if (tief < BUCHT.tiefMin || hb < 0.6) continue;
    // Kante des Rings, auf der das Tor liegt (parallel zum Tor, beide Torpfosten mit Abstand zu den Ecken)
    let best = -1, bd = 0.5, u1 = 0, u2 = 0;
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k], b = ring[(k + 1) % ring.length], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez); if (l < 2 * hb + 2 * BUCHT.rand) continue;
      if (Math.abs(ex * nx + ez * nz) / l > 0.12) continue;
      const u = ((x - a[0]) * ex + (z - a[1]) * ez) / l, d = Math.abs((x - a[0]) * ez - (z - a[1]) * ex) / l;
      if (d < bd && u - hb >= BUCHT.rand && u + hb <= l - BUCHT.rand) { bd = d; best = k; u1 = (u - hb) / l; u2 = (u + hb) / l; }
    }
    if (best < 0) continue;
    const a = ring[best], b = ring[(best + 1) % ring.length], p = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], p1 = p(u1), p2 = p(u2), q1 = [p1[0] - nx * tief, p1[1] - nz * tief], q2 = [p2[0] - nx * tief, p2[1] - nz * tief];
    if (![q1, q2].every(q => drin(q[0], q[1], ring) && abstandRand(q[0], q[1], ring) >= BUCHT.wand - 0.05)) continue;   // Seiten- und Rückwand bleiben stehen
    const neu = [...ring.slice(0, best + 1), p1, q1, q2, p2, ...ring.slice(best + 1)]; neu.buchten = [...(ring.buchten ?? []), { p1, q1, q2, p2, tor: i }];   // buchten: für Zeichnung und Tests
    aus.set(auf.k, neu);
  }
  return aus;
}

// 0.99.61 Gregor („Türen und Garagentore beim Safehaus“), client/haeuser.mjs
export const INNEN_VOR = 0.2;   // m, um die Tür/Tor an begehbaren Häusern nach außen rücken (Tor dann 3 cm vor der Fassade)
// Öffnung eines Innenplans im Rolltor (Tor-Mitte x/z, rx/rz entlang, nx/nz nach außen, Breite B, Höhe Hh): { u0, u1, y0, y1 } in Tor-Maßen oder null
export function torLoch(liste, x, z, rx, rz, nx, nz, B, Hh) {
  for (const d of liste) {
    const dx = d.x - x, dz = d.z - z, u = dx * rx + dz * rz, n = dx * nx + dz * nz; if (Math.abs(n) > 0.6 || Math.abs(u) > B / 2) continue;
    const fenster = d.art === 'fenster', b = d.b ?? 1.1, y0 = fenster ? (d.y0 ?? 0.85) + 0.05 : 0, y1 = Math.min(Hh, (d.y1 ?? 2.1) + 0.2);
    return { u0: Math.max(-B / 2, u - b / 2 - 0.05), u1: Math.min(B / 2, u + b / 2 + 0.05), y0, y1 };
  }
  return null;
}
