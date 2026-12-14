// 13.12. Paket C3 (Gregor: in beiden Spielarten): verlassene Autos am Straßenrand stehen zum Teil schräg und ragen in die Fahrbahn, als wären sie in Eile
// abgestellt; neben manchen liegen Koffer und Taschen (nur Bild, client/strassenchaos.mjs). Server und Client rufen mitSchraegenAutos mit derselben Liste
// auf (zuletzt, nach Parkbuchten, Bussen und Anhängern – sie zählen beim Platzprüfen mit): nur Lage und Drehung ändern sich, Reihenfolge und Zahl bleiben (Kofferraum-Ids).
import { glatteLinie, istFahrbahn } from './bodenkarte.mjs';
import { FAHRZEUGE } from './fahrzeuge.mjs';
import { imPolygon } from './kollision.mjs';

export const CHAOS = { anteil: 0.45, randNah: 4.5, drehMin: 0.22, drehMax: 0.55, rein: [0.5, 1.1], luft: 0.35, kofferAnteil: 0.45 };
const hash01 = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const RANG = new Set(['residential', 'unclassified', 'tertiary', 'secondary', 'living_street']);

function naechste(linien, x, z) {
  let best = null;
  for (const [s, p] of linien) for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), fx = ax + dx * u, fz = az + dz * u, d = Math.hypot(x - fx, z - fz);
    if (!best || d < best.d) { const l = Math.sqrt(l2); best = { s, d, fx, fz, ux: dx / l, uz: dz / l }; }
  }
  return best;
}

const ecken = (x, z, w, L, B) => { const s = Math.sin(w), c = Math.cos(w); return [[L, B], [L, -B], [-L, -B], [-L, B]].map(([u, v]) => [x + s * u + c * v, z + c * u - s * v]); };
function ueberlappt(P, Q) {
  for (const R of [P, Q]) for (let i = 0; i < 4; i++) {
    const [x1, z1] = R[i], [x2, z2] = R[(i + 1) % 4], nx = z1 - z2, nz = x2 - x1, a = P.map(([x, z]) => x * nx + z * nz), b = Q.map(([x, z]) => x * nx + z * nz);
    if (Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)) return false;
  }
  return true;
}
// autos: Liste aus behaelter.json (wird verändert), sj: strassen.json, ringe: Hausumrisse. Gibt die Liste zurück.
export function mitSchraegenAutos(autos, sj, ringe = []) {
  if (!autos?.length || !sj?.strassen) return autos;
  const linien = sj.strassen.filter(s => s.p?.length >= 4 && istFahrbahn(s) && RANG.has(s.t)).map(s => [s, glatteLinie(s.p)]);
  const parken = (sj.parken ?? []).map(f => { const q = []; for (let i = 0; i + 1 < f.length; i += 2) q.push([f[i], f[i + 1]]); return q; });
  const kaesten = ringe.map(r => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } return [a, b, c, d]; });
  const imHaus = (x, z) => ringe.some((r, i) => { const k = kaesten[i]; return x >= k[0] && x <= k[2] && z >= k[1] && z <= k[3] && imPolygon(r, x, z); });
  autos.forEach((a, k) => {
    const F = FAHRZEUGE[a.art]; if (!F?.zivil || a.art === 'sprinter' || a.art === 'bus' || a.art.startsWith('anh') || a.bucht || hash01(a.x, a.z, 1) > CHAOS.anteil || parken.some(q => imPolygon(q, a.x, a.z))) return;
    const f = naechste(linien, a.x, a.z); if (!f || f.d > f.s.b / 2 + CHAOS.randNah || f.d < f.s.b / 2 - 1.2) return;
    const qx = (f.fx - a.x) / (f.d || 1), qz = (f.fz - a.z) / (f.d || 1), rein = CHAOS.rein[0] + (CHAOS.rein[1] - CHAOS.rein[0]) * hash01(a.x, a.z, 2);
    const seite = Math.sign(Math.cos(a.w) * qx - Math.sin(a.w) * qz) || 1, dreh = (CHAOS.drehMin + (CHAOS.drehMax - CHAOS.drehMin) * hash01(a.x, a.z, 3)) * seite;   // Bug zur Fahrbahn (+w dreht nach rechts)
    const x = a.x + qx * rein, z = a.z + qz * rein, w = a.w + dreh;
    const L = (F.l ?? 4.4) / 2, B = (F.b ?? 1.8) / 2, s = Math.sin(w), c = Math.cos(w);
    if ([[L, B], [L, -B], [-L, B], [-L, -B]].some(([u, v]) => imHaus(x + s * u + c * v, z + c * u - s * v))) return;
    const meine = ecken(x, z, w, L + CHAOS.luft, B + CHAOS.luft);   // mit Luft gegen alle Fahrzeuge in der Nähe (Rechtecke, nicht nur Mittelpunkte)
    if (autos.some((o, j) => { if (j === k || Math.hypot(o.x - x, o.z - z) > 12) return false; const G = FAHRZEUGE[o.art] ?? {}; return ueberlappt(meine, ecken(o.x, o.z, o.w ?? 0, (G.l ?? 4.4) / 2, (G.b ?? 1.8) / 2)); })) return;
    a.x = +x.toFixed(2); a.z = +z.toFixed(2); a.w = +w.toFixed(4); a.schraeg = hash01(a.x, a.z, 4) < CHAOS.kofferAnteil ? 2 : 1;   // 2: mit Koffern
  });
  return autos;
}

// Koffer und Taschen neben den schrägen Autos (nur Bild): [{ x, z, w, art: 0 Koffer stehend, 1 Koffer liegend, 2 Reisetasche, f: Farbnummer }]
export function koffer(autos) {
  const aus = [];
  for (const a of autos ?? []) {
    if (a.schraeg !== 2) continue; const F = FAHRZEUGE[a.art] ?? {}, L = (F.l ?? 4.4) / 2, B = (F.b ?? 1.8) / 2, s = Math.sin(a.w), c = Math.cos(a.w);
    const n = 1 + Math.floor(hash01(a.x, a.z, 5) * 3);
    for (let i = 0; i < n; i++) {
      const u = -L - 0.5 - 0.3 * hash01(a.x, a.z, 10 + i) + (i === 2 ? L * 0.8 : 0), v = (hash01(a.x, a.z, 20 + i) - 0.5) * B * 2 + (i === 2 ? B + 0.5 : 0);   // hinter dem Heck, einer neben der Fahrertür
      aus.push({ x: +(a.x + s * u + c * v).toFixed(2), z: +(a.z + c * u - s * v).toFixed(2), w: +(a.w + (hash01(a.x, a.z, 30 + i) - 0.5) * 2.4).toFixed(3), art: Math.floor(hash01(a.x, a.z, 40 + i) * 3), f: Math.floor(hash01(a.x, a.z, 50 + i) * 6) });
    }
  }
  return aus;
}
