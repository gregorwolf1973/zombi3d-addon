// Paket L3 (11.12.2026): „Autos mitten im Wald“ – Nachfilter für zombi3d/client/welt/behaelter.json (nach tools/behaelter_vorbereiten.py und autos_gehweg.mjs laufen lassen).
// Zivilautos, die laut gemeinsam/autoimwald.mjs im Wald stehen (kein Fahrbahnrand in 3,5 m, nicht auf einer Parkfläche, Waldboden oder ≥ 2 Bäume ringsum), werden an den
// nächsten freien Fahrbahnrand versetzt (Index und damit Kofferraum-Behälter „a<k>“, gespeicherte Schäden usw. bleiben gleich). Gefunden wird der nächste Platz, an dem der
// ganze Wagen frei von Haus, Baum, Strauch/Fels, Waldboden, anderem Auto und fremder Fahrbahn steht. Mehrfach aufrufbar: wer schon am Rand steht, bleibt.
// Aufruf: node tools/autos_wald.mjs [--trocken]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Boden } from '../zombi3d/gemeinsam/boden.mjs';
import { imPolygon, randNah } from '../zombi3d/gemeinsam/kollision.mjs';
import { rahmen } from '../zombi3d/gemeinsam/karte.mjs';
import { Hindernisse } from '../zombi3d/gemeinsam/hindernisse.mjs';
import { ladeWelt } from '../zombi3d/server/welt.mjs';
import { FAHRZEUGE, mitMassen } from '../zombi3d/gemeinsam/fahrzeuge.mjs';
import { BEFAHRBAR, BREITE, LAENGE, STANDARD_LAENGE, ZIVIL, waldPruefer } from '../zombi3d/gemeinsam/autoimwald.mjs';

const ordner = fileURLToPath(new URL('../zombi3d/client/welt/', import.meta.url)), json = n => JSON.parse(fs.readFileSync(ordner + n, 'utf8'));
const meta = json('meta.json'), boden = new Boden(new Uint8Array(fs.readFileSync(ordner + 'boden.bin')), meta), S = json('strassen.json'), B = json('behaelter.json'), baeume = json('baeume.json'), grund = json('haeuser_grund.json'), pfl = json('pflanzen.json');
const trocken = process.argv.includes('--trocken');
const P = waldPruefer({ strassen: S.strassen, parken: S.parken, boden, baeume });
const lang = a => LAENGE[a.art] ?? STANDARD_LAENGE;

const Z = 8, sch = (i, j) => i * 100003 + j, raster = (m, x, z, w) => { const k = sch(Math.floor(x / Z), Math.floor(z / Z)); (m.get(k) ?? m.set(k, []).get(k)).push(w); };
const haeuser = new Map(); grund.forEach(p => { if (!p?.length) return; const xs = p.map(q => q[0]), zs = p.map(q => q[1]); for (let x = Math.floor((Math.min(...xs) - 2) / Z) * Z; x <= Math.max(...xs) + 2; x += Z) for (let z = Math.floor((Math.min(...zs) - 2) / Z) * Z; z <= Math.max(...zs) + 2; z += Z) raster(haeuser, x + 1, z + 1, p); });
const baumR = new Map(); baeume.forEach(([x, z]) => raster(baumR, x, z, [x, z]));
const GROSS = new Set([0, 1, 2, 9]);   // Bush_Common (+Blüten), Plant_1_Big, Rock_Medium_1
const pflR = new Map(); pfl.p.forEach(([x, z, art]) => { if (GROSS.has(art)) raster(pflR, x, z, [x, z]); });
const nah = (m, x, z) => { const o = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) o.push(...(m.get(sch(Math.floor(x / Z) + a, Math.floor(z / Z) + b)) ?? [])); return o; };
const autoR = new Map(); B.autos.forEach((a, k) => raster(autoR, a.x, a.z, { a, k }));

