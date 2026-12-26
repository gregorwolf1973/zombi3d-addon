// 26.12.2026 Streifen mit hohem Gras am Straßenrand suchen → gemeinsam/hochgras_daten.mjs (Gregor: in Kertsch an vielen Stellen, in Königsdorf an weniger, in Geretsried an ganz wenigen)
// Aufruf: node tools/hochgras_bauen.mjs   (fester Zufall: gleiche Welt → gleiches Ergebnis; nach jedem Weltbau neu)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d'), imp = m => import(path.join(wurzel, m)), ZIEL = path.join(wurzel, 'gemeinsam/hochgras_daten.mjs');
fs.writeFileSync(ZIEL, 'export const HOCHGRAS = { kertsch: [], koenigsdorf: [], geretsried: [] };\n');   // die Welten ohne die alten Streifen laden
const { ladeWelt } = await imp('server/welt.mjs'), { hash01 } = await imp('gemeinsam/front.mjs'), { glatteLinie } = await imp('gemeinsam/bodenkarte.mjs'), { Raster } = await imp('gemeinsam/raster.mjs'), { LANDEBAHN } = await imp('gemeinsam/transportflug.mjs');
// zahl: höchstens so viele; abstand: m zwischen den Mitten; arten: Anteile; fuss: auch an Fuß- und Feldwegen
const ORTE = { kertsch: { ordner: 'welt_kertsch', zahl: 120, abstand: 30, arten: [['gras', 0.62], ['halm', 0.24], ['stroh', 0.14]] }, koenigsdorf: { ordner: 'welt_koenigsdorf', zahl: 26, abstand: 60, arten: [['stroh', 1]] }, geretsried: { ordner: 'welt', zahl: 9, abstand: 190, arten: [['stroh', 1]] } };
const rd = v => Math.round(v * 100) / 100, aus = {};
for (const [ort, O] of Object.entries(ORTE)) {
  const W = path.join(wurzel, 'client', O.ordner), welt = ladeWelt(W), kol = welt.kollision, gel = welt.gelaende, sj = JSON.parse(fs.readFileSync(path.join(W, 'strassen.json'), 'utf8')), ew = gel.erdwerke, start = welt.start?.[0] ?? { x: 0, z: 0 }, bahn = LANDEBAHN[ort];
  const strassen = sj.strassen.filter(s => s.p.length >= 4 && s.t !== 'steps').map(s => ({ ...s, g: s.p.length >= 6 ? glatteLinie(s.p) : s.p })), R = new Raster(16);
  strassen.forEach((s, nr) => { for (let i = 0; i + 3 < s.g.length; i += 2) R.setze(Math.min(s.g[i], s.g[i + 2]) - 8, Math.min(s.g[i + 1], s.g[i + 3]) - 8, Math.max(s.g[i], s.g[i + 2]) + 8, Math.max(s.g[i + 1], s.g[i + 3]) + 8, [nr, i]); });
  const rand = (x, z) => { let d = Infinity; for (const [nr, i] of R.bei(x, z)) { const s = strassen[nr], [ax, az, bx, bz] = s.g.slice(i, i + 4), dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(ax + dx * u - x, az + dz * u - z) - (s.t === 'rail' ? 2.2 : (s.b ?? 2) / 2)); } return d; };
  const inFeld = (x, z) => welt.felder?.drin(x, z, 1.5), aufBahn = (x, z) => { if (!bahn) return false; const c = Math.cos(bahn.winkel), s = Math.sin(bahn.winkel), dx = x - bahn.x, dz = z - bahn.z; return Math.abs(dx * c + dz * s) < (bahn.lang ?? 400) / 2 + 40 && Math.abs(dz * c - dx * s) < 26; };
  const nass = (x, z) => gel.terrainAn(x, z) < (gel.meer ?? -99) + 0.5 || gel.seen?.some(s => x > s.kasten[0] - 2 && x < s.kasten[2] + 2 && z > s.kasten[1] - 2 && z < s.kasten[3] + 2 && gel.terrainAn(x, z) < s.y + 0.3), sm = gel.schlammKarte ?? kol.schlammKarte ?? null;
  const ok = (x, z) => !(kol.grenze && !kol.grenze.innen(x, z)) && welt.boden?.bei(x, z) === 'gras' && (welt.innen?.hausAn(x, z) ?? -1) < 0 && !kol.blockiert(x, z, 0.6) && rand(x, z) > 0.15 && !inFeld(x, z) && !aufBahn(x, z) && !nass(x, z) && !(ew && !ew.frei(x, z, 2.5)) && !((sm?.an?.(x, z)?.[0] ?? 0) > 0.2) && Math.hypot(x - start.x, z - start.z) > 45 && !welt.autos.some(a => Math.abs(a.x - x) < 4 && Math.abs(a.z - z) < 4);
  const kand = [];
  strassen.forEach((s, nr) => {
    if (s.t === 'rail' || s.t === 'pedestrian') return; const g = s.g, h = (k, q) => hash01(nr * 997 + k, q, 2612); let L = 0; const lagen = [0]; for (let i = 0; i + 3 < g.length; i += 2) lagen.push(L += Math.hypot(g[i + 2] - g[i], g[i + 3] - g[i + 1]));
    const an = m => { let i = 0; while (i < lagen.length - 2 && lagen[i + 1] < m) i++; const t = (m - lagen[i]) / (lagen[i + 1] - lagen[i] || 1); return [g[i * 2] + (g[i * 2 + 2] - g[i * 2]) * t, g[i * 2 + 1] + (g[i * 2 + 3] - g[i * 2 + 1]) * t]; };
    for (let m = 4, k = 0; m < L - 12; m += 9, k++) for (const seite of [-1, 1]) {
      const lang = Math.min(L - m - 2, 13 + 30 * h(k, seite + 5) ** 1.3), b = 1.5 + 0.5 * h(k, seite + 8), p = an(m), q = an(m + lang), mi = an(m + lang / 2), l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 12 || Math.abs((mi[0] - p[0]) * (q[1] - p[1]) - (mi[1] - p[1]) * (q[0] - p[0])) / l > 0.55) continue;   // nur gerade Stücke
      const ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l, ab = (s.b ?? 2) / 2 + Math.max(0, seite < 0 ? s.gl ?? 0 : s.gr ?? 0) + 0.45 + 0.8 * h(k, seite + 11) + b, x = (p[0] + q[0]) / 2 - uz * seite * ab, z = (p[1] + q[1]) / 2 + ux * seite * ab; let gut = 0, alle = 0;
      for (let u = -l / 2; u <= l / 2 + 0.01; u += 1.5) for (const v of [-b, 0, b]) { alle++; if (ok(x + ux * u - uz * v, z + uz * u + ux * v)) gut++; }
      if (gut / alle > 0.95) kand.push({ x, z, a: l / 2, b, w: Math.atan2(uz, ux), note: h(k, seite + 14), wahl: h(k, seite + 17) });
    }
  });
  const l = []; for (const c of kand.sort((a, b) => a.note - b.note)) { if (l.length >= O.zahl) break; if (l.some(q => Math.hypot(q.x - c.x, q.z - c.z) < O.abstand)) continue; l.push(c); }
  aus[ort] = l.map(c => { let w = c.wahl, art = O.arten.at(-1)[0]; for (const [n, t] of O.arten) { if (w < t) { art = n; break; } w -= t; } return [art, rd(c.x), rd(c.z), rd(c.a), rd(c.b), Math.round(c.w * 1e4) / 1e4]; });
  console.log(ort, 'geprüft', kand.length, 'gesetzt', l.length, 'Meter', Math.round(l.reduce((s, c) => s + c.a * 2, 0)), aus[ort].reduce((s, q) => (s[q[0]] = (s[q[0]] ?? 0) + 1, s), {}));
}
fs.writeFileSync(ZIEL, `// Erzeugt von tools/hochgras_bauen.mjs: [Art, x, z, halbe Länge, halbe Breite, Drehung] je Streifen (gemeinsam/hochgras.mjs)\nexport const HOCHGRAS = {\n${Object.entries(aus).map(([o, l]) => `  ${o}: [\n${l.map(q => '    ' + JSON.stringify(q).replaceAll('"', "'").replaceAll(',', ', ')).join(',\n')}\n  ]`).join(',\n')}\n};\n`);
process.exit(0);
