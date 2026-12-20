// Dauerhafte Schäden: neue Runde und neuer Raum behalten alles, „Welt neu beginnen“ verwirft es
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis } from './hilfe.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'welt-')), port = await freierPort();
const server = await starte({ port, leise: true, vorrat: false, datenOrdner: dir, optionen: { spielart: 'gefecht', bots: 0 } });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 200); });
const beitreten = async name => { const c = await new Client(`ws://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name }); c.onMessage('*', () => {}); await bis(() => [...SpielRaum.alle].some(r => r.lauf.size)); return c; };
const info = async () => (await fetch(`http://127.0.0.1:${port}/info`)).json();
const weg = async () => { await bis(() => !SpielRaum.alle.size, 8000); };

test('Schäden überstehen neue Runde und neuen Raum; Welt neu verwirft sie', async () => {
  let c = await beitreten('A'), r = [...SpielRaum.alle][0];
  const innen = r.welt.innen, tuer = [...innen.tueren].find(([, t]) => t.haus && !innen.haeuser[t.hk].plan.lager)[0], k = r.welt.kollision.baeumeBei(0, 0, 200)[0];
  r.zerst.baumFaellen(k, 1, false); innen.setzeTuer(tuer, 2);
  const kl = r.welt.kollision.baeumeBei(0, 0, 200).find(q => q !== k && !r.welt.kollision.baumHasel?.[q]); assert.ok(r.zerst.laubVerlieren(kl, 2), '19.12. Laub verloren');
  for (let i = 0; i < 6; i++) r.zerst.baumBeschuss(r.welt.kollision.baeume[kl][0], r.welt.kollision.baeume[kl][1]);
  assert.equal(r.zerst.laub.get(kl), 3, 'sechs Treffer: eine Stufe mehr'); assert.ok(!r.zerst.laubVerlieren(kl, 1), 'höchstens Stufe 3'); r.scheiben.kaputt.set(7, 7); r.lampen.set(3, null); r.einschlaege.ausloesen(30, 1, 30, 2);
  const auto = r.fahr.liste.find(f => f.nr === undefined && !f.wrack && !f.platt && !f.zivil); r.fahr.plattmachen(auto, 2);
  const panzer = r.fahr.liste.find(f => f.nr !== undefined && f.art === 'marder'); r.fahr.postenFreigeben(panzer.nr, auto.x + 8, auto.z, 0, 0); r.fahr.plattmachen(panzer, 2);
  const px = panzer.x, krater = r.einschlaege.liste.length;
  r.neuesSpiel();
  assert.equal(innen.tuerZustand(tuer), 2); assert.equal(r.scheiben.kaputt.size, 1); assert.equal(r.einschlaege.liste.length, krater); assert.ok(auto.platt);
  const wracks = () => [...SpielRaum.alle][0].fahr.liste.filter(f => f.wrack && f.x === px);
  assert.equal(wracks().length, 1, 'Panzerwrack bleibt'); assert.ok(!panzer.platt, 'Panzer steht wieder bereit');
  assert.equal((await info()).weltNeu, false, 'solange jemand spielt, nicht');
  await c.leave(); await weg();
  assert.ok(fs.existsSync(path.join(dir, 'welt.json'))); assert.equal((await info()).weltNeu, true);
  c = await beitreten('B'); r = [...SpielRaum.alle][0];
  assert.equal(r.welt.innen.tuerZustand(tuer), 2); assert.ok(r.zerst.baeume.has(k)); assert.equal(r.zerst.laub.get(kl), 3, 'entlaubt bleibt'); assert.equal(r.lampen.get(3), null); assert.equal(r.scheiben.kaputt.get(7), 7);
  assert.equal(wracks().length, 1); assert.ok(r.fahr.liste[auto.k].platt);
  await c.leave(); await weg();
  assert.equal((await (await fetch(`http://127.0.0.1:${port}/weltneu`, { method: 'POST' })).json()).ok, true);
  c = await beitreten('C'); r = [...SpielRaum.alle][0];
  assert.equal(r.welt.innen.tuerZustand(tuer) === 2, false); assert.ok(!r.zerst.baeume.has(k)); assert.ok(!r.zerst.laub.size, 'Laub wieder da'); assert.equal(r.lampen.size, 0); assert.ok(!r.fahr.liste[auto.k].platt); assert.equal(r.fahr.liste.filter(f => f.wrack && f.x < 1e5).length, 0);
  await c.leave();
});
