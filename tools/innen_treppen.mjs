// Treppenprobe für Hauspläne (0.37.0): Läuft eine Figur (Körperradius wie im Spiel) vom Fuß der Treppe hinauf ins Obergeschoss und vom Treppenabsatz wieder hinunter?
// Sehr verwinkelte Grundrisse und Erker können die Treppe im Obergeschoss zustellen; solche Häuser bleiben zu (tools/innen_vorbereiten.mjs). Dieselbe Probe macht tests/obergeschoss.test.mjs.
import { Innen } from '../zombi3d/gemeinsam/innenwelt.mjs';
import { Kollision } from '../zombi3d/gemeinsam/kollision.mjs';
import { bewegeSpieler } from '../zombi3d/gemeinsam/bewegung.mjs';
import { MOEBEL } from '../zombi3d/gemeinsam/moebelkatalog.mjs';

export function treppenProbe(plaene) {
  const inn = new Innen({ version: 1, haeuser: plaene }), k = new Kollision([], 1e5); k.innen = inn; inn.tuerenIgnorieren = true; const schlecht = [];
  for (const h of inn.haeuser) {
    const T = h.treppe; if (!T || !h.plan.og) continue;
    const p = { x: T.unten[0], z: T.unten[1], blick: 0, anim: 'stehen', ebene: 0 }; let oben = false;
    for (let i = 0; i < 90; i++) { bewegeSpieler(p, { dx: T.ux, dz: T.uz, s: 0, b: 0, d: 0.1 }, k); if (p.ebene === 1) oben = true; }
    if (!oben || p.ebene !== 1) { schlecht.push(h.plan.id); continue; }
    p.x = T.oben[0]; p.z = T.oben[1]; p.ebene = 1;
    for (let i = 0; i < 160; i++) bewegeSpieler(p, { dx: -T.ux, dz: -T.uz, s: 0, b: 0, d: 0.1 }, k);
    if (p.ebene !== 0) schlecht.push(h.plan.id);
  }
  return schlecht;
}

// Erreichbarkeit im Haus (Flutfüllung mit Körperradius 0,4 m, Raster 0,1 m) – dieselbe Probe wie tests/obergeschoss.test.mjs und tests/innen.test.mjs:
// Treppe unten im EG von der Haustür aus, Treppenabsatz im OG frei, beide Seiten jeder OG-Tür und alle OG-Behälter vom Absatz aus. Schlechte Häuser: Liste der Plan-Ids.
const KOERPER = 0.4;
function flut(inn, h, x0, z0, eb, st = 0.1) {
  const [bx0, bz0, bx1, bz1] = h.bbox, nx = Math.ceil((bx1 - bx0) / st) + 1, nz = Math.ceil((bz1 - bz0) / st) + 1, ges = new Uint8Array(nx * nz);
  const frei = (i, j) => !inn.blockiert(bx0 + i * st, bz0 + j * st, KOERPER, eb), zel = (x, z) => [Math.round((x - bx0) / st), Math.round((z - bz0) / st)];
  let [si, sj] = zel(x0, z0); outer: for (let r = 0; r <= 2; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (frei(si + a, sj + b)) { si += a; sj += b; break outer; }
  const q = [[si, sj]]; if (!frei(si, sj)) return () => false; ges[si * nz + sj] = 1;
  for (let h2 = 0; h2 < q.length; h2++) { const [i, j] = q[h2]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || ges[u * nz + v]) continue; ges[u * nz + v] = 2; if (frei(u, v)) { ges[u * nz + v] = 1; q.push([u, v]); } } }
  return (x, z) => { const [i, j] = zel(x, z); return i >= 0 && j >= 0 && i < nx && j < nz && ges[i * nz + j] === 1; };
}
export function ogProbe(plaene) {
  const inn = new Innen({ version: 1, haeuser: plaene }), schlecht = []; inn.tuerenIgnorieren = true;   // Wohnungstüren der Hochhäuser gehen auf
  for (const h of inn.haeuser) {
    const T = h.treppe, og = h.plan.og; if (!T || !og) continue;
    const fEg = flut(inn, h, h.plan.eingang[0], h.plan.eingang[1], 0); let ok = fEg(T.unten[0], T.unten[1]);
    const f = flut(inn, h, og.eingang[0], og.eingang[1], 1); ok = ok && f(og.eingang[0], og.eingang[1]);
    for (const t of og.tueren) { if (inn.blockiert(t.x, t.z, KOERPER, 1)) ok = false; for (const s of [1, -1]) { const x = t.x + s * t.nx * 0.75, z = t.z + s * t.nz * 0.75; if (!inn.blockiert(x, z, KOERPER + 0.03, 1) && !f(x, z)) ok = false; } }
    for (const b of og.behaelter) { const m = MOEBEL[b.mb]; if (!m) continue; if (!f(b.x + Math.sin(b.b) * (m.t / 2 + 0.55), b.z + Math.cos(b.b) * (m.t / 2 + 0.55))) ok = false; }
    if (!ok) schlecht.push(h.plan.id);
  }
  return schlecht;
}
