// 9.12. Gregor: „Briefkästen, Schilder etc. muss ich alles umfahren können mit dem Panzer, LKW etc.“ – Straßenmöbel fallen unter Panzer/Lkw
// (gemeinsam/moebelbruch.mjs), Pkw bleiben davor stehen; der Server meldet es an alle (Nachricht 'wz' m) und beim Beitritt als Stand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { fahrSchritt, moebelBruch } from '../gemeinsam/fahren.mjs';
import { hindernisse, umfahrListe } from '../gemeinsam/strassenmoebel.mjs';
import { ZerstoerSystem } from '../server/zerstoerung.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';

const WERTE = ausOptionen({}).fahr;
const MOEBEL = [{ art: 'briefkasten', x: 0, z: 30, w: 0 }, { art: 'bank', x: 20, z: 30, w: 0 }, { art: 'poller', x: -20, z: 30, w: 0 }];
const welt = () => { const k = new Kollision([], 250, []); k.setzeAutos([], hindernisse(MOEBEL)); k.setzeMoebel(umfahrListe(MOEBEL)); return k; };
const fahre = (art, x, kol, sek = 12) => { const f = { art, k: 999, x, z: 0, w: 0, v: 0, lenk: 0 }; for (let t = 0; t < sek; t += 0.05) fahrSchritt(f, { st: 7, la: 0, b: 0, g: 1, l: 0, d: 0.05 }, kol, WERTE); return f; };

test('Panzer fährt durch den Briefkasten: danach kein Hindernis mehr, Id gemeldet', () => {
  const k = welt(); assert.ok(k.blockiert(0, 30, 0.3), 'vorher blockiert');
  const f = fahre('leopard', 0, k); assert.ok(f.z > 40, 'durchgefahren: ' + f.z);
  assert.ok(k.moebelBruch.weg[0] && !k.moebelBruch.weg[1], 'nur der Briefkasten ist gefallen'); assert.deepEqual(k.moebelBruch.neu, [0]);
  assert.ok(!k.blockiert(0, 30, 0.3), 'nachher frei'); assert.equal(k.hind.strahl(0, 20, 0, 40, () => true), 1, 'Schüsse gehen durch');
});
test('Lkw (unimog) fährt durch Bank und Briefkasten', () => {
  const k = welt(); const f = fahre('unimog', 20, k); assert.ok(f.z > 40, 'durch die Bank: ' + f.z); assert.ok(k.moebelBruch.weg[1]);
  const g = fahre('unimog', 0, k); assert.ok(g.z > 40 && k.moebelBruch.weg[0]);
});
test('Pkw bleibt vor dem Briefkasten stehen', () => {
  const k = welt(); const f = fahre('golf', 0, k); assert.ok(f.z < 30, 'steht davor: ' + f.z); assert.ok(!k.moebelBruch.weg[0] && k.moebelBruch.neu.length === 0); assert.ok(k.blockiert(0, 30, 0.3));
});
test('moebelBruch(f, kol) für Fahrzeuge außerhalb von fahrSchritt', () => {
  const k = welt(); assert.equal(moebelBruch({ art: 'golf', x: 0, z: 30, w: 0 }, k), 0); assert.equal(moebelBruch({ art: 'unimog', x: 0.9, z: 30, w: 0 }, k), 1); assert.equal(moebelBruch({ art: 'unimog', x: 0.9, z: 30, w: 0 }, k), 0, 'nur einmal');
});
test('Server meldet gebündelt an alle, Stand beim Beitritt, Neustart stellt alles wieder her', () => {
  const k = welt(), gesendet = [], einzeln = [], raum = { welt: { kollision: k, innen: null, wegfeld: null }, einst: { fahr: { zerst: { baeume: false, loecher: false } } }, broadcast: (n, m) => gesendet.push([n, m]) };
  const z = new ZerstoerSystem(raum); fahre('leopard', 0, k); fahre('unimog', 20, k);
  z.moebelMelden(); assert.equal(gesendet.length, 1); assert.deepEqual(gesendet[0][1].m, [0, 1]); assert.equal(gesendet[0][1].neu, 1);
  z.moebelMelden(); assert.equal(gesendet.length, 1, 'nichts Neues, keine Meldung');
  z.beitritt({ send: (n, m) => einzeln.push([n, m]) }); assert.deepEqual(einzeln[0][1].m, [0, 1]); assert.equal(einzeln[0][1].neu, 0);
  z.zurueck(); assert.ok(k.blockiert(0, 30, 0.3) && k.blockiert(20, 30, 0.3), 'wieder da'); assert.deepEqual(k.moebelBruch.wegListe(), []);
});
test('nach setzeAutos (neue Hindernisliste) bleiben gefallene Möbel weg', () => {
  const k = welt(); fahre('leopard', 0, k); k.setzeAutos([]); assert.ok(!k.blockiert(0, 30, 0.3));
});

