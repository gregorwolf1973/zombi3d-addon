// Prüft alle Häuser und beide Geschosse aus client/welt/innen.json: Möbel/Barrieren dürfen keine Tür, keinen Durchgang, keine Treppe und keinen Zugang
// verstellen, Fässer stehen nie im Weg, Zäune gibt es nicht, und jeder Raum bleibt erreichbar. Aufruf: node tools/innen_frei_pruefen.mjs [innen.json]
// Als Modul: pruefeInnen(daten) → { verstoesse: [{haus, ebene, art, text}], zahl: { haeuser, geschosse, tueren, moebel } }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOEBEL } from '../zombi3d/gemeinsam/moebelkatalog.mjs';
import { TUER_FREI_B, TUER_FREI_T, BEDIEN_T, OG_TREPPE_RAND } from '../zombi3d/gemeinsam/innenmoebel.mjs';
import { wandStuecke, moebelStueck, stueck, stueckAus, stueckeUeberlappen, kreisTrifft } from '../zombi3d/gemeinsam/innenstuecke.mjs';

export const ZAEUNE = ['barrikade_klein', 'absperrung_klein', 'barrikade_bretter', 'absperrung'];
const R = 0.4, ST = 0.1, TOL = 0.03;   // Körperradius (Spielerradius 0,3 m + Luft) und Raster der Erreichbarkeitsprüfung; TOL: Rundungsspielraum der Flächen (cm)
const inPoly = (ring, x, z) => { let d = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d; } return d; };

// Abstand eines Punkts zur Wand (Innen- oder Außenwand) in Richtung der Wand: kleinster Abstand zu allen Wandstücken
const wandAbstand = (stks, x, z) => Math.min(...stks.map(s => { const dx = x - s.cx, dz = z - s.cz, lu = dx * s.ux + dz * s.uz, lv = -dx * s.uz + dz * s.ux; return Math.hypot(Math.max(Math.abs(lu) - s.hl, 0), Math.max(Math.abs(lv) - s.ht, 0)); }));

