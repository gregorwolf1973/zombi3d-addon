// Paket 3 (Gregor 7.12.): „Autos mit 2 Rädern auf den Gehweg“ – Nachfilter für zombi3d/client/welt/behaelter.json.
// Ein Pkw, der längs einer Straße mit Gehweg auf der Fahrbahn parkt, rückt seitlich so weit hinaus, dass die rechten Räder auf dem Gehweg stehen
// (Mitte HALB_AUF m innerhalb der Fahrbahnkante); wer ganz auf dem Gehweg steht, rückt herein. Nicht, wenn der neue Platz ein Haus, einen Baum oder ein anderes Auto trifft. Der Kofferraum-Behälter
// (art 'auto' an derselben Stelle) wandert mit. Mehrfach aufrufbar: wer schon am Rand steht, bleibt stehen.
// Aufruf: node tools/autos_gehweg.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { glatteLinie, istFahrbahn } from '../zombi3d/gemeinsam/bodenkarte.mjs';
import { imPolygon, randNah } from '../zombi3d/gemeinsam/kollision.mjs';

const ordner = fileURLToPath(new URL('../zombi3d/client/welt/', import.meta.url)), json = n => JSON.parse(fs.readFileSync(ordner + n, 'utf8'));
const strassen = json('strassen.json').strassen, grund = json('haeuser_grund.json'), baeume = json('baeume.json'), datei = ordner + 'behaelter.json', B = json('behaelter.json');
const PKW = new Set(['opel', 'limousine', 'passat', 'golf', 'octavia', 'sprinter']);
const HALB_AUF = -0.05, OHNE_GEHWEG = -0.25, GEHWEG_MIN = 1.2, KNICK = Math.cos(20 * Math.PI / 180), SCHIEB_MAX = 3.2;   // 8.12.: weiter hinaus (Gregor: „stehen noch immer zu weit auf der Straße“); ohne Gehweg mit zwei Rädern auf den Seitenstreifen

const Z = 8, sch = (i, j) => i * 100003 + j, raster = (m, x0, z0, x1, z1, w) => { for (let a = Math.floor(x0 / Z); a <= Math.floor(x1 / Z); a++) for (let b = Math.floor(z0 / Z); b <= Math.floor(z1 / Z); b++) (m.get(sch(a, b)) ?? m.set(sch(a, b), []).get(sch(a, b))).push(w); };
const wege = new Map();
for (const s of strassen) {
  if (!istFahrbahn(s) || s.t === 'rail' || !s.p || s.p.length < 4) continue;
  const p = glatteLinie(s.p);
  for (let i = 0; i + 3 < p.length; i += 2) { const w = { ax: p[i], az: p[i + 1], bx: p[i + 2], bz: p[i + 3], b: s.b, gl: s.gl || 0, gr: s.gr || 0 }; raster(wege, Math.min(w.ax, w.bx) - 8, Math.min(w.az, w.bz) - 8, Math.max(w.ax, w.bx) + 8, Math.max(w.az, w.bz) + 8, w); }
}
const haeuser = new Map(); grund.forEach(p => { if (!p?.length) return; const xs = p.map(q => q[0]), zs = p.map(q => q[1]); raster(haeuser, Math.min(...xs) - 2, Math.min(...zs) - 2, Math.max(...xs) + 2, Math.max(...zs) + 2, p); });
const baumR = new Map(); for (const b of baeume.baeume ?? baeume) { const [x, z] = Array.isArray(b) ? b : [b.x, b.z]; raster(baumR, x, z, x, z, [x, z]); }
const autoR = new Map(); B.autos.forEach(a => raster(autoR, a.x, a.z, a.x, a.z, a));

let n = 0, gesperrt = 0;
for (const a of B.autos) {
  if (!PKW.has(a.art ?? 'opel')) continue;
  let best = null, bd = Infinity;
  for (const w of wege.get(sch(Math.floor(a.x / Z), Math.floor(a.z / Z))) ?? []) {
    const dx = w.bx - w.ax, dz = w.bz - w.az, L = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((a.x - w.ax) * dx + (a.z - w.az) * dz) / (L * L)));
    const vx = a.x - w.ax - t * dx, vz = a.z - w.az - t * dz, d = Math.hypot(vx, vz); if (d < bd) { bd = d; best = { w, ux: dx / L, uz: dz / L, rechts: dx * vz - dz * vx > 0, d }; }
  }
  if (!best || best.d < 0.8) continue;   // nicht an einer Straße oder mitten auf der Fahrbahn
  const { w, ux, uz } = best; if (Math.abs(Math.sin(a.w) * ux + Math.cos(a.w) * uz) < KNICK) continue;   // nur längs geparkte
  const geh = best.rechts ? w.gr : w.gl, mitGeh = geh >= GEHWEG_MIN; if (best.d > w.b / 2 + (mitGeh ? geh + 0.3 : -OHNE_GEHWEG)) continue;   // hinter dem Gehweg (Einfahrt, Hof) oder schon neben der Fahrbahn: bleibt
  const soll = w.b / 2 - (mitGeh ? HALB_AUF : OHNE_GEHWEG), schieb = soll - best.d; if (Math.abs(schieb) <= 0.1 || Math.abs(schieb) > SCHIEB_MAX) continue;   // von der Fahrbahn hinaus oder vom Gehweg herein
  const nx = best.rechts ? uz : -uz, nz = best.rechts ? -ux : ux;   // Normale zur Seite des Autos (rechts: dx*vz - dz*vx > 0 → (uz, -ux)·v > 0 … Vorzeichen unten geprüft)
  const s = Math.sign((a.x - w.ax) * nx + (a.z - w.az) * nz) || 1, x = a.x + nx * s * schieb, z = a.z + nz * s * schieb;
  const ecken = [[2.3, 1.0], [-2.3, 1.0], [2.3, -1.0], [-2.3, -1.0], [0, 1.0], [0, -1.0]].map(([l, q]) => [x + Math.sin(a.w) * l + Math.cos(a.w) * q, z + Math.cos(a.w) * l - Math.sin(a.w) * q]);
  const frei = ecken.every(([ex, ez]) => !(haeuser.get(sch(Math.floor(ex / Z), Math.floor(ez / Z))) ?? []).some(p => imPolygon(p, ex, ez) || randNah(p, ex, ez, 0.3))
    && !(baumR.get(sch(Math.floor(ex / Z), Math.floor(ez / Z))) ?? []).some(([bx, bz]) => Math.hypot(bx - ex, bz - ez) < 0.8))
    && !(autoR.get(sch(Math.floor(x / Z), Math.floor(z / Z))) ?? []).some(o => o !== a && Math.hypot(o.x - x, o.z - z) < 4.6 && Math.hypot(o.x - a.x, o.z - a.z) > 0.01);
  if (!frei) { gesperrt++; continue; }
  const kof = B.behaelter.find(b => b.art === 'auto' && Math.abs(b.x - a.x) < 0.01 && Math.abs(b.z - a.z) < 0.01);
  a.x = Math.round(x * 100) / 100; a.z = Math.round(z * 100) / 100; if (kof) { kof.x = a.x; kof.z = a.z; }
  n++;
}
console.log(`${n} Autos halb auf den Gehweg gerückt, ${gesperrt} blieben (Haus, Baum oder Auto im Weg)`);
fs.writeFileSync(datei, JSON.stringify(B));