// ---- Verkehrszeichen und Ampeln (kein Hindernis, nur Bruchprüfung; Meldung mit Lage in cm) ----
import { ausstattungRechnen, kleinListe } from '../gemeinsam/strassenausstattung.mjs';
import { MoebelBruch } from '../gemeinsam/moebelbruch.mjs';
const KLEIN = [{ x: 0, z: 60, r: 0.2 }, { x: 10, z: 60, r: 0.2 }];
const welt2 = () => { const k = new Kollision([], 250, []); k.setzeAutos([], hindernisse(MOEBEL)); k.setzeMoebel(umfahrListe(MOEBEL), KLEIN); return k; };
test('Panzer fährt über ein Schild: weg, in der Meldung (Lage); Golf ändert nichts; Schild war nie ein Hindernis', () => {
  const k = welt2(), gesendet = [], raum = { welt: { kollision: k, innen: null, wegfeld: null }, einst: { fahr: { zerst: { baeume: false, loecher: false } } }, broadcast: (n, m) => gesendet.push([n, m]) }, z = new ZerstoerSystem(raum);
  assert.ok(!k.blockiert(0, 60, 0.3), 'kein Hindernis'); const nM = k.moebelBruch.nM; assert.equal(nM, 3);
  fahre('golf', 0, k, 14); assert.deepEqual(k.moebelBruch.wegListe().filter(i => i >= nM), [], 'Golf lässt es stehen');
  fahre('leopard', 0, k, 14); assert.deepEqual(k.moebelBruch.wegListe().filter(i => i >= nM), [nM], 'Panzer fällt das erste, nicht das zweite');
  z.moebelMelden(); assert.deepEqual(gesendet.at(-1)[1].s, [[0, 6000]]); assert.ok(gesendet.at(-1)[1].m.every(i => i < nM));
  const e = []; z.beitritt({ send: (n, m) => e.push(m) }); assert.deepEqual(e[0].s, [[0, 6000]]);
  // Client: eigene Liste, andere Reihenfolge → Zuordnung über die Lage; Staub-Hörer; Neustart
  const c = new MoebelBruch(umfahrListe(MOEBEL), [...KLEIN].reverse()), ids = []; c.hoerer.push(id => ids.push(id));
  assert.ok(c.fallenBei(0, 60)); assert.ok(!c.fallenBei(0, 60), 'nur einmal'); assert.ok(c.weg[c.nM + 1] && !c.weg[c.nM]); assert.deepEqual(ids, [c.nM + 1]);
  z.zurueck(); assert.deepEqual(k.moebelBruch.wegListe(), []);
});
test('Server und Client rechnen dieselbe Ausstattungsliste (echte Welt)', async () => {
  const { ladeWelt } = await import('../server/welt.mjs'); const { WELT_ORDNER } = await import('./hilfe.mjs');
  const fs = await import('node:fs'), path = await import('node:path'), json = n => JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, n), 'utf8'));
  const w = ladeWelt(WELT_ORDNER); assert.ok(w.ausst?.schilder.length > 0, 'Schilder berechnet');
  const clientSicht = ausstattungRechnen({ strassen: json('strassen.json'), ausstattung: json('ausstattung.json'), halb: w.meta, frei: (x, z) => !w.kollision.blockiert(x, z, 0.3) && !w.kollision.torFrei.imStreifen(x, z, 0.3) });
  const a = kleinListe(w.ausst), b = kleinListe(clientSicht), schl = l => new Set(l.map(q => q.x + ',' + q.z)), sa = schl(a), gleich = b.filter(q => sa.has(q.x + ',' + q.z)).length;
  console.log('Ausstattung: Server', a.length, 'Client-Sicht', b.length, 'gleiche Lage', gleich);
  assert.ok(gleich / b.length > 0.95, 'Listen stimmen (nach Lage) überein');
  assert.equal(w.kollision.moebelBruch.n, w.moebel.length + a.length);
});
