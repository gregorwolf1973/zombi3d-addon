// 23.12.2026 Verstecke der Bewohner (Gregor: „in 20 % noch ein Bewohner … unterm Tisch oder hinter Couch oder Bett“) berechnen und in die Hauspläne eintragen (plan.bw, gemeinsam/bewohner.mjs).
// Je Platz [Art, Ebene, x, z, Blick, Möbel-Index, flach (1 = Platz zum Hinlegen), Index des Couchtischs]. Die Couch steht überall an der Wand: der Platz dahinter gilt nur, wenn sie sich samt
// Couchtisch COUCH_VOR m vorrücken lässt und danach noch alles im Haus erreichbar ist, was vorher erreichbar war. Nach innen_vorbereiten.mjs und dachschnitt_eintragen.mjs laufen lassen.
// Aufruf: node tools/bewohner_plaetze.mjs [welt] [--pruefen]
import fs from 'node:fs'; import path from 'node:path';
import { ART, COUCH_VOR, KOERPER, vorgerueckt, bettKoerper } from '../zombi3d/gemeinsam/bewohner.mjs';
import { MOEBEL } from '../zombi3d/gemeinsam/moebelkatalog.mjs';
import { wandStuecke, moebelStueck, stueckAus, stueckeUeberlappen, kreisTrifft, strahlTrifft } from '../zombi3d/gemeinsam/innenstuecke.mjs';
import { imPolygon } from '../zombi3d/gemeinsam/kollision.mjs';
import { dachFeld } from '../zombi3d/gemeinsam/dachschnitt.mjs';
import { GESCHOSS_H } from '../zombi3d/gemeinsam/innenplan.mjs';

const ST = 0.15, R = 0.32, r2 = v => Math.round(v * 100) / 100 || 0;   // m: Raster und Körperradius der Wegprüfung
const HOEHE = 1.9;   // m: so hoch muss das Dach über dem Versteck sein

