// 10.12. Tracht: Helm und Weste am Körper, wenn getragen (client/tracht.mjs, server/netzfeld.mjs Bit 7/8, tools/helm_tauschen.mjs, tools/ausruestung_bauen.mjs b8_weste)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { netzKopieren } from '../server/netzfeld.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), M = path.join(hier, '..', 'client', 'modelle');
const TRACHT_HELM = 128, TRACHT_WESTE = 256;   // wie client/tracht.mjs (das Modul braucht three, darum hier geprüft über den Quelltext)
const glb = d => { const b = fs.readFileSync(d); return { j: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), bytes: b.length }; };

test('Tracht: Tobias (bw_m5) hat Helm und Mütze als eigene gehäutete Netze', () => {
  const { j, bytes } = glb(path.join(M, 'figuren', 'bw_m5.glb')), knoten = Object.fromEntries(j.nodes.filter(n => n.mesh !== undefined).map(n => [n.name, n]));
  for (const n of ['helm', 'muetze']) assert.ok(knoten[n] && knoten[n].skin === 0, n + ' mit Haut');
  assert.ok(bytes < 900 * 1024, `bw_m5.glb ${bytes} Bytes`);
});

test('Tracht: Weste B8 vorhanden (ohne Flagge, unter 700 KB, höchstens 5 000 Dreiecke – 12.12. vereinfacht wegen schwacher Tablets)', () => {
  const { j, bytes } = glb(path.join(M, 'ausruestung', 'b8_weste.glb'));
  assert.ok(bytes < 700 * 1024, `${bytes} Bytes`); assert.ok(!j.meshes.some(m => m.name === 'flagge'), 'keine Flagge');
  const tris = j.meshes.flatMap(m => m.primitives).reduce((s, p) => s + j.accessors[p.indices].count / 3, 0); assert.ok(tris <= 5000, tris + ' Dreiecke');
});

test('Tracht: Server meldet Helm (Bit 7) und Weste (Bit 8) in Spieler.flags', () => {
  const lauf = w => ({ x: 0, z: 0, blick: 0, lp: 100, hilfe: 0, rest: 0, w: { aktiv: 0, plaetze: [null, null], nahkampf: null, nachladenT: 0, ...w } });
  const s1 = {}, s2 = {};
  netzKopieren(s1, lauf({ helm: { id: 'helm', halt: 100 }, weste: { id: 'weste', halt: 50 } })); netzKopieren(s2, lauf({}));
  assert.match(fs.readFileSync(path.join(hier, '..', 'client', 'tracht.mjs'), 'utf8'), /TRACHT_HELM = 128, TRACHT_WESTE = 256/);
  assert.ok(s1.flags & TRACHT_HELM && s1.flags & TRACHT_WESTE, 'beides getragen'); assert.equal(s2.flags & (TRACHT_HELM | TRACHT_WESTE), 0, 'nichts getragen');
});
