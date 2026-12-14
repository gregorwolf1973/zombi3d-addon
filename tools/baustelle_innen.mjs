// 13.12.2026 Begehbare Rohbau-Blöcke der Baustelle Lorenzareal (Gregor, Variante A): Erdgeschoss und 1. OG, kahl und leer, nur hier und da Baustoffe
// (Schubkarre, Fliesen, Zementsäcke, Gipsplatten, Kübel, Bretter). Rechnet die Innenpläne mit gemeinsam/innenplan.mjs (wie tools/innen_vorbereiten.mjs) und schreibt
// zombi3d/gemeinsam/baustelle_innen_daten.mjs. Fenster und Haustür: gemeinsam/baustelle.mjs bsOeffnungen (dieselben Löcher zeichnet client/baustelle.mjs).
// Aufruf:  ASSET_DIR=… node tools/baustelle_innen.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
delete process.env.Z3D_OHNE_BAUSTELLE;
const hier = path.dirname(fileURLToPath(import.meta.url)), z3d = path.join(hier, '..', 'zombi3d');
fs.writeFileSync(path.join(z3d, 'gemeinsam', 'baustelle_innen_daten.mjs'), '// Erzeugt von tools/baustelle_innen.mjs\nexport const BS_INNEN_DATEN = { plaene: [] };\n');   // ohne alte Pläne laden
const { ladeWelt } = await import('../zombi3d/server/welt.mjs');
const { BS, BS_INNEN, BS_SOCKEL, BS_FENSTER, bsOeffnungen } = await import('../zombi3d/gemeinsam/baustelle.mjs');
const { bauePlan, GESCHOSS_H } = await import('../zombi3d/gemeinsam/innenplan.mjs');
const { MOEBEL } = await import('../zombi3d/gemeinsam/moebelkatalog.mjs');

const welt = ladeWelt(path.join(z3d, 'client', 'welt')), K = welt.kollision;
if (!K.bsTeile) throw new Error('Baustelle nicht geladen (falsche Welt?)');
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
let saat = 7; const zufall = () => (saat = (saat * 1664525 + 1013904223) >>> 0) / 4294967296;
const imPoly = (pg, x, z) => { let d = false; for (let a = 0, b = pg.length - 1; a < pg.length; b = a++) if ((pg[a][1] > z) !== (pg[b][1] > z) && x < (pg[b][0] - pg[a][0]) * (z - pg[a][1]) / (pg[b][1] - pg[a][1]) + pg[a][0]) d = !d; return d; };

// Baustoffe: wenige je Geschoss, in Räumen (nicht im Flur), weg von Türen, Treppe und Wänden
const STOFFE = ['schubkarre', 'fliesen', 'zementsaecke', 'gipsplatten', 'kuebel', 'bretter', 'zementsaecke', 'fliesen'];
function baustoffe(g, T, n) {
  const aus = [], tueren = g.tueren ?? [];
  const raeume = g.raeume.map((r, i) => ({ r, i })).filter(({ r }) => r.typ !== 'flur' && r.flaeche > 9);
  for (let v = 0; v < 400 && aus.length < n && raeume.length; v++) {
    const { r } = raeume[Math.floor(zufall() * raeume.length)], art = STOFFE[Math.floor(zufall() * STOFFE.length)], k = MOEBEL[art];
    const x = r.x + (zufall() - 0.5) * 7, z = r.z + (zufall() - 0.5) * 7, w = Math.round(zufall() * 4) * Math.PI / 2 + (zufall() - 0.5) * 0.5, R = Math.hypot(k.b, k.t) / 2;
    if (!r.polys.some(pg => imPoly(pg, x, z))) continue;
    if (tueren.some(t => Math.hypot(t.x - x, t.z - z) < R + 1.4)) continue;
    if (T && Math.hypot(T.x - x, T.z - z) < R + T.L / 2 + 1) continue;
    if (aus.some(m => Math.hypot(m.x - x, m.z - z) < 3)) continue;
    if (!(g.fenster ?? []).some(f => Math.hypot(f.x - x, f.z - z) < 3.2)) continue;   // nahe am Fenster: dort sitzen die Lichter (client/innenhaus.mjs fensterLichter), mitten im großen Raum blieben Baustoffe schwarz
    let wand = Infinity; for (const pg of r.polys) for (let a = 0, b = pg.length - 1; a < pg.length; b = a++) { const [ax, az] = pg[b], [bx, bz] = pg[a], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); wand = Math.min(wand, Math.hypot(x - ax - ex * t, z - az - ez * t)); }
    if (wand < R + 0.6) continue;
    aus.push({ art, x: r3(x), z: r3(z), w: r3(w) });
  }
  return aus;
}

