// 13.12. Paket C2: Kreidebilder von Kindern auf den Spielstraßen (living_street) – Himmel und Hölle, Sonne, Blumen, Haus, Figuren, eine Nachricht.
// Nur die Lage (rein rechnerisch, ohne three.js, Node-prüfbar); gezeichnet in client/kreidebilder.mjs. Zwischen den Pflanzkübeln (gemeinsam/strassenmoebel.mjs SPIEL),
// nicht in Einmündungen, auf der Fahrbahn (Mischfläche). Rein sichtbar.
import { glatteLinie, istFahrbahn } from './bodenkarte.mjs';

export const KREIDE = { erster: 19.5, takt: 21, einmuendung: 7, motive: 8, b: 1.25, l: 2.5 };   // Bildfeld b × l m (Seitenverhältnis 1 : 2)
const hash01 = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const abstandZu = (p, x, z) => { let d = Infinity; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue; const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); d = Math.min(d, Math.hypot(x - ax - dx * u, z - az - dz * u)); } return d; };

// [{ x, z, w, m }] – w: Drehung (Bild-Längsachse zeigt nach (sin w, cos w)), m: Motiv 0 … KREIDE.motive-1
export function kreideOrte(sj) {
  const alle = (sj?.strassen ?? []).filter(s => s.p?.length >= 4 && istFahrbahn(s)), aus = [];
  const linien = new Map(alle.map(s => [s, glatteLinie(s.p)]));
  for (const s of alle) {
    if (s.t !== 'living_street') continue;
    const p = linien.get(s); let lauf = 0, naechst = KREIDE.erster;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz); if (l < 1e-6) continue;
      const ux = dx / l, uz = dz / l;
      while (naechst <= lauf + l) {
        const t = naechst - lauf, x0 = ax + ux * t, z0 = az + uz * t; naechst += KREIDE.takt;
        if (alle.some(o => o !== s && abstandZu(linien.get(o), x0, z0) < o.b / 2 + KREIDE.einmuendung)) continue;
        const h = hash01(x0, z0, 1), q = (hash01(x0, z0, 2) - 0.5) * Math.max(0, s.b - KREIDE.b - 0.6), x = x0 - uz * q, z = z0 + ux * q;
        const w = Math.atan2(ux, uz) + (h < 0.5 ? 0 : Math.PI) + (hash01(x0, z0, 3) - 0.5) * 0.5;
        aus.push({ x: +x.toFixed(2), z: +z.toFixed(2), w: +w.toFixed(3), m: Math.floor(hash01(x0, z0, 4) * KREIDE.motive) });
      }
      lauf += l;
    }
  }
  return aus;
}
