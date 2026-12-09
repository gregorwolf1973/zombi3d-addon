// 0.99.40 (Gregor): über Autowracks klettern
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { wrackHoehe } from '../gemeinsam/fahrzeuge.mjs';

const autoWelt = (platt, h) => { const k = new Kollision([], 500); k.setzeAutos([], [{ x: 0, z: 0, w: Math.PI / 2, l: 4.4, b: 1.9, h }]); if (platt) k.hind.liste[0].platt = true; return k; };
const laufe = k => { const p = { x: 0, z: -4, blick: 0, ebene: 0, anim: 'stehen' }; let hub = 0; for (let i = 0; i < 400; i++) { bewegeSpieler(p, { dx: 0, dz: 1, s: 0, b: 0, d: 0.05 }, k); hub = Math.max(hub, k.niedrigHub(p.x, p.z)); } return { z: p.z, hub }; };

test('Über ein ausgebranntes Autowrack klettert man (oben stehend), ein heiles Auto sperrt weiter', () => {
  const h = wrackHoehe('golf', 3, true); assert.ok(h > 0.9 && h <= 1.3, 'Pkw-Wrack ' + h);
  const r = laufe(autoWelt(true, h)); assert.ok(r.z > 3, `Wrack: drüber (${r.z.toFixed(1)})`); assert.ok(Math.abs(r.hub - h) < 0.05, `oben ${r.hub.toFixed(2)} m`);
  assert.ok(laufe(autoWelt(false, 1.5)).z < 0, 'heiles Auto: gesperrt');
  assert.ok(laufe(autoWelt(true, 3.1)).z < 0, 'Buswrack (3 m): gesperrt');
  assert.ok(autoWelt(true, h).blockiert(0, 0, 0.3), 'für Wegesuche/KI weiter ein Hindernis');
});

test('Angriffe einstellbar: Kolonnen-Zusammenstellung, Vorgaben wie bisher, Fahrzeugvorrat reicht', async () => {
  const { KolonnenSystem, ZUG } = await import('../server/kolonne.mjs');
  const { grundwerte } = await import('../server/einstellungen.mjs');
  const { autosMitPosten } = await import('../gemeinsam/postenpanzer.mjs');
  const T = grundwerte().truppen, K = new KolonnenSystem({ einst: { truppen: T } });
  assert.deepEqual(K.zug('n'), ZUG.n, 'Vorgabe N wie bisher'); assert.deepEqual(K.zug('bw'), ZUG.bw, 'Vorgabe BW wie bisher');
  Object.assign(T, { koT80: 3, koBtr: 0, koKamaz: 2, koBoxer: 0, koLeopard: 2, koPuma: 1 });
  assert.deepEqual(K.zug('n'), ['t80', 'kamaz', 'kamaz', 't80', 't80']); assert.deepEqual(K.zug('bw'), ['leopard', 'leopard', 'puma']);
  assert.ok(T.gsAn === true && T.gsLeopard === 1 && T.gsMarder === 1 && T.gsMann === 12 && T.gaStellen === 3 && T.gaMann === 6, 'Vorgaben Großangriff/Gegenstoß');
  const zahl = art => autosMitPosten([], { posten: [] }).filter(a => a.art === art).length;
  assert.ok(zahl('t80') >= 12 && zahl('btr82') >= 12 && zahl('leopard') >= 7 && zahl('marder') >= 7, 'Vorrat für 4 Stellen × 3 Panzer bzw. Gegenstoß mit je 3');
});