const plaene = [];
for (const bi of BS_INNEN) {
  const b = BS.bloecke[bi], r = b.ring, y0 = K.bsTeile[bi].y0, yf = r2(y0 + BS_SOCKEL), { tuer, fenster } = bsOeffnungen(bi);
  const eingabeFenster = fenster.map(f => {
    const p = r[f.kante], q = r[(f.kante + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), ex = (q[0] - p[0]) / L, ez = (q[1] - p[1]) / L;
    let fl = 0; for (let k = 0; k < r.length; k++) { const a = r[k], c = r[(k + 1) % r.length]; fl += a[0] * c[1] - c[0] * a[1]; }
    const s = fl > 0 ? 1 : -1, ax = s * ez, az = -s * ex;   // nach außen
    return { x: r3(p[0] + ex * f.u), y: r3(yf + f.e * GESCHOSS_H + BS_FENSTER.y0), z: r3(p[1] + ez * f.u), yaw: Math.atan2(ax, az), b: BS_FENSTER.u1 - BS_FENSTER.u0, h: BS_FENSTER.y1 - BS_FENSTER.y0 };
  });
  const nr = K.bsNr + bi, t0 = Date.now();
  const p = bauePlan({ id: 'bs' + bi, nr, ring: r, tuer: { x: tuer.x, z: tuer.z, nx: tuer.nx, nz: tuer.nz }, yf, fenster: eingabeFenster, etagen: 2, halle: false });
  const warn = [...p.warnungen, ...(p.og?.warnungen ?? [])];
  // Rohbau: keine Möbel, Behälter, Verstecke, Geheimnisse; alle Türen offen (ohne Blatt, innenwelt.mjs hinzu)
  p.zustand = 'rohbau'; p.rohbau = true; p.lager = false; p.sperre = null; p.geheim = null; p.verstecke = []; p.behaelter = [];
  p.moebel = baustoffe(p, p.treppe, 3);
  if (p.og) { Object.assign(p.og, { behaelter: [], verstecke: [], geheim: null }); p.og.moebel = baustoffe(p.og, p.treppe, 2); }
  p.block = bi;
  plaene.push(p);
  console.log(`Block ${bi}: nr ${nr}, yf ${yf}, Räume ${p.raeume.length}/${p.og?.raeume.length ?? 0}, Fenster ${p.fenster.length}/${p.og?.fenster.length ?? 0}, Treppe ${!!p.treppe}, Baustoffe ${p.moebel.length}+${p.og?.moebel.length ?? 0}, ${Date.now() - t0} ms${warn.length ? ', WARNUNG ' + warn.join('; ') : ''}`);
}
const text = `// Erzeugt von tools/baustelle_innen.mjs (${new Date().toISOString().slice(0, 10)}): Innenpläne der begehbaren Rohbau-Blöcke (gemeinsam/baustelle.mjs BS_INNEN)\nexport const BS_INNEN_DATEN = ${JSON.stringify({ plaene })};\n`;
fs.writeFileSync(path.join(z3d, 'gemeinsam', 'baustelle_innen_daten.mjs'), text);
console.log('geschrieben:', (text.length / 1024).toFixed(0), 'KB');
