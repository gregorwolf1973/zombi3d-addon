// 0.99.42 Paket A: Gefechtsrufe („Handgranate!“ / „Deckung!“), Schmerz- und Sterbelaute, Stöhnen der Verwundeten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SchmerzLaute, SCHMERZ_LAUT } from '../client/schmerzlaute.mjs';
import { GranatSystem } from '../server/granaten.mjs';
import { MITGELIEFERT, SCHMERZ, RUF_DATEIEN, TON_VORGABE, DATEI_RE } from '../gemeinsam/toene.mjs';
import { RUFE, rufDatei } from '../gemeinsam/stimmen.mjs';

const TOENE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/toene');
const tonAttrappe = () => { const g = []; return { g, ton: () => ({ spiele: (id, p, v, rate, o) => g.push({ id, rate, datei: o?.datei }) }) }; };

test('Schmerzlaute: getroffen und gefallen reihum, Soldatinnen höher, nichts außer Hörweite', () => {
  const { g, ton } = tonAttrappe(), s = new SchmerzLaute(ton);
  for (let i = 0; i < 4; i++) s.soldat('gehen', 'treffer', [0, 0, 0], 10);
  assert.deepEqual(g.map(x => x.datei), [...SCHMERZ.treffer, ...SCHMERZ.treffer]);
  g.length = 0; for (let i = 0; i < 3; i++) s.soldat('treffer', 'boden', [0, 0, 0], 10);
  assert.deepEqual(g.map(x => x.datei), SCHMERZ.tod); assert.ok(g.every(x => x.id === 'soldatTod'));
  g.length = 0;
  assert.equal(s.soldat(undefined, 'boden', [0, 0, 0], 10), null, 'schon tot ins Bild gekommen: still');
  assert.equal(s.soldat('boden', 'boden', [0, 0, 0], 10), null);
  assert.equal(s.soldat('gehen', 'treffer', [0, 0, 0], SCHMERZ_LAUT.weite + 1), null, 'zu weit weg');
  s.soldat('gehen', 'treffer', [0, 0, 0], 5, true); assert.ok(g[0].rate > 1.1, 'Soldatin');
});

test('Verwundete stöhnen alle Aufnahme + 2 s, nur in der Nähe', () => {
  const { g, ton } = tonAttrappe(), s = new SchmerzLaute(ton), h = { x: 0, z: 0 };
  const liste = [{ id: 'a', x: 3, z: 0 }, { id: 'b', x: SCHMERZ_LAUT.verletztWeite + 5, z: 0 }];
  for (let t = 0; t < 10; t += 0.1) s.verletzte(liste, h, 0.1);
  const n = g.filter(x => x.id === 'verletzt').length, takt = SCHMERZ_LAUT.verletztDauer + SCHMERZ_LAUT.verletztPause;
  assert.ok(n >= Math.floor(8.5 / takt) && n <= Math.ceil(10 / takt) + 1, `${n} Laute in 10 s`);
  s.verletzte([], h, 0.1); assert.equal(s.stoehnen.size, 0, 'Wiederbelebte vergessen');
});

test('Granatwurf: der Werfer ruft „Handgranate!“, der Nächste am Einschlag „Deckung!“', () => {
  const gesendet = [], raum = {
    broadcast: (n, m) => gesendet.push([n, m]), gerufen: [],
    clients: [{ sessionId: 'werfer', send: (n, m) => gesendet.push([n, m]) }],   // 0.99.150: 'ruf' geht je Empfänger raus (mit Merker „fremd“)
    lauf: new Map([['werfer', { x: 0, z: 0 }], ['nah', { x: 21, z: 2 }], ['liegt', { x: 20, z: 0, unten: true }]]),
    zombies: { liste: new Map([['7', { id: '7', soldat: true, x: 25, z: 0 }], ['8', { id: '8', soldat: true, tot: true, x: 20, z: 0.5 }]]) },
  };
  const gs = new GranatSystem(raum, () => 0.5), wer = gs.rufen(raum.lauf.get('werfer'), { x: 20, z: 0 }, 'werfer');
  assert.equal(wer, raum.lauf.get('nah'), 'nicht der Liegende, nicht der Tote');
  const r = gesendet.filter(([n]) => n === 'ruf').map(([, m]) => m);
  assert.deepEqual(r[0], [0, 0, 0, 0, 0]);
  assert.equal(r[1][0], 1); assert.deepEqual(r[1].slice(1, 3), [2100, 200]); assert.ok(r[1][3] >= 300, 'Deckung kurz danach');
  // 0.99.150: ruft die Gegenseite (andere Seite als der Empfänger), steht fremd = 1
  gesendet.length = 0; gs.rufen({ x: 0, z: 0, seite: 'n', id: 'x' }, { x: 100, z: 100 }, 'x'); assert.equal(gesendet.find(([n]) => n === 'ruf')[1][4], 1, 'Gegner: fremd');
  gesendet.length = 0; gs.rufen({ x: 0, z: 0, seite: 'bw', id: 'x' }, { x: 100, z: 100 }, 'x'); assert.equal(gesendet.find(([n]) => n === 'ruf')[1][4], 0, 'Eigene: nicht fremd');
  gesendet.length = 0; assert.equal(gs.rufen({ x: 0, z: 0, id: '7' }, { x: 100, z: 100 }, '7'), null);
  assert.equal(gesendet.length, 1, 'niemand am Einschlag: nur der Werfer ruft');
});

test('Tondateien: mitgeliefert, vorhanden, gültige Namen, englische Rufe', () => {
  for (const d of [...RUF_DATEIEN, ...RUF_DATEIEN.map(x => 'en_' + x), ...Object.values(SCHMERZ).flat()]) {
    assert.ok(MITGELIEFERT.includes(d), d); assert.ok(DATEI_RE.test(d), d); assert.ok(fs.statSync(path.join(TOENE, d)).size > 5000, d);
  }
  assert.deepEqual(RUFE.map((_, i) => rufDatei(i)), RUF_DATEIEN);
  for (const id of ['soldatRuf', 'soldatTreffer', 'soldatTod', 'verletzt']) assert.ok(TON_VORGABE[id]?.dateien.length, id);
});