// erreichbare Zellen vom Eingang (EG: Haustür, OG: Treppenkopf)
function erreichbar(g, start, stuecke, ring, bbox) {
  const [x0, z0, x1, z1] = bbox, nx = Math.ceil((x1 - x0) / ST) + 1, nz = Math.ceil((z1 - z0) / ST) + 1, voll = new Uint8Array(nx * nz), aus = new Uint8Array(nx * nz);
  for (const s of stuecke) { const w = Math.hypot(s.hl, s.ht) + R; for (let i = Math.max(0, Math.floor((s.cx - w - x0) / ST)); i <= Math.min(nx - 1, (s.cx + w - x0) / ST); i++) for (let j = Math.max(0, Math.floor((s.cz - w - z0) / ST)); j <= Math.min(nz - 1, (s.cz + w - z0) / ST); j++) if (!voll[i * nz + j] && kreisTrifft(s, x0 + i * ST, z0 + j * ST, R)) voll[i * nz + j] = 1; }
  const q = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (!voll[i * nz + j] && Math.hypot(x0 + i * ST - start[0], z0 + j * ST - start[1]) < 0.9 && imPolygon(ring, x0 + i * ST, z0 + j * ST)) { aus[i * nz + j] = 1; q.push(i * nz + j); }
  while (q.length) { const c = q.pop(), i = (c / nz) | 0, j = c % nz; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const n = a * nz + b; if (aus[n] || voll[n] || !imPolygon(ring, x0 + a * ST, z0 + b * ST)) continue; aus[n] = 1; q.push(n); } }
  return { nah: (x, z, r) => { for (let i = Math.max(0, Math.floor((x - r - x0) / ST)); i <= Math.min(nx - 1, (x + r - x0) / ST); i++) for (let j = Math.max(0, Math.floor((z - r - z0) / ST)); j <= Math.min(nz - 1, (z + r - z0) / ST); j++) if (aus[i * nz + j] && Math.hypot(x0 + i * ST - x, z0 + j * ST - z) <= r) return true; return false; } };
}
export function plaetze(plan) {
  if (plan.halle || plan.rohbau || plan.kirche || plan.lager || plan.thema || plan.zugaenge || plan.zustand === 'ausgebrannt') return [];
  const aus = [], T = plan.treppe, dach = dachFeld(plan);
  for (const [ebene, g] of [[0, plan], [1, plan.og]]) {
    if (!g) continue; const yb = plan.yf + ebene * GESCHOSS_H, W = g.waende.flatMap(wandStuecke), M = g.moebel.map(moebelStueck), start = ebene ? (T ? [T.x + T.ux * (T.L / 2 + 0.4), T.z + T.uz * (T.L / 2 + 0.4)] : plan.eingang) : plan.eingang;
    const treppe = T ? stueckAus(T.x, T.z, Math.atan2(-T.uz, T.ux), T.L + 0.5, T.B + 0.3) : null;
    const hoch = (x, z) => !dach || dach(x, z) > yb + HOEHE, raum = (x, z) => g.raeume.findIndex(r => r.polys.some(p => imPolygon(p, x, z)));
    const frei = (k, ohne) => (!treppe || !stueckeUeberlappen(k, treppe)) && !W.some(s => stueckeUeberlappen(k, s)) && !M.some((s, i) => s && !ohne.includes(i) && stueckeUeberlappen(k, s)) && [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]].every(([a, b]) => { const x = k.cx + k.ux * k.hl * a - k.uz * k.ht * b, z = k.cz + k.uz * k.hl * a + k.ux * k.ht * b; return imPolygon(plan.ring, x, z) && hoch(x, z); });
    const tuerVon = ri => g.tueren.filter(t => t.r1 === ri || t.r2 === ri), punkte = [...(g.zombiePlaetze ?? []).map(p => [p[0], p[1], 0.4]), ...g.behaelter.map(b => [b.x, b.z, 1.3]), ...g.tueren.map(t => [t.x, t.z, 0.8])];
    let vorher = null; const bleibtErreichbar = stuecke => { vorher ??= punkte.filter((q, _, l) => { l.e ??= erreichbar(g, start, [...W, ...M.filter(Boolean)], plan.ring, plan.bbox); return l.e.nah(...q); }); const e = erreichbar(g, start, [...W, ...stuecke.filter(Boolean)], plan.ring, plan.bbox); return vorher.length > 0 && vorher.every(q => e.nah(...q)); };
    g.moebel.forEach((m, mi) => {
      if (m.u || m.k) return; const k = MOEBEL[m.art], c = Math.cos(m.w), s = Math.sin(m.w), at = (q, v) => [m.x + c * q + s * v, m.z - s * q + c * v], ri = raum(m.x, m.z); if (ri < 0) return;
      if (m.art === 'esstisch' && hoch(m.x, m.z)) { if (M[mi]) aus.push([ART.tisch, ebene, r2(m.x), r2(m.z), r2(m.w + Math.PI / 2), mi, 0]); return; }
      if (m.art === 'sofa') {
        const ti = g.moebel.findIndex(q => q.art === 'couchtisch' && Math.hypot(q.x - m.x, q.z - m.z) < 1.6), ohne = [mi, ti], neu = [m, g.moebel[ti]].map(q => (q ? moebelStueck(vorgerueckt(q, m.w)) : null)).filter(Boolean);
        const G = g.geheim ?? {}; if ([G.zettel && [G.zettel[0], G.zettel[2]], G.stueck && [G.stueck[0], G.stueck[2]], G.diele].some(q => q && (Math.hypot(q[0] - m.x, q[1] - m.z) < 1.3 || (ti >= 0 && Math.hypot(q[0] - g.moebel[ti].x, q[1] - g.moebel[ti].z) < 1)))) return;   // Geheimnis an Couch oder Couchtisch: bleibt, wo es ist
        if (neu.some(n => W.some(q => stueckeUeberlappen(n, q, 0.05)) || M.some((q, i) => q && !ohne.includes(i) && stueckeUeberlappen(n, q, 0.05)) || (treppe && stueckeUeberlappen(n, treppe)))) return;
        const [x, z] = at(0, -k.t / 2 + COUCH_VOR / 2), leib = stueckAus(x, z, m.w, KOERPER.l, KOERPER.b); if (!frei(leib, ohne) || !bleibtErreichbar([...M.filter((q, i) => !ohne.includes(i)), ...neu])) return;
        aus.push([ART.couch, ebene, r2(x), r2(z), r2(m.w + Math.PI / 2), mi, frei(stueckAus(x, z, m.w, KOERPER.lang, KOERPER.b), ohne) ? 1 : 0, ti]); return;
      }
      if (m.art !== 'bett' && m.art !== 'einzelbett') return;
      const tueren = tuerVon(ri); if (!tueren.length) return; let best = null;
      for (const seite of [1, -1]) {
        const [x, z] = at(seite * (k.b / 2 + KOERPER.arme / 2 + 0.02), 0.1), p = [ART.bett, ebene, r2(x), r2(z), r2(m.w), mi, 0], leib = bettKoerper(p);
        if (!tueren.every(t => { const e = strahlTrifft(M[mi], t.x, t.z, x, z); return e !== null; }) || !frei(stueckAus(x, z, m.w, KOERPER.arme, KOERPER.l), [mi]) || !bleibtErreichbar([...M, leib])) continue;   // von der Tür aus liegt das Bett dazwischen
        p[6] = frei(stueckAus(x, z, m.w, KOERPER.b, KOERPER.lang), [mi]) ? 1 : 0; const d = Math.min(...tueren.map(t => Math.hypot(t.x - x, t.z - z))); if (!best || d > best.d) best = { d, p };
      }
      if (best) aus.push(best.p);
    });
  }
  return aus;
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const welt = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'welt', pruefen = process.argv.includes('--pruefen'), dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'zombi3d', 'client', welt, 'innen');
  let haeuser = 0, alle = 0, geaendert = 0; const je = [0, 0, 0], hj = [0, 0, 0], t0 = Date.now();
  for (const f of fs.readdirSync(dir).filter(n => /^k\d+\.json$/.test(n))) {
    const alt = fs.readFileSync(path.join(dir, f), 'utf8'), d = JSON.parse(alt);
    for (const p of d.haeuser) { if (!p.halle && !p.rohbau) alle++; const l = plaetze(p); if (l.length) { p.bw = l; haeuser++; for (const q of l) je[q[0]]++; for (const a of new Set(l.map(q => q[0]))) hj[a]++; } else delete p.bw; }
    const neu = JSON.stringify(d); if (neu !== alt) { geaendert++; if (!pruefen) fs.writeFileSync(path.join(dir, f), neu); }
  }
  console.log(`${welt}: ${haeuser} von ${alle} Häusern mit Versteck; Plätze Tisch ${je[0]} Couch ${je[1]} Bett ${je[2]}; Häuser mit Tisch ${hj[0]} Couch ${hj[1]} Bett ${hj[2]}; ${geaendert} Dateien ${pruefen ? 'wären zu ändern' : 'geändert'}, ${Date.now() - t0} ms`); if (pruefen && geaendert) process.exitCode = 1;
}
