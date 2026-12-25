// 24.12.2026 LVL3 Kertsch: Dächer der begehbaren Hochhäuser (gemeinsam/hochdach.mjs) → client/<welt>/hochdach.json
// Aufruf: node tools/hochdach_bauen.mjs [welt_kertsch]
// Je Haus ab AB Geschossen mit Treppe und Obergeschoss: Tür zum Treppenhaus im 1. OG (freie Wandstelle nahe dem Treppenende), Treppenkopf mit Ausgang, Maschinenräume,
// Lüftungsschächte und Antennen auf dem Flachdach (Höhe zg + hf, tools/lvl3_quelle.py). Rein gerechnet, fester Zufall je Haus-Nummer: gleiche Eingaben → gleiche Datei.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d'), name = process.argv[2] ?? 'welt_kertsch', ordner = path.join(wurzel, 'client', name);
const { GESCHOSS_H } = await import(path.join(wurzel, 'gemeinsam/innenplan.mjs')), { ladeWelt } = await import(path.join(wurzel, 'server/welt.mjs')), { imPolygon, randAbstand } = await import(path.join(wurzel, 'gemeinsam/kollision.mjs'));

const AB = 5, KOPF = { l: 3.4, b: 2.6, h: 2.4 }, MASCHINE = { l: 4.2, b: 3, h: 2.1 }, SCHACHT = { l: 1.5, b: 0.65, h: 1.15 }, HAUBE = { l: 0.5, b: 0.5, h: 0.85 };
export const ART = { kopf: 0, maschine: 1, schacht: 2, haube: 3 };
const lies = n => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8')), ringe = lies('haeuser_grund.json'), info = lies('haeuser_info.json').haeuser;
fs.rmSync(path.join(ordner, 'hochdach.json'), { force: true });   // die Welt ohne Dächer laden (Türsuche mit den nackten Plänen)
const welt = await ladeWelt(ordner), { innen, kollision } = welt, r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;
const zufall = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

// Tür im 1. Obergeschoss: Wandstelle ohne Öffnung, davor Platz zum Stehen, möglichst mit freier Sicht vom Treppenende und nah daran
function tuerSuchen(h) {
  const T2 = h.plan.og.treppe2; if (T2) return { g: 0, sicht: true, tuer: T2.dachtuer, unten: T2.vor };   // 25.12. Treppenhaus mit Podest unterm Dach (gemeinsam/wohnblock.mjs)
  const T = h.treppe, start = { x: T.oben[0], z: T.oben[1] }; let best = null;
  for (const w of h.plan.og.waende) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (L < 1.5) continue;
    const ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L;
    for (let u = 0.75; u <= L - 0.75; u += 0.15) {
      if ((w.oe ?? []).some(o => u + 0.7 > o[0] && u - 0.7 < o[1])) continue;
      for (const s of [1, -1]) {
        const nx = -uz * s, nz = ux * s, d = (w.d ?? 0.12) / 2, x = w.a[0] + ux * u + nx * d, z = w.a[1] + uz * u + nz * d, p = { x: x + nx * 0.7, z: z + nz * 0.7 };
        if (!imPolygon(h.ring, p.x, p.z) || randAbstand(h.ring, p.x, p.z) < 0.45) continue;
        if ([0, 0.35, -0.35].some(q => innen.fortschritt(T, p.x + ux * q, p.z + uz * q) !== null || kollision.blockiert(p.x + ux * q, p.z + uz * q, 0.3, 1) || innen.fortschritt(T, x + nx * 0.15 + ux * q, z + nz * 0.15 + uz * q) !== null)) continue;
        if ([0.45, -0.45].some(q => kollision.blockiert(x + nx * 0.4 + ux * q, z + nz * 0.4 + uz * q, 0.12, 1))) continue;   // nichts vor dem Türblatt
        const sicht = kollision.sichtfrei(start.x, start.z, p.x, p.z, 1), g = Math.hypot(p.x - start.x, p.z - start.z) + (sicht ? 0 : 12);
        if (!best || g < best.g) best = { g, sicht, tuer: [r3(x), r3(z), r3(nx), r3(nz)], unten: [r3(p.x), r3(p.z)] };
      }
    }
  }
  return best;
}

