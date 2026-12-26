// 26.12. Zäune in Königsdorf-Wiesen (tools/zaeune_koenigsdorf.mjs): Länge, Wege, Häuser, Wasser und Flugplatz frei, Haustüren erreichbar, Weidezaun kippt, wiederholbar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { Zaeune, ZS, ZA_ZAUN, ZA_HECKE } from '../gemeinsam/zaeune.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { glatteLinie, istFahrbahn } from '../gemeinsam/bodenkarte.mjs';
import { LANDEBAHN, aufFlugfeld } from '../gemeinsam/transportflug.mjs';

const O = fileURLToPath(new URL('../client/welt_koenigsdorf/', import.meta.url)), lies = n => JSON.parse(fs.readFileSync(O + n, 'utf8'));
const daten = lies('zaeune.json'), welt = ladeWelt(O), zn = welt.kollision.zaeune, sj = lies('strassen.json'), ringe = lies('haeuser_grund.json'), info = lies('haeuser_info.json').haeuser;
const paare = p => { const a = []; for (let i = 0; i < p.length; i += 2) a.push([p[i], p[i + 1]]); return a; };
const abstand = (x, z, p) => { let d = Infinity; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - p[i] - t * dx, z - p[i + 1] - t * dz)); } return d; };
const punkte = daten.l.flatMap(([, , x0, z0, x1, z1]) => [0, 0.25, 0.5, 0.75, 1].map(t => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]));

test('Länge: mindestens 2,5 km, Weide und Gärten, niedrig und in kurzen Stücken', () => {
  let weide = 0, garten = 0; for (const [art, h, x0, z0, x1, z1, , sub] of daten.l) { const d = Math.hypot(x1 - x0, z1 - z0); assert.ok(d <= 2.6); if (sub === ZS.WEIDE) { weide += d; assert.ok(art === ZA_ZAUN && h >= 1.1 && h <= 1.3); } else garten += d; }
  assert.ok(weide + garten >= 2500 && weide > 2000 && garten > 700, `${weide} ${garten}`);
  assert.ok(daten.l.some(s => s[0] === ZA_HECKE));
});
test('nichts auf oder quer über Wege, nicht in Häusern, Wasser, Wald oder auf dem Flugfeld', () => {
  const wege = sj.strassen.filter(s => s.t !== 'rail').map(s => ({ p: glatteLinie(s.p), halb: (s.b ?? 2) / 2 + (istFahrbahn(s) ? 1 : 0.5) }));
  const teiche = sj.wasser.filter(w => w.flaeche).map(w => paare(w.flaeche)), baeche = sj.wasser.flatMap(w => (w.linie ?? []).map(p => ({ p, halb: (w.b ?? 1.5) / 2 })));
  for (const [x, z] of punkte) {
    for (const w of [...wege, ...baeche]) assert.ok(abstand(x, z, w.p) >= w.halb, `Weg/Bach ${x} ${z}`);
    assert.ok(!ringe.some(r => imPolygon(r, x, z)), `Haus ${x} ${z}`); assert.ok(!teiche.some(r => imPolygon(r, x, z)), `Wasser ${x} ${z}`);
    assert.ok(welt.boden.bei(x, z) !== 'wald' && !aufFlugfeld(LANDEBAHN.koenigsdorf, x, z, 5), `Wald/Flugfeld ${x} ${z}`);
  }
});
test('nichts schwebt, Stellungen und Safehouse frei', () => {
  const y = (x, z) => welt.gelaende.terrainAn(x, z);
  for (const [, , x0, z0, x1, z1] of daten.l) assert.ok(Math.abs(y((x0 + x1) / 2, (z0 + z1) / 2) - (y(x0, z0) + y(x1, z1)) / 2) < 0.15, `schwebt ${x0} ${z0}`);
  for (const l of welt.vtg.erdwerke.linien) for (const [x, z] of punkte) assert.ok(abstand(x, z, l.p.flat()) > 4, `Graben ${x} ${z}`);
  for (const [x, z] of punkte) assert.ok(!welt.start.some(s => Math.hypot(s.x - x, s.z - z) < 20));
});
test('Haustüren: durch die Lücken (ohne Klettern) zu einem Weg', () => {
  const wege = sj.strassen.filter(s => s.t !== 'rail'), S = 0.4; let n = 0;
  for (const h of info.filter(h => h.kl === 'wohn' && h.tuer)) {
    const [tx, , tz, nx, nz] = h.tuer, x0 = tx + nx * 0.9, z0 = tz + nz * 0.9, da = new Set(['0:0']), q = [[0, 0]]; let ziel = false;
    for (let a = 0; a < q.length && !ziel; a++) {
      const [i, j] = q[a]; if (wege.some(w => abstand(x0 + i * S, z0 + j * S, w.p) < w.b / 2)) { ziel = true; break; }
      for (const [u, v] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const c = u + ':' + v, x = x0 + u * S, z = z0 + v * S; if (da.has(c) || Math.hypot(u, v) * S > 70) continue; da.add(c); if (!zn.blockiert(x, z, 0.3, { kriecher: true }) && !ringe.some(r => imPolygon(r, x, z))) q.push([u, v]); }
    }
    assert.ok(ziel, `Tür ${tx} ${tz} eingeschlossen`); n++;
  }
  assert.ok(n >= 22);
});
test('Weidezaun: man steigt drüber, Blick und Kugel gehen durch, schnelle Wagen, Panzer und Granaten legen ihn um', () => {
  const neu = () => new Zaeune({ l: [[0, 1.2, -1.2, 0, 1.2, 0, 0, ZS.WEIDE]] }), z = neu();
  assert.ok(!z.blockiert(0, 0, 0.35) && z.kletternAn(0, 0) && z.strahl(0, -3, 0, 3).t === 1);
  assert.ok(z.blockiert(0, 0, 1, { fahrzeug: true, tempo: 2 }) && !z.blockiert(0, 0, 1, { fahrzeug: true, tempo: 8 }) && !z.blockiert(0, 0, 1, { fahrzeug: true, tempo: 1, panzer: true }));
  assert.equal(z.brechen(0, 0, 1), 1); const e = neu(); assert.equal(e.aufsprengen(0, 0.5, 2.8, 1.2), 1); assert.equal(e.weg[0], 1);
});
test('wiederholbar: das Werkzeug schreibt dieselbe Datei', () => {
  const vorher = fs.readFileSync(O + 'zaeune.json', 'utf8');
  try { execFileSync(process.execPath, [fileURLToPath(new URL('../../tools/zaeune_koenigsdorf.mjs', import.meta.url))]); assert.equal(fs.readFileSync(O + 'zaeune.json', 'utf8'), vorher); } finally { fs.writeFileSync(O + 'zaeune.json', vorher); }
});