// Punkte des Wagens (Raster 5 × 3 plus Ecken) bei Mitte (x, z) und Richtung w
const punkte = (x, z, w, l) => { const o = [], s = Math.sin(w), c = Math.cos(w); for (const u of [-1, -0.5, 0, 0.5, 1]) for (const q of [-1, 0, 1]) o.push([x + s * u * l / 2 + c * q * BREITE / 2, z + c * u * l / 2 - s * q * BREITE / 2]); return o; };
const ueberlappt = (x1, z1, w1, l1, x2, z2, w2, l2, rand) => {   // zwei Rechtecke (Trennachsen)
  const ax = [[Math.sin(w1), Math.cos(w1)], [Math.cos(w1), -Math.sin(w1)], [Math.sin(w2), Math.cos(w2)], [Math.cos(w2), -Math.sin(w2)]];
  return ax.every(([ux, uz]) => {
    const r = (w, l) => Math.abs(Math.sin(w) * ux + Math.cos(w) * uz) * l / 2 + Math.abs(Math.cos(w) * ux - Math.sin(w) * uz) * BREITE / 2;
    return Math.abs((x2 - x1) * ux + (z2 - z1) * uz) < r(w1, l1) + r(w2, l2) + rand;
  });
};
// Randprüfung wie tools/raender_pruefen.mjs (Punkt 5, tests/raender.test.mjs): Mitte und Ecken des Wagens dürfen nicht in der Randwand (grenze.json) stehen; Rand 0,6 m statt 0,2 m,
// die Mitte wegen des Kofferraum-Behälters (Prüfung dort 0,9 m) mit 1,2 m
const G = ladeWelt(ordner).grenze;
const imRand = (x, z, w, a) => { const f = FAHRZEUGE[a.art] ?? FAHRZEUGE.opel, ux = Math.sin(w), uz = Math.cos(w); return !G.innen(x, z) || G.zu(x, z, 1.2) || [[f.l / 2, f.b / 2], [f.l / 2, -f.b / 2], [-f.l / 2, f.b / 2], [-f.l / 2, -f.b / 2]].some(([l, q]) => G.zu(x + l * ux + q * uz, z + l * uz - q * ux, 0.6)); };
const R = rahmen(meta), RAND = 8;   // nicht an den Kartenrand (dort Randwand)
const frei = (x, z, w, a, k, eigene) => {
  const l = lang(a), pk = punkte(x, z, w, l);
  if (imRand(x, z, w, a)) return false;
  if (pk.some(([ex, ez]) => ex < R.xw + RAND || ex > R.xe - RAND || ez < R.zn + RAND || ez > R.zs - RAND)) return false;
  if (boden.bei(x, z) === 'wald') return false;
  for (const [ex, ez] of pk) {
    if (nah(haeuser, ex, ez).some(p => imPolygon(p, ex, ez) || randNah(p, ex, ez, 0.4))) return false;
    if (nah(baumR, ex, ez).some(([bx, bz]) => Math.hypot(bx - ex, bz - ez) < 1.1)) return false;
    if (nah(pflR, ex, ez).some(([bx, bz]) => Math.hypot(bx - ex, bz - ez) < 0.8)) return false;
  }
  for (const { a: o, k: ok } of nah(autoR, x, z)) if (ok !== k && ueberlappt(x, z, w, l, o.x, o.z, o.w ?? 0, lang(o), 0.5)) return false;
  // nicht auf fremder Fahrbahn (Kreuzung, Einfahrt): Abstand zur Mittellinie jeder anderen befahrbaren Strecke ≥ halbe Breite + 0,3
  for (const [ex, ez] of pk) for (const q of P.wegeBei(ex, ez)) {
    if (q.s === eigene) continue;
    const dx = q.bx - q.ax, dz = q.bz - q.az, l2 = dx * dx + dz * dz, u = l2 ? Math.max(0, Math.min(1, ((ex - q.ax) * dx + (ez - q.az) * dz) / l2)) : 0;
    if (Math.hypot(ex - q.ax - dx * u, ez - q.az - dz * u) < q.b / 2 + 0.3) return false;
  }
  return true;
};

