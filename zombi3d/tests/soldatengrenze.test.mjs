// 24.12. „höchstens gleichzeitig“ gilt für alle Soldaten der Seite N zusammen (server/gegner.mjs frei, platzMachen, trupp)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { hinterhaltAn } from '../server/auftraege.mjs';
import { befehl } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Grenze für alle: Trupps werden gekürzt, ferne räumen den Platz, Aufträge und Testmenü dürfen immer', { timeout: 60000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gr-')), ed = path.join(dir, 'einstellungen.json');
  fs.writeFileSync(ed, JSON.stringify({ level: 'kertsch', spielart: { art: 'gefecht' }, schiessstand: { an: false }, bots: { anzahl: 0, afk: 0, vertretung: 0 } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, einstellungsDatei: ed });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), G = raum.gegner, T = raum.einst.truppen; raum.takten = () => {}; raum.transportflug.raus(a.sessionId); l.anBord = false; l.x = -150; l.z = -20; l.ebene = 0;
    for (const z of [...raum.zombies.liste.values()]) raum.zombies.liste.delete(z.id); G.trupps = []; T.hoechstens = 20;
    const n = () => G.soldaten(SEITE.N).length, k0 = raum.welt.kollision, offen = (x, z) => { for (let v = 0; v < 400; v++) { const w = v * 2.4, d = v * 0.25, o = { x: x + Math.sin(w) * d, z: z + Math.cos(w) * d }; let gut = true; for (let i = 0; i < 12 && gut; i++) for (const q of [0, 3, 6]) if (k0.blockiert(o.x + Math.sin(i / 2) * q, o.z + Math.cos(i / 2) * q, 0.6) || (raum.welt.innen?.hausAn(o.x + Math.sin(i / 2) * q, o.z + Math.cos(i / 2) * q) ?? -1) >= 0) gut = false; if (gut) return o; } throw new Error('kein freier Platz'); },
      nah = offen(-60, -20), fern = offen(-520, 235), ruf = (o, k) => G.trupp(G.spieler(SEITE.N), k, 0, false, false, SEITE.N, o);
    assert.ok(ruf(fern, 8) >= 6); const f = n(); assert.ok(ruf(nah, 8) >= 6); const alt = n(); assert.ok(alt >= 14 && alt <= 16, String(alt));
    const k = ruf(nah, 9); assert.ok(k >= 7, `ferne Soldaten machen Platz (${k})`); assert.ok(n() <= 20, `Grenze (${n()})`); assert.ok([...raum.zombies.liste.values()].filter(z => Math.hypot(z.x - fern.x, z.z - fern.z) < 20).length < f, 'die Fernen sind weniger geworden');
    for (let i = 0; i < 6; i++) ruf(nah, 9); assert.ok(n() <= 20 && n() >= 18, `voll, nie darüber (${n()})`);
    // Bundeswehr zählt nicht
    assert.ok(G.trupp(G.spieler(SEITE.BW), 6, 0, false, false, SEITE.BW, { x: -200, z: -20 }) >= 4);
    // Wachen eines Auftrags und das Testmenü gehen immer
    const v = n(); assert.ok(hinterhaltAn(raum.aufgaben, { x: -40, z: 60 }, 5)); assert.ok(n() > v); l.su = true; const w = n(); assert.match(befehl(raum, { sessionId: a.sessionId }, { befehl: 'trupp' }), /Mann/); assert.ok(n() > w); assert.equal(G.ohneGrenze, false);
    // 0 = keine Grenze (nur keine Grundbesetzung), Runden heben die Grenze nicht an
    T.hoechstens = 0; assert.equal(G.frei(SEITE.N), Infinity); T.hoechstens = 40; const A = raum.aufgaben; A.runde = 1; A.tObj = null; A.tRunde = 0; A.verschaerfen(); const h1 = T.hoechstens; A.runde = 3; A.verschaerfen(); assert.equal(T.hoechstens, h1, 'Runde 3 hat dieselbe Grenze'); assert.ok(T.grund >= 0);
    await a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});