export function pruefeGeschoss(p, e, verstoesse) {
  const og = e === 1, f = og ? p.og : p, id = p.id + (og ? 'o' : '');
  const melde = (art, text) => verstoesse.push({ haus: id, ebene: e, art, text });
  const tueren = [...f.tueren, ...(og ? [] : p.zugaenge ?? [])];
  const stk = f.moebel.map((m, i) => [m, moebelStueck(m), i]).filter(([, s]) => s);
  if (p.halle !== true) for (const m of f.moebel) if (ZAEUNE.includes(m.art)) melde('zaun', m.art);   // das Safehouse (Kirche) behält seine Schikane
  // Türen: Durchgang (Türbreite + 2 × 0,2 m, 1,2 m beiderseits der Wandmitte; 3 cm Rundungsspielraum) und Zugangsflächen frei
  for (const t of tueren) {
    const z = stueck(t.x, t.z, -t.nz, t.nx, TUER_FREI_B - 0.03, TUER_FREI_T - 0.03);
    for (const [m, s] of stk) if (stueckeUeberlappen(s, z, 0)) melde('tuer', `${m.art} vor Tür ${t.id}`);
  }
  // Treppe: Fläche samt Zugängen (EG: unten/einstieg; OG: Öffnung mit Ausgang)
  const T = p.treppe;
  if (T) {
    const zonen = (og ? (p.sperre ?? []).slice(0, 1).map(s => ({ ...s, b: s.b + OG_TREPPE_RAND })) : p.sperre ?? []).map(s => stueckAus(s.x, s.z, s.w, s.b - 2 * TOL, s.t - 2 * TOL));   // OG: Öffnung (Fläche der Treppe) + Ausgang oben
    if (!og) zonen.push(stueckAus(T.unten[0], T.unten[1], T.w, 1.3 - 2 * TOL, 1.0 - 2 * TOL), stueckAus(T.einstieg[0], T.einstieg[1], T.w, 1.3 - 2 * TOL, 0.8 - 2 * TOL));
    else zonen.push(stueckAus(T.oben[0], T.oben[1], T.w, 1.6 - 2 * TOL, 1.5 - 2 * TOL));
    for (const [m, s] of stk) if (zonen.some(z => stueckeUeberlappen(s, z, 0))) melde('treppe', `${m.art} an der Treppe`);
  }
  // Behälter: Zugangsfläche (Breite des Möbels, 0,9 m vor der Vorderseite) frei; Fenster: hohe Möbel nie davor
  for (const b of f.behaelter) {
    const m = f.moebel.find(q => Math.abs(q.x - b.x) < 1e-6 && Math.abs(q.z - b.z) < 1e-6 && q.art === b.mb); if (!m) continue;
    const k = MOEBEL[m.art], vorne = stueckAus(m.x + Math.sin(m.w) * (k.t / 2 + BEDIEN_T / 2), m.z + Math.cos(m.w) * (k.t / 2 + BEDIEN_T / 2), m.w, k.b - 0.1, BEDIEN_T - 0.03);
    for (const [q, s] of stk) if (q !== m && stueckeUeberlappen(s, vorne, 0)) melde('behaelter', `${q.art} vor Behälter ${b.id} (${m.art})`);
  }
  for (const fe of f.fenster ?? []) {
    const z = stueck(fe.x, fe.z, -fe.nz, fe.nx, fe.b / 2, 0.45 - TOL);
    for (const [m, s] of stk) if (MOEBEL[m.art].h > 0.6 && !MOEBEL[m.art].vorFenster && stueckeUeberlappen(s, z, 0)) melde('fenster', `${m.art} vor Fenster`);
  }
  // Fässer: nie mitten im Raum – Rücken an der Wand
  const wand = f.waende.flatMap(wandStuecke);
  for (const m of f.moebel) if (m.art === 'fass' && !p.halle) { const d = wandAbstand(wand, m.x, m.z) - 0.3; if (d > 0.6) melde('fass_frei', `Fass ${d.toFixed(2)} m von der Wand`); }
  // Erreichbarkeit mit Körperradius: von der Haustür bzw. dem Eingang aus
  const [bx0, bz0, bx1, bz1] = p.bbox, nx = Math.ceil((bx1 - bx0) / ST) + 1, nz = Math.ceil((bz1 - bz0) / ST) + 1;
  const sperrBasis = new Uint8Array(nx * nz), sperr = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = bx0 + i * ST, z = bz0 + j * ST; sperrBasis[i * nz + j] = inPoly(p.ring, x, z) && !wand.some(s => kreisTrifft(s, x, z, R)) ? 0 : 1; }
  sperr.set(sperrBasis);
  for (const [, s] of stk) {
    const ee = Math.abs(s.ux) * s.hl + Math.abs(s.uz) * s.ht + R + 0.05, ff = Math.abs(s.uz) * s.hl + Math.abs(s.ux) * s.ht + R + 0.05;
    for (let i = Math.max(0, Math.floor((s.cx - ee - bx0) / ST)); i <= Math.min(nx - 1, Math.ceil((s.cx + ee - bx0) / ST)); i++) for (let j = Math.max(0, Math.floor((s.cz - ff - bz0) / ST)); j <= Math.min(nz - 1, Math.ceil((s.cz + ff - bz0) / ST)); j++) if (kreisTrifft(s, bx0 + i * ST, bz0 + j * ST, R)) sperr[i * nz + j] = 1;
  }
  const flut = blk => { const ges = new Uint8Array(nx * nz), [si, sj] = [Math.round((f.eingang[0] - bx0) / ST), Math.round((f.eingang[1] - bz0) / ST)]; if (blk[si * nz + sj]) return ges; const q = [si * nz + sj]; ges[q[0]] = 1;
    for (let h = 0; h < q.length; h++) { const c = q[h], i = (c / nz) | 0, j = c - i * nz; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || ges[u * nz + v] || blk[u * nz + v]) continue; ges[u * nz + v] = 1; q.push(u * nz + v); } } return ges; };
  const ohne = flut(sperrBasis), mit = flut(sperr), im = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz;
  for (const t of tueren) if (!t.haus && !t.zugang) for (const sg of [1, -1]) { const i = Math.round((t.x + sg * t.nx * 0.75 - bx0) / ST), j = Math.round((t.z + sg * t.nz * 0.75 - bz0) / ST); if (im(i, j) && ohne[i * nz + j] && !mit[i * nz + j]) melde('erreichbar', `Seite ${sg} der Tür ${t.id} abgeschnitten`); }
  f.raeume.forEach((r, ri) => { let a = 0, b = 0; for (let i = 0; i < nx; i += 3) for (let j = 0; j < nz; j += 3) { if (!r.polys.some(pg => inPoly(pg, bx0 + i * ST, bz0 + j * ST))) continue; if (ohne[i * nz + j]) a++; if (mit[i * nz + j]) b++; } if (a && !b) melde('erreichbar', `Raum ${r.typ} (${ri}) unerreichbar`); });
  if (T && og && f.warnungen) { const i = Math.round((T.oben[0] - bx0) / ST), j = Math.round((T.oben[1] - bz0) / ST); if (im(i, j) && ohne[i * nz + j] && !mit[i * nz + j]) melde('erreichbar', 'Treppenausgang oben abgeschnitten'); }
  if (T && !og) for (const q of [T.unten, T.einstieg]) { const i = Math.round((q[0] - bx0) / ST), j = Math.round((q[1] - bz0) / ST); if (ohne[i * nz + j] && !mit[i * nz + j]) melde('erreichbar', 'Treppenzugang abgeschnitten'); }
  for (const b of f.behaelter) { const m = f.moebel.find(q => Math.abs(q.x - b.x) < 1e-6 && Math.abs(q.z - b.z) < 1e-6 && q.art === b.mb); if (!m) continue; const k = MOEBEL[m.art]; const i = Math.round((m.x + Math.sin(m.w) * (k.t / 2 + 0.55) - bx0) / ST), j = Math.round((m.z + Math.cos(m.w) * (k.t / 2 + 0.55) - bz0) / ST); if (im(i, j) && ohne[i * nz + j] && !mit[i * nz + j]) melde('erreichbar', `Behälter ${b.id} nicht erreichbar`); }
  return { tueren: tueren.length, moebel: f.moebel.length };
}

export function pruefeInnen(daten) {
  const verstoesse = []; const zahl = { haeuser: 0, geschosse: 0, tueren: 0, moebel: 0 };
  for (const p of daten.haeuser) { zahl.haeuser++; for (const e of p.og ? [0, 1] : [0]) { const r = pruefeGeschoss(p, e, verstoesse); zahl.geschosse++; zahl.tueren += r.tueren; zahl.moebel += r.moebel; } }
  return { verstoesse, zahl };
}

import { ladeInnenDaten } from '../zombi3d/server/innendateien.mjs';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const datei = process.argv[2] ?? path.join(process.env.ZOMBI3D_WELT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'zombi3d', 'client', 'welt'), 'innen');
  const { verstoesse, zahl } = pruefeInnen(fs.statSync(datei).isDirectory() ? ladeInnenDaten(path.dirname(datei)) : JSON.parse(fs.readFileSync(datei, 'utf8')));
  const nach = {}; for (const v of verstoesse) nach[v.art] = (nach[v.art] ?? 0) + 1;
  console.log(JSON.stringify(zahl), JSON.stringify(nach));
  if (process.env.AUSFUEHRLICH) for (const v of verstoesse) console.log(v.haus, v.art, v.text);
}