function dachBauen(nr, h, H) {
  const ring = ringe[nr], rnd = zufall(nr * 7919 + 11); let L = 0, ux = 1, uz = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > L) { L = l; ux = (q[0] - p[0]) / l; uz = (q[1] - p[1]) / l; } });
  const a = p => p[0] * ux + p[1] * uz, b = p => -p[0] * uz + p[1] * ux, as = ring.map(a), bs = ring.map(b), a0 = Math.min(...as), a1 = Math.max(...as), b0 = Math.min(...bs), b1 = Math.max(...bs);
  const welt2 = (p, q) => [p * ux - q * uz, p * uz + q * ux], tiefe = (p, q) => { const [x, z] = welt2(p, q); return imPolygon(ring, x, z) ? randAbstand(ring, x, z) : -1; };
  const kaesten = [], ecken = (p, q, l, br) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, 1], [0, -1]].map(([s, t]) => [p + s * l / 2, q + t * br / 2]);
  const frei = (p, q, M, rand, abst) => ecken(p, q, M.l, M.b).every(([s, t]) => tiefe(s, t) >= rand) && kaesten.every(k => Math.abs(k.p - p) > (k.l + M.l) / 2 + abst || Math.abs(k.q - q) > (k.b + M.b) / 2 + abst);
  const dazu = (art, p, q, M) => { const [x, z] = welt2(p, q); kaesten.push({ art, p, q, l: M.l, b: M.b, z: [art, r3(x), r3(z), M.l, M.b, M.h] }); };
  // Treppenkopf: mittig quer, längs um rund ein Viertel versetzt; die Tür zur Seite mit mehr Platz
  const lang = a1 - a0, P2 = h.plan.og.treppe2?.podest, ziel = P2 ? a([P2.x, P2.z]) : (a0 + a1) / 2 + (rnd() < 0.5 ? -1 : 1) * lang * (0.12 + rnd() * 0.12); let wahl = null;   // Hochhaus mit Treppenhaus: der Kopf steht darüber
  for (let p = a0; p <= a1; p += 0.5) for (let q = b0; q <= b1; q += 0.25) for (const s of [1, -1]) {
    if (!frei(p, q, KOPF, 1.3, 0)) continue; const vor = tiefe(p, q + s * (KOPF.b / 2 + 1)); if (vor < 1.1) continue;
    const mitte = Math.min(tiefe(p, q), 6), g = Math.abs(p - ziel) - mitte * 1.5 - Math.min(vor, 4) * 0.5; if (!wahl || g < wahl.g) wahl = { g, p, q, s };
  }
  if (!wahl) return null;
  dazu(ART.kopf, wahl.p, wahl.q, KOPF);
  const vorn = [wahl.p, wahl.q + wahl.s * (KOPF.b / 2 + 0.95)], [ox, oz] = welt2(...vorn), blick = Math.atan2(-uz * wahl.s, ux * wahl.s);
  const nichtDavor = (p, q, M) => Math.abs(p - vorn[0]) > M.l / 2 + 1.3 || Math.abs(q - vorn[1]) > M.b / 2 + 1.5;   // vor der Tür bleibt Platz
  // Maschinenräume: bei langen oder hohen Häusern alle rund 22 m
  for (let k = 1; k * 22 < lang; k++) for (const s of [1, -1]) { const p = wahl.p + s * k * 22; for (const dp of [0, 1.5, -1.5, 3, -3]) if (frei(p + dp, wahl.q, MASCHINE, 1.3, 1.6) && nichtDavor(p + dp, wahl.q, MASCHINE)) { dazu(ART.maschine, p + dp, wahl.q, MASCHINE); break; } }
  // Lüftungsschächte in zwei Reihen und einzelne Hauben
  const breit = b1 - b0, reihe = [0.27, 0.73].map(f => b0 + breit * f); let n = 0;
  for (let p = a0 + 3 + rnd() * 3; p < a1 - 2; p += 6.5 + rnd() * 3.5) { const q = reihe[n++ % 2] + (rnd() - 0.5) * 1.2, M = rnd() < 0.25 ? HAUBE : SCHACHT; if (frei(p, q, M, 1.5, 1.2) && nichtDavor(p, q, M)) dazu(M === HAUBE ? ART.haube : ART.schacht, p, q, M); }
  // Antennen: neben Treppenkopf, Maschinenräumen und einzelnen Schächten
  const masten = []; for (const k of kaesten) if (k.art <= ART.maschine || rnd() < 0.3) { const p = k.p + (k.l / 2 - 0.25) * (rnd() < 0.5 ? 1 : -1), q = k.q + (k.b / 2 - 0.25) * (rnd() < 0.5 ? 1 : -1) * (k.art === ART.schacht ? 0 : 1), [x, z] = welt2(p, q); masten.push([r3(x), r3(z), r2(2 + rnd() * 1.8), r2(k.z[5])]); }   // [x, z, Höhe, Fuß über der Dachhaut]
  const t = tuerSuchen(h); if (!t) return null;
  return { nr, y: r3(H.zg + H.hf), yo: r3(h.plan.yf + (h.plan.ebH ?? GESCHOSS_H) * (h.plan.og.treppe2 ? 2 : 1)), u: [r3(ux), r3(uz)], tuer: t.tuer, unten: t.unten, oben: [r3(ox), r3(oz), r3(blick)], kaesten: kaesten.map(k => k.z), masten, _: t };
}

const daecher = [], ohne = [];
for (const h of [...innen.haeuser].sort((p, q) => p.nr - q.nr)) {
  const H = info[h.nr]; if (!(H?.etagen >= AB) || !h.plan.og || !h.treppe || h.plan.halle || h.plan.lager) continue;
  const D = dachBauen(h.nr, h, H); if (!D) { ohne.push(h.nr); continue; } const t = D._; delete D._; daecher.push(D);
  console.log(`Haus ${h.nr}: Dach ${D.y} m, ${D.kaesten.length} Aufbauten, Tür ${t.g.toFixed(1)} m vom Treppenende${t.sicht ? '' : ' (nicht in Sicht)'}`);
}
fs.writeFileSync(path.join(ordner, 'hochdach.json'), JSON.stringify({ version: 1, hinweis: 'gerechnet von tools/hochdach_bauen.mjs; Aufbau in gemeinsam/hochdach.mjs', daecher }) + '\n');
console.log(`${daecher.length} Dächer → ${path.relative(process.cwd(), path.join(ordner, 'hochdach.json'))}${ohne.length ? `; ohne Platz: ${ohne.join(', ')}` : ''}`);
process.exit(0);
