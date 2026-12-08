// Paket 3 (Gregor 7.12.): „Bäume mitten auf Gehwegen weg“ – Nachfilter für zombi3d/client/welt/baeume.json (nach tools/welt_vorbereiten.py laufen lassen).
// Weg kommt ein Baum, dessen Stamm auf der Fahrbahn, im Gehwegband einer Straße (bis RAND m vor der äußeren Kante) oder mitten auf einem Fuß-/Radweg steht –
// gemessen an den gezeichneten, geglätteten Wegen (gemeinsam/bodenkarte.mjs). Gefällte Bäume werden nicht gespeichert, die Indizes dürfen sich verschieben.
// Aufruf: node tools/baeume_gehweg.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { glatteLinie, istFahrbahn } from '../zombi3d/gemeinsam/bodenkarte.mjs';

const ordner = fileURLToPath(new URL('../zombi3d/client/welt/', import.meta.url)), datei = ordner + 'baeume.json';
const strassen = JSON.parse(fs.readFileSync(ordner + 'strassen.json', 'utf8')).strassen, baeume = JSON.parse(fs.readFileSync(datei, 'utf8'));
const RAND = 0.35, FUSS_RAND = 0.3;
const Z = 8, sch = (i, j) => i * 100003 + j, wege = new Map();
for (const s of strassen) {
  if (s.t === 'rail' || !s.p || s.p.length < 4) continue;
  const p = glatteLinie(s.p), fahr = istFahrbahn(s);
  // Reichweite je Seite, in der kein Stamm stehen darf
  const links = fahr ? s.b / 2 + Math.max(0, (s.gl || 0) - RAND) : Math.max(1.2, s.b) / 2 + FUSS_RAND, rechts = fahr ? s.b / 2 + Math.max(0, (s.gr || 0) - RAND) : links;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const w = { ax: p[i], az: p[i + 1], bx: p[i + 2], bz: p[i + 3], links, rechts }, r = Math.max(links, rechts) + 1;
    for (let a = Math.floor((Math.min(w.ax, w.bx) - r) / Z); a <= Math.floor((Math.max(w.ax, w.bx) + r) / Z); a++)
      for (let b = Math.floor((Math.min(w.az, w.bz) - r) / Z); b <= Math.floor((Math.max(w.az, w.bz) + r) / Z); b++) (wege.get(sch(a, b)) ?? wege.set(sch(a, b), []).get(sch(a, b))).push(w);
  }
}
const aufWeg = (x, z) => (wege.get(sch(Math.floor(x / Z), Math.floor(z / Z))) ?? []).some(w => {
  const dx = w.bx - w.ax, dz = w.bz - w.az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - w.ax) * dx + (z - w.az) * dz) / l2));
  const vx = x - w.ax - t * dx, vz = z - w.az - t * dz; return Math.hypot(vx, vz) < (dx * vz - dz * vx > 0 ? w.rechts : w.links);
});
const bleiben = baeume.filter(([x, z]) => !aufWeg(x, z));
console.log(`${baeume.length} Bäume, ${baeume.length - bleiben.length} standen auf Fahrbahn, Gehweg oder Fußweg → ${bleiben.length}`);
fs.writeFileSync(datei, JSON.stringify(bleiben));