// Kandidatenplätze am Fahrbahnrand: alle 2,5 m entlang jeder befahrbaren Strecke, beide Seiten
const kand = [];
for (const s of S.strassen) {
  if (!BEFAHRBAR.has(s.t) || !s.p || s.p.length < 4) continue;
  const geh = side => (side > 0 ? s.gr : s.gl) || 0;
  for (let i = 0; i + 3 < s.p.length; i += 2) {
    const ax = s.p[i], az = s.p[i + 1], bx = s.p[i + 2], bz = s.p[i + 3], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 4) continue;
    const ux = dx / L, uz = dz / L, w0 = Math.atan2(ux, uz), b = s.b || 3;
    for (let t = 2; t < L - 2; t += 2.5) for (const side of [1, -1]) {
      const off = b / 2 + (s.t === 'track' ? 0.6 : geh(side) >= 1.2 ? 0.05 : 0.25), nx = uz * side, nz = -ux * side;
      kand.push({ x: s.p[i] + ux * t + nx * off, z: s.p[i + 1] + uz * t + nz * off, w: side > 0 ? w0 : w0 + Math.PI, s });
    }
  }
}
const kr = new Map(); kand.forEach(c => raster(kr, c.x, c.z, c));
const versetzt0 = [], ABSTAND_VERSETZT = 35;   // versetzte Autos stehen mindestens 35 m auseinander (kein Haufen an einer Straße)
const naechster = (a, k) => {
  for (const R of [60, 150, 400, 900, 3000]) {
    const l = []; const z0 = Math.floor((a.z - R) / Z), z1 = Math.floor((a.z + R) / Z), x0 = Math.floor((a.x - R) / Z), x1 = Math.floor((a.x + R) / Z);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) for (const c of kr.get(sch(i, j)) ?? []) { const d = Math.hypot(c.x - a.x, c.z - a.z); if (d < R) l.push([d, c]); }
    l.sort((p, q) => p[0] - q[0]);
    for (const [d, c] of l) if (versetzt0.every(q => Math.hypot(q.x - c.x, q.z - c.z) >= ABSTAND_VERSETZT) && frei(c.x, c.z, c.w, a, k, c.s)) return { c, d };
  }
  return null;
};

let versetzt = 0, keinPlatz = 0, gesamt = 0, kofferraum = 0; const protokoll = [];
B.autos.forEach((a, k) => {
  if (!ZIVIL.has(a.art ?? 'opel') || !(P.imWald(a) || (G.innen(a.x, a.z) && imRand(a.x, a.z, a.w ?? 0, a)))) return; gesamt++;
  const r = naechster(a, k); if (!r) { keinPlatz++; protokoll.push(`${k} ${a.art} ${a.x} ${a.z}: kein Platz`); return; }
  protokoll.push(`${k} ${a.art} (${a.x.toFixed(0)}, ${a.z.toFixed(0)}) → (${r.c.x.toFixed(0)}, ${r.c.z.toFixed(0)}) ${r.d.toFixed(0)} m`);
  const kof = B.behaelter.find(b => b.art === 'auto' && Math.abs(b.x - a.x) < 0.01 && Math.abs(b.z - a.z) < 0.01);   // Kofferraum-Behälter an derselben Stelle (die Nummer „a<k>“ passt nicht immer zum Index)
  a.x = Math.round(r.c.x * 100) / 100; a.z = Math.round(r.c.z * 100) / 100; a.w = Math.round(r.c.w * 1000) / 1000; if (kof) { kof.x = a.x; kof.z = a.z; kof.b = a.w; kofferraum++; }
  // der Platz zählt ab jetzt als besetzt
  raster(autoR, a.x, a.z, { a, k }); versetzt0.push({ x: a.x, z: a.z }); versetzt++;
});
// kleine Pflanzen (Gras), die nun unter einem versetzten Auto stehen, fallen weg (Test „Pflanze auf Fahrzeug“, tests/pflanzen.test.mjs)
const hind = new Hindernisse(mitMassen(B.autos)), vorher = pfl.p.length; pfl.p = pfl.p.filter(([x, z]) => !hind.trifft(x, z, 0.1));
console.log(protokoll.join('\n')); console.log(`${vorher - pfl.p.length} Pflanzen unter den neuen Plätzen entfernt`);
console.log(`${gesamt} Autos im Wald gefunden, ${versetzt} an den Fahrbahnrand versetzt, ${keinPlatz} ohne Platz, ${kofferraum} Kofferraum-Behälter mitgenommen`);
if (!trocken) { fs.writeFileSync(ordner + 'behaelter.json', JSON.stringify(B)); if (vorher !== pfl.p.length) fs.writeFileSync(ordner + 'pflanzen.json', JSON.stringify(pfl)); }
