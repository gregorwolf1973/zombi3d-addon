// 0.99.12 Gregor: mehr Beute bei Gefallenen (Sturmgewehr 0,6 + Kleinkram), Lager am Stützpunkt, Panzerfäuste für den Auftrag „Zerstören“
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KriegsWaffen, BEUTE, KLEINKRAM, STUETZ_LAGER } from '../server/kriegswaffen.mjs';
import { panzerfaeusteGeben, PANZER_AUSSTATTUNG } from '../server/auftraege.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';

const boden = () => { const b = { liste: new Map(), nr: 0 }; b.legeHin = (item, x, z, e = 0) => { const o = { id: ++b.nr, item: { ...item }, x, z, e }; b.liste.set(o.id, o); return o; }; return b; };
const raum = extra => ({ einst: { spielart: 'gefecht', westen: { soldat: 0 } }, boden: boden(), welt: { kollision: { blockiert: () => false }, grenze: { posten: [] } }, militaer: { gefallen: new Set() }, ...extra });

test('Beute: Sturmgewehre 60 %, Kleinkram mit bekannten Gegenständen', () => {
  assert.equal(BEUTE.ak.chance, 0.6); assert.equal(BEUTE.gewehr.chance, 0.6);
  for (const [, id] of KLEINKRAM) assert.ok(id === 'mun' || GEGENSTAENDE[id], id);
  const r = raum(), kw = new KriegsWaffen(r, () => 0);   // rnd 0: alles fällt
  kw.gefallen({ soldat: 'g_s1', x: 10, z: 20 });
  const ids = [...r.boden.liste.values()].map(b => b.item.id);
  for (const id of ['ak', 'granate', 'verband', 'mun_gewehr']) assert.ok(ids.includes(id), id + ' fehlt: ' + ids);
  const r2 = raum(), kw2 = new KriegsWaffen(r2, () => 0.99); kw2.gefallen({ soldat: 'g_s1', x: 0, z: 0 });
  assert.equal(r2.boden.liste.size, 0, 'rnd hoch: nichts');
});

test('Lager am Stützpunkt: an den Munitionskisten, nachgefüllt, nur solange er steht', () => {
  const S = { aufgebaut: true, lage: { mitte: { x: 20, z: 0 } }, lager: { kisten: [{ art: 'mun', x: 0, z: 0 }, { art: 'pal', x: 3, z: 3 }, { art: 'mun', x: 2, z: 0 }] } };
  const r = raum({ stuetzpunkt: S }), kw = new KriegsWaffen(r);
  kw.lagerFuellen();
  const zahl = id => [...r.boden.liste.values()].filter(b => b.item.id === id).length;
  for (const [id, , stueck] of STUETZ_LAGER) assert.equal(zahl(id), stueck, id);
  assert.equal(zahl('panzerfaust'), 2);
  assert.ok([...r.boden.liste.values()].every(b => Math.hypot(b.x - 1, b.z) < 6), 'bei den Kisten');
  kw.lagerFuellen(); assert.equal(zahl('panzerfaust'), 2, 'nicht doppelt');
  const pf = [...r.boden.liste.values()].find(b => b.item.id === 'panzerfaust'); r.boden.liste.delete(pf.id);
  kw.lagerFuellen(); assert.equal(zahl('panzerfaust'), 2, 'nachgefüllt');
  S.aufgebaut = false; r.boden.liste.clear(); kw.lagerFuellen(); assert.equal(r.boden.liste.size, 0, 'abgebaut: kein Lager');
});

test('Auftrag „Zerstören“: jeder BW-Spieler bekommt 2 Panzerfäuste und Geschosse', () => {
  const r = raum({ clients: [{ sessionId: 'a' }, { sessionId: 'b' }, { sessionId: 'c' }], lauf: new Map([['a', { x: 5, z: 5, seite: 'bw' }], ['b', { x: 50, z: 5, seite: 'n' }], ['c', { x: 9, z: 9 }]]) });
  panzerfaeusteGeben({ raum: r });
  const l = [...r.boden.liste.values()];
  assert.equal(l.length, PANZER_AUSSTATTUNG.length * 2, 'zwei BW-Spieler');
  assert.equal(l.filter(b => b.item.id === 'panzerfaust').length, 4);
  assert.ok(l.every(b => Math.hypot(b.x - 5, b.z - 5) < 1.5 || Math.hypot(b.x - 9, b.z - 9) < 1.5), 'bei den Spielern');
});
