// 0.99.150 Paket E (Gregor 11.12.): „Panzer fährt durch ein Gartenhaus → das Gartenhaus wird plattgewalzt“ – Gartendinge (gemeinsam/gartendinge.mjs) fallen unter Panzer/Lkw
// wie Straßenmöbel (kollision.gartenBruch, gemeinsam/moebelbruch.mjs); der Server meldet sie mit Lage ('wz' g), beim Beitritt als Stand, dauerhaft (server/weltstand.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { fahrSchritt, moebelBruch } from '../gemeinsam/fahren.mjs';
import { gartenBruchListe, GARTEN } from '../gemeinsam/gartendinge.mjs';
import { MoebelBruch } from '../gemeinsam/moebelbruch.mjs';
import { ZerstoerSystem } from '../server/zerstoerung.mjs';
import { Weltstand } from '../server/weltstand.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { fileURLToPath } from 'node:url';

const WERTE = ausOptionen({}).fahr;
const LAGEN = [{ art: 'gartenhaus', x: 0, z: 30, w: 0.3 }, { art: 'trampolin', x: 20, z: 30, w: 0 }, { art: 'komposter', x: -20, z: 30, w: 0 }];
const welt = () => { const k = new Kollision([], 250, []); k.setzeAutos([]); k.gartenBruch = new MoebelBruch(gartenBruchListe(LAGEN)); return k; };
const fahre = (art, x, kol, sek = 12) => { const f = { art, k: 999, x, z: 0, w: 0, v: 0, lenk: 0 }; for (let t = 0; t < sek; t += 0.05) fahrSchritt(f, { st: 7, la: 0, b: 0, g: 1, l: 0, d: 0.05 }, kol, WERTE); return f; };
const raumVon = (k, gesendet = []) => ({ welt: { kollision: k, innen: null, wegfeld: null }, einst: { fahr: { zerst: { baeume: false, loecher: false } }, level: 1, spielart: 'gefecht' }, broadcast: (n, m) => gesendet.push([n, m]) });

test('Umriss: Gartenhaus 2 × 3 m, längs = lokale z-Achse', () => {
  const [g] = gartenBruchListe(LAGEN); assert.equal(g.l, GARTEN.gartenhaus.hz * 2); assert.equal(g.b, GARTEN.gartenhaus.hx * 2);
  const mb = new MoebelBruch([g]); assert.equal(mb.brechen(0 + Math.sin(0.3) * 1.4, 30 + Math.cos(0.3) * 1.4, 0.05), 1, 'Punkt 1,4 m längs liegt im Haus');
});
test('Panzer walzt das Gartenhaus platt, Pkw nicht; Gartendinge waren nie Hindernisse', () => {
  const k = welt(); assert.ok(!k.blockiert(0, 30, 0.3), 'kein Hindernis für Figuren');
  fahre('golf', 0, k); assert.deepEqual(k.gartenBruch.wegListe(), [], 'Pkw lässt es stehen');
  const f = fahre('leopard', 0, k); assert.ok(f.z > 40, 'durchgefahren'); assert.deepEqual(k.gartenBruch.wegListe(), [0]);
  fahre('unimog', 20, k); assert.deepEqual(k.gartenBruch.wegListe(), [0, 1], 'Lkw walzt das Trampolin');
});
test('Kolonnenpanzer ohne Fahrklasse (T-80) walzen auch (moebelBruch außerhalb von fahrSchritt)', () => {
  const k = welt(); for (let z = 20; z <= 40; z += 0.5) moebelBruch({ art: 't80', x: -20, z, w: 0 }, k); assert.ok(k.gartenBruch.weg[2]);
});
test('Server: Meldung mit Lage, Stand beim Beitritt, Client ordnet über die Lage zu, Neustart stellt auf', () => {
  const k = welt(), gesendet = [], z = new ZerstoerSystem(raumVon(k, gesendet)); fahre('leopard', 0, k);
  z.moebelMelden(); const m = gesendet.find(([, q]) => q.g)?.[1]; assert.deepEqual(m.g, [[0, 3000]]); assert.equal(m.neu, 1);
  z.moebelMelden(); assert.equal(gesendet.filter(([, q]) => q.g).length, 1, 'nur einmal');
  const e = []; z.beitritt({ send: (n, q) => e.push(q) }); assert.deepEqual(e[0].g, [[0, 3000]]); assert.equal(e[0].neu, 0);
  const c = new MoebelBruch(gartenBruchListe([...LAGEN].reverse())), ids = []; c.hoerer.push(id => ids.push(id));   // eigene Reihenfolge im Client
  for (const [x, zz] of e[0].g) c.fallenBei(x / 100, zz / 100, false, 0); assert.deepEqual(ids, [2]);
  z.zurueck(); assert.deepEqual(k.gartenBruch.wegListe(), []);
});
test('dauerhaft: Weltstand speichert und stellt das platte Gartenhaus wieder her', () => {
  const k = welt(), r = raumVon(k); r.zerst = new ZerstoerSystem(r); fahre('leopard', 0, k);
  Object.assign(r, { welt: { ...r.welt, innen: null }, barrikaden: { tueren: [] }, scheiben: { kaputt: new Map() }, einschlaege: { liste: [], laden() {} }   /* 20.12. Weltstand lädt auch Einschläge und Trichter */, lampen: new Map(), fahr: { liste: [] }, kriegsschaden: { haeuser: new Set(), loecher: [], wracks: [] } });
  const ws = new Weltstand(null), d = ws.erfassen(r); assert.deepEqual(d.zerst.g, [0]);
  const k2 = welt(), r2 = { ...r, welt: { kollision: k2, innen: null, wegfeld: null } }; r2.zerst = new ZerstoerSystem(r2); ws._daten = d; assert.ok(ws.anwenden(r2)); assert.deepEqual(k2.gartenBruch.wegListe(), [0]);
});
test('echte Welt: der Server kennt die Gartendinge (wie der Client gerechnet)', async () => {
  const t0 = Date.now(), w = ladeWelt(fileURLToPath(new URL('../client/welt/', import.meta.url))); console.log('Weltladen', Date.now() - t0, 'ms'); const gb = w.kollision.gartenBruch;
  assert.ok(gb && gb.n > 50, 'Gartendinge: ' + gb?.n); assert.ok(w.kollision.gartenLagen.some(l => l.art === 'gartenhaus'));
});
