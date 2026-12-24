// 23.12. „manche Häuser haben nur eine Dachhälfte“: Innenräume enden von draußen unter dem Dach, Schüsse gehen über das niedrige Dach hinweg
import test from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path';
import { registerHooks } from 'node:module';
import { dachFeld, DACH_LUFT } from '../gemeinsam/dachschnitt.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';
import { dachDreiecke, niedrigeFlaechen } from '../../tools/dachschnitt_eintragen.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { amDachTeilen, schraegenGeometrie, ragtUeber } = await import('../client/dachschnitt.mjs'), { wandGeometrie } = await import('../client/innengeometrie.mjs');
const W = path.join(import.meta.dirname, '..', 'client', 'welt'), D = ladeInnenDaten(W);
const flaeche = g => { if (!g) return 0; const p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let s = 0; for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); s += b.cross(c).length() / 2; } return s; };

test('Dachflächen stehen aktuell in allen Hausplänen', () => {
  const Z = dachDreiecke(W); let n = 0; for (const p of D.haeuser) { const dt = niedrigeFlaechen(p, Z); assert.deepEqual(p.dt ?? [], dt, 'Haus ' + p.nr + ': node tools/dachschnitt_eintragen.mjs laufen lassen'); if (dt.length) n++; }
  assert.ok(n > 300, n + ' Häuser');
});
test('Wände von draußen: nichts ragt über das Dach, zusammen bleibt die Fläche gleich', () => {
  for (const nr of [352, 738, 2714, 911]) {
    const plan = D.haeuser.find(p => p.nr === nr), f = dachFeld(plan), ganz = flaeche(wandGeometrie(plan.og)), [u, o] = amDachTeilen(plan, wandGeometrie(plan.og)), p = u?.attributes.position;
    assert.ok(o, nr + ': etwas ragte hinaus'); assert.ok(Math.abs(flaeche(u) + flaeche(o) - ganz) < ganz * 0.002, nr + ': Fläche');
    let drueber = 0; for (let i = 0; i < (p?.count ?? 0); i++) if (p.getY(i) > f(p.getX(i), p.getZ(i)) - DACH_LUFT + 0.12) drueber++;
    assert.ok(drueber <= (p?.count ?? 0) * 0.01, `${nr}: ${drueber} von ${p?.count} Ecken über dem Dach`);
    const s = schraegenGeometrie(plan, plan.yf + 5.4, [1, 1, 1]), q = s.attributes.position; let auf = 0; for (let i = 0; i < q.count; i += 3) auf += Math.max(0, -((q.getX(i + 1) - q.getX(i)) * (q.getZ(i + 2) - q.getZ(i)) - (q.getZ(i + 1) - q.getZ(i)) * (q.getX(i + 2) - q.getX(i))) / 2); assert.ok(auf < 0.01, 'Schräge zeigt nach unten: ' + auf);
  }
});
test('Haus ohne niedriges Dach bleibt unverändert, Möbel unter der Schräge werden erkannt', () => {
  const frei = D.haeuser.find(p => p.og && !p.dt), g = wandGeometrie(frei.og); assert.equal(amDachTeilen(frei, g)[0], g); assert.equal(ragtUeber(frei, frei.og.moebel[0].x, frei.og.moebel[0].z, 0, 1, 1, 99), false);
  const p = D.haeuser.find(q => q.nr === 738); assert.ok(p.og.moebel.some(m => ragtUeber(p, m.x, m.z, m.w, 1, 0.6, p.yf + 2.8 + 2)));
});
test('Schuss über das niedrige Dach trifft keine unsichtbare Wand', () => {
  const plan = structuredClone(D.haeuser.find(p => p.nr === 738)), y = plan.yf + 5.3, [x0, z0, x1, z1] = plan.bbox, mz = (z0 + z1) / 2, mit = new Innen({ version: 1, haeuser: [plan] }), ohne = new Innen({ version: 1, haeuser: [{ ...structuredClone(plan), dt: undefined }] });
  assert.equal(mit.strahlHoch(x0 - 5, mz, x1 + 5, mz, y, y), 1); assert.ok(ohne.strahlHoch(x0 - 5, mz, x1 + 5, mz, y, y) < 1); assert.ok(mit.strahlHoch(x0 - 5, mz, x1 + 5, mz, plan.yf + 0.4, plan.yf + 0.4) < 1);
});
