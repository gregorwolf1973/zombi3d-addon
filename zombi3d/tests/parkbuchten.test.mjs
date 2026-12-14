// 13.12. Paket C1: Parkbuchten (gemeinsam/parkbuchten.mjs) – Lage, Bäume, Autos, gleich auf Server und Client
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parkbuchtenRechnen, buchtBaeume, mitParkAutos, BUCHT } from '../gemeinsam/parkbuchten.mjs';
import { baumArt } from '../gemeinsam/baeume.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { ladeWelt } from '../server/welt.mjs';

const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt'), J = n => JSON.parse(fs.readFileSync(path.join(W, n), 'utf8'));
const sj = J('strassen.json'), ringe = J('haeuser_grund.json'), pb = parkbuchtenRechnen({ strassen: sj, ringe, halb: J('meta.json') });

test('Buchten: genug, in Wohnstraßen mit Gehweg, nicht in Häusern, nicht am Zebrastreifen', () => {
  assert.ok(pb.buchten.length > 300 && pb.inseln.length > 60, pb.buchten.length + ' ' + pb.inseln.length);
  for (const b of pb.buchten) {
    const s = sj.strassen[b.si]; assert.ok(['residential', 'living_street', 'unclassified'].includes(s.t)); assert.ok((b.s > 0 ? s.gr : s.gl) >= BUCHT.gehweg);
    assert.ok(!ringe.some(r => imPolygon(r, b.x, b.z)), 'in Haus');
    for (const z of sj.zebra ?? []) assert.ok(Math.hypot(z[0] - b.x, z[1] - b.z) >= BUCHT.zebra);
  }
  // fest: zweite Rechnung auf einer frischen Kopie ergibt dasselbe
  assert.deepEqual(parkbuchtenRechnen({ strassen: J('strassen.json'), ringe, halb: J('meta.json') }), pb);
});

test('Baumscheiben tragen Laubbäume, Autos rücken in Buchten', () => {
  const bb = buchtBaeume(pb); assert.ok(bb.length > 50 && bb.every(([x, z]) => baumArt(x, z) < 5));
  const autos = mitParkAutos(J('behaelter.json').autos, pb, sj), drin = autos.filter(a => a.bucht);
  assert.ok(drin.length > 60, 'Autos in Buchten: ' + drin.length);
  for (const a of drin) assert.ok(pb.buchten.some(b => Math.hypot(b.x - a.x, b.z - a.z) < 0.5 && Math.abs(Math.sin(a.w - b.w)) < 1e-3));
  assert.ok(drin.every(a => !['leopard', 'marder', 'unimog', 'bus', 'rtw', 'polizei', 'feuerwehr', 'sprinter'].includes(a.art)));
});

test('Server-Welt: Bäume und Autos der Buchten sind in Kollision und Autoliste', () => {
  const w = ladeWelt(W);
  assert.ok(w.parkbuchten.buchten.length === pb.buchten.length);
  const [x, z] = buchtBaeume(pb)[0]; assert.ok(w.kollision.blockiert(x, z, 0.1), 'Baum der Scheibe blockiert');
  assert.ok(w.autos.filter(a => a.bucht).length > 60);
});
