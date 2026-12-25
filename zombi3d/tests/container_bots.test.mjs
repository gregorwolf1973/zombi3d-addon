// 24.12.2026 LVL3 Kertsch: Begleiter und Soldaten finden durch die Gassen zwischen den Containern (server/botweg.mjs, server/gegner_ki.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

const A = [334, -194.8], ort = (u, v) => ({ x: A[0] - 0.104 * u - 0.9946 * v, z: A[1] + 0.9946 * u - 0.104 * v });   // u längs, v quer zum Kai (tools/container_plaetze.mjs)
test('Begleiter folgen um die Containerblöcke herum', { timeout: 90000 }, async () => {
  begrenzungZuruecksetzen(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-')), ed = path.join(dir, 'e.json');
  fs.writeFileSync(ed, JSON.stringify({ level: 'kertsch', spielart: { art: 'gefecht' }, schiessstand: { an: false }, bots: { anzahl: 2, afk: 0, vertretung: 0 } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, einstellungsDatei: ed });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), k = raum.welt.kollision; raum.takten = () => {}; raum.einst.truppen.botAuftrag = 'aus'; raum.gegner.schritt = () => {}; for (const q of [...raum.transportflug.insassen]) raum.transportflug.raus(q); raum.transportflug.schritt = () => {};
    for (const w of ['streifen', 'kolonnen', 'drohnen', 'stuetzpunkt', 'feindhaeuser', 'grossangriff', 'vorruecken', 'einschlaege', 'hinterland']) if (raum[w]) raum[w].schritt = () => {};
    const setzen = (q, p) => { Object.assign(q, { x: p.x, z: p.z, ebene: 0, lp: 100, unten: false, schutzT: 0, regMs: 0, anim: 'stehen', fz: null, anBord: false }); q.queue.length = 0; }, bots = raum.bots.botListe().map(([, b]) => b); assert.equal(bots.length, 2);
    for (const [von, nach] of [[[158, 36], [209, 57]], [[209, 57], [175, 41]], [[398, 66], [470, 52]]].map(q => q.map(p => ort(...p)))) {
      assert.equal(k.blockiert(von.x, von.z, 0.4) || k.blockiert(nach.x, nach.z, 0.4), false, 'Prüfpunkte frei'); bots.forEach((b, i) => { setzen(b, { x: von.x + i * 0.8, z: von.z }); if (b.bot) { b.bot.wp = b.bot.pfad = null; } });
      let i = 0; for (; i < 1200; i++) { for (const [id, z] of raum.zombies.liste) raum.zombies.liste.delete(id); setzen(l, nach); for (const b of bots) { b.lp = 100; b.unten = false; } raum.schritt(0.05); if (bots.every(b => Math.hypot(b.x - nach.x, b.z - nach.z) < 17)) break;   /* sie sichern 10–15 m vor dem Spieler */ }
      const weg = Math.hypot(von.x - nach.x, von.z - nach.z); const t = i * 0.05; assert.ok(t < 9 + weg / 2.2, `zu langsam oder nicht angekommen (${t.toFixed(0)} s): ${bots.map(b => Math.hypot(b.x - nach.x, b.z - nach.z).toFixed(0)).join(', ')} m`); console.log(`${weg.toFixed(0)} m Luftlinie in ${(i * 0.05).toFixed(1)} s`);
    }
    await a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});
