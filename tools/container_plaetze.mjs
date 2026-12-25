// 24.12.2026 LVL3 Kertsch: Plätze der Container am Westkai → client/welt_kertsch/hafen.json `container` (gemeinsam/hafen.mjs CONTAINER)
// Aufruf: node tools/container_plaetze.mjs [weitere hafen.json …]   (nach jedem Weltbau neu; fester Zufall: gleiche Welt → gleiche Plätze)
// u: m entlang der Kaikante vom Nordende, v: m landeinwärts. Blöcke aus Reihen (quer) und Spalten (längs) mit Gassen; geprüft wird jeder Platz einzeln:
// frei von allem, eben, neben Straßen und Gleisen. Einzelne 20-Fuß-Container stehen offen an den Gassen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d'), W = path.join(wurzel, 'client/welt_kertsch'), datei = path.join(W, 'hafen.json');
const { ladeWelt } = await import(path.join(wurzel, 'server/welt.mjs')), { containerTeile, CONTAINER: M } = await import(path.join(wurzel, 'gemeinsam/hafen.mjs'));
const H = JSON.parse(fs.readFileSync(datei, 'utf8')); delete H.container; fs.writeFileSync(datei, JSON.stringify(H));   // die Welt ohne Container laden
const w = ladeWelt(W), g = w.gelaende, k = w.kollision, strassen = JSON.parse(fs.readFileSync(path.join(W, 'strassen.json'), 'utf8')).strassen;
const A = [334, -194.8], B = [277.6, 344.7], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, nx = uz * -1, nz = ux, richtung = Math.atan2(ux, uz);
const ort = (u, v) => [A[0] + ux * u + nx * v, A[1] + uz * u + nz * v];
let s = 20261224; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const abstand = (x, z) => { let b = 1e9; for (const q of strassen) { const p = q.p, h = q.t === 'rail' ? 1.9 : q.b / 2 + 0.9; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l2)); b = Math.min(b, Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t) - h); } } return b; };
const frei = ([x, z, w, fuss]) => {
  const LL = M.l[fuss] / 2, BB = M.b / 2, S = Math.sin(w), C = Math.cos(w), ys = [];
  for (let u = -LL; u <= LL + 0.01; u += LL / 3) for (const v of [-BB, 0, BB]) { const px = x + u * S + v * C, pz = z + u * C - v * S; if (k.blockiert(px, pz, 0.9) || abstand(px, pz) < 0.2) return false; ys.push(g.terrainAn(px, pz)); }
  return Math.max(...ys) - Math.min(...ys) < 0.24 && Math.min(...ys) > g.meer + 1.2;
};
const aus = [], rund = v => Math.round(v * 1000) / 1000, setze = (u, v, fuss, lagen, offen = 0, dreh = 0) => { const [x, z] = ort(u, v), c = [x, z, richtung + dreh, fuss, lagen]; if (offen) c.push(1); if (!frei(c)) return false; aus.push(c.map(rund)); return true; };
// Block: spalten × reihen Plätze ab (u0, v0); voll: Anteil besetzter Plätze; hoch: höchste Lage
const RB = M.b + 0.16, SL = M.l[40] + 0.45;
function block(u0, v0, spalten, reihen, voll = 0.85, hoch = 3) {
  for (let i = 0; i < spalten; i++) for (let j = 0; j < reihen; j++) {
    if (rnd() > voll) continue; const u = u0 + i * SL + M.l[40] / 2, v = v0 + j * RB + M.b / 2, rand = i === 0 || i === spalten - 1, lagen = 1 + Math.floor(rnd() * (rand ? Math.max(1, hoch - 1) : hoch)), wackel = () => (rnd() - 0.5) * 0.14;
    if (rnd() < 0.3) { for (const q of [-1, 1]) if (rnd() < 0.85) setze(u + q * (M.l[20] / 2 + 0.04), v + wackel(), 20, 1 + Math.floor(rnd() * hoch)); } else setze(u + wackel(), v + wackel(), 40, lagen);
  }
}
// Platz neben dem Frachter (50 × 50 m): drei Reihen Blöcke mit 7-m-Gassen
for (const v of [29, 44.5, 60]) for (const u of [162, 188.5]) block(u, v, u === 162 ? 2 : 1, 3);
// schmaler Platz südlich davon
block(312, 26.5, 2, 3, 0.8); block(345, 24.5, 1, 2, 0.8, 2); block(364, 24.5, 1, 2, 0.8, 2);
// großer Platz im Süden: vier mal drei Blöcke, nach Westen lichter
for (const [i, u] of [404, 437, 470, 503].entries()) for (const [j, v] of [41, 56, 71].entries()) block(u, v, 2, 3, 0.86 - j * 0.12 - (i === 3 ? 0.15 : 0), i === 1 ? 4 : 3);
// Streifen unter den Kränen im Norden: kurze Doppelreihe
block(24, 15.6, 1, 2, 1, 2); block(62, 15.4, 2, 1, 1, 2);
// offene Container an den Gassen und verstreute einzelne
for (const [u, v, dreh] of [[168, 39.6, 0], [197, 55.2, Math.PI], [206, 71, 0.5], [181, 25.2, Math.PI], [330, 37.6, Math.PI], [411, 52.2, 0], [451, 67.3, Math.PI], [484, 52.4, 0], [520, 66.8, Math.PI], [432, 36.6, 0.25]]) setze(u, v, 20, 1, 1, dreh);
for (const [u, v, fuss, dreh] of [[158, 21.5, 20, 0.12], [212, 33, 20, 1.35], [300, 47, 20, 0.35], [299, 62, 40, 0.06], [398, 60, 20, 1.5], [536, 48, 20, 0.7], [466, 60, 20, 1.57], [120, 12.5, 20, 0.03]]) setze(u, v, fuss, 1, 0, dreh);
// nichts darf sich überschneiden
const kreuzt = (a, b) => { const R = [containerTeile([...a.slice(0, 4), 1])[0].ring, containerTeile([...b.slice(0, 4), 1])[0].ring]; for (const [p, q] of [R, [...R].reverse()]) for (let i = 0; i < 4; i++) { const ax = p[(i + 1) % 4][1] - p[i][1], az = p[i][0] - p[(i + 1) % 4][0], P = p.map(o => o[0] * ax + o[1] * az), Q = q.map(o => o[0] * ax + o[1] * az), l = Math.hypot(ax, az); if (Math.min(...Q) >= Math.max(...P) - 0.01 * l || Math.min(...P) >= Math.max(...Q) - 0.01 * l) return false; } return true; };
const gut = []; for (const c of [...aus].sort((a, b) => (b[5] ?? 0) - (a[5] ?? 0))) if (!gut.some(o => kreuzt(o, c))) gut.push(c);
// Platz vor den offenen Türen (3 m): steht dort etwas, bleibt der Container zu
for (const c of gut) if (c[5]) { const S = Math.sin(c[2]), C = Math.cos(c[2]), p = [c[0] + S * (M.l[20] / 2 + 1.6), c[1] + C * (M.l[20] / 2 + 1.6)]; if (k.blockiert(...p, 0.8) || gut.some(o => o !== c && kreuzt(o, [...p, c[2], 20, 1]) && Math.hypot(o[0] - p[0], o[1] - p[1]) < 6)) c.length = 5; }
H.container = gut;
for (const f of [datei, ...process.argv.slice(2)]) { const h = JSON.parse(fs.readFileSync(f, 'utf8')); h.container = gut; fs.writeFileSync(f, JSON.stringify(h)); }
console.log(`${gut.length} Stapel, ${gut.reduce((n, c) => n + c[4], 0)} Container, davon offen ${gut.filter(c => c[5]).length}; verworfen ${aus.length - gut.length} wegen Überschneidung`);
process.exit(0);
