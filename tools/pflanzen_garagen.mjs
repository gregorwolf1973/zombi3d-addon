// 0.99.152 Gregor 11.12. (Paket L4): keine Büsche und Pflanzen auf oder an Garagendächern. Büsche (Bush_*) stehen höchstens so nah an einer Garage, dass ihre Kuppel
// nicht über das Dach ragt (1,4 m Abstand zur Wand), übrige Pflanzen (Farn, Blumen, Blattpflanze) 0,6 m; Gras bleibt. Außerdem entfallen Bäume, deren Stamm im Grundriss
// oder bis 1,8 m (niedrige Bäume unter 9 m: bis 5,5 m) an einer Garage steht. Schreibt client/welt/pflanzen.json und baeume.json (Server und Client lesen dieselben Dateien). Idempotent.
// Aufruf: node tools/pflanzen_garagen.mjs (nach tools/pflanzen_platzieren.mjs)
import fs from 'node:fs';
import path from 'node:path';

const ORDNER = process.env.ZOMBI3D_WELT || path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/welt');
const lies = f => JSON.parse(fs.readFileSync(path.join(ORDNER, f), 'utf8'));
const grund = lies('haeuser_grund.json'), info = lies('haeuser_info.json').haeuser, pfl = lies('pflanzen.json'), baeume = lies('baeume.json');
const abstandKante = (r, x, z) => {
  let m = Infinity;
  for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
    const [a, b] = r[k], [c, d] = r[i], dx = c - a, dz = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
    m = Math.min(m, Math.hypot(x - a - t * dx, z - b - t * dz));
  }
  return m;
};
const imRing = (r, x, z) => { let c = false; for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [a, b] = r[i], [d, e] = r[k]; if ((b > z) !== (e > z) && x < (d - a) * (z - b) / (e - b) + a) c = !c; } return c; };
const garagen = [];
info.forEach((h, i) => { if (h.kl === 'garage' && grund[i]) { const xs = grund[i].map(p => p[0]), zs = grund[i].map(p => p[1]); garagen.push({ r: grund[i], x0: Math.min(...xs) - 6, x1: Math.max(...xs) + 6, z0: Math.min(...zs) - 6, z1: Math.max(...zs) + 6 }); } });
// grobes Raster (8 m) über die Garagen
const Z = 8, gitter = new Map(), schl = (i, j) => i * 100003 + j;
garagen.forEach((g, k) => { for (let i = Math.floor(g.x0 / Z); i <= Math.floor(g.x1 / Z); i++) for (let j = Math.floor(g.z0 / Z); j <= Math.floor(g.z1 / Z); j++) { const c = schl(i, j); (gitter.get(c) ?? gitter.set(c, []).get(c)).push(k); } });
const nah = (x, z, abstand) => (gitter.get(schl(Math.floor(x / Z), Math.floor(z / Z))) ?? []).some(k => { const g = garagen[k]; return x > g.x0 - abstand && x < g.x1 + abstand && z > g.z0 - abstand && z < g.z1 + abstand && (imRing(g.r, x, z) || abstandKante(g.r, x, z) < abstand); });
const buesche = pfl.arten.map(n => /^Bush_/.test(n)), gras = pfl.arten.map(n => /^Grass/.test(n));
const BAUM_ABSTAND = 1.8, KLEIN_HOCH = 9, KLEIN_ABSTAND = 5.5;   // niedrige Bäume (unter 9 m) bis 5,5 m: ihre Krone sähe von der Straße aus wie ein Busch auf dem Dach aus
const vorP = pfl.p.length, vorB = baeume.length;
pfl.p = pfl.p.filter(e => gras[e[2]] || !nah(e[0], e[1], buesche[e[2]] ? 1.4 * Math.max(0.8, e[3]) : 0.6));
const neuB = baeume.filter(([x, z, h]) => !nah(x, z, h < KLEIN_HOCH ? KLEIN_ABSTAND : BAUM_ABSTAND));
fs.writeFileSync(path.join(ORDNER, 'pflanzen.json'), JSON.stringify(pfl));
if (neuB.length !== vorB) fs.writeFileSync(path.join(ORDNER, 'baeume.json'), JSON.stringify(neuB));
console.log('Garagen:', garagen.length, '· Pflanzen', vorP, '→', pfl.p.length, '· Bäume', vorB, '→', neuB.length);
