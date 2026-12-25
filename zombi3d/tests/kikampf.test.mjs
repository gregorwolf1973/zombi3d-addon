// 0.81.0 KI gegen KI: Soldaten der Bundeswehr und der Seite N bekämpfen sich, eigener Trupp (Testmenü) geht auf die feindlichen Soldaten los,
// Bots der Bundeswehr schießen auf Spieler der Seite N
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Soldaten beider Seiten kämpfen gegeneinander; Verstärkung rückt gegen sie vor', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), G = raum.gegner, zs = raum.zombies, f = G.front;
    raum.takten = () => {}; G.t = 1e9; raum.einst.truppen.haeuser = 0;
    const o = offenerPlatz(15), stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; l.versteckt = { art: 'test' }; };
    const takt = (sek, jeTakt) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stellen(); jeTakt?.(); } };
    stellen();
    // Verstärkung: eigener Trupp hinter Anna
    assert.ok(G.verstaerkung(l, 'bw', 4) >= 3, 'Verstärkung'); const bw = G.soldaten('bw');
    assert.ok(bw.every(z => jenseits(f, z) < jenseits(f, l)), 'hinter ihr (diesseits)');
    assert.ok(bw.every(z => Math.hypot(z.x - l.x, z.z - l.z) < 60), 'in der Nähe');
    // ein Trupp der Seite N 45 m vor ihr; ohne Spieler der Seite N gehen die Bundeswehr-Soldaten auf ihn los
    assert.ok(G.trupp(G.spieler('n'), 4, 45, false, false, 'n') >= 3); const nn = G.soldaten('n');
    G.befehl(bw[0].trupp, G.spieler('bw')); const zn = nn.reduce((p, z) => ({ x: p.x + z.x / nn.length, z: p.z + z.z / nn.length }), { x: 0, z: 0 });
    assert.ok(bw[0].trupp.ziel && Math.hypot(bw[0].trupp.ziel.x - zn.x, bw[0].trupp.ziel.z - zn.z) < 15, 'Bundeswehr marschiert auf die N-Soldaten');
    let gesehen = 0, schuesse = 0, treffer = 0; const bc = raum.broadcast.bind(raum); raum.broadcast = (n, m, ...r) => { if (n === 'gs') { schuesse += m.length; treffer += m.filter(e => e[3]).length; } return bc(n, m, ...r); };
    const t0 = Date.now();
    takt(60, () => { if (nn.some(z => z.ziel && z.ziel.startsWith?.('~s')) || bw.some(z => z.ziel && z.ziel.startsWith?.('~s'))) gesehen++; });
    const ms = Date.now() - t0;
    const totN = nn.filter(z => z.tot || !zs.liste.has(z.id)).length, totB = bw.filter(z => z.tot || !zs.liste.has(z.id)).length;
    console.log(`   KI gegen KI: ${schuesse} Schüsse, gefallen N ${totN}, BW ${totB}, ${ms} ms für 60 s`);
    assert.ok(gesehen > 0, 'sie nehmen sich gegenseitig ins Visier');
    assert.ok(schuesse > 20, 'Feuergefecht: ' + schuesse);
    assert.ok(treffer > 0, 'Treffer');   // 25.12. vorher „Verluste“: ob in 60 s einer fällt, ist Zufall (1 von 5 Läufen)
    assert.ok(ms < 60000, 'nicht zu langsam: ' + ms);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Bot der Bundeswehr schießt auf einen Spieler der Seite N', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, bots: 2, afk_sekunden: 0, vertretung: 0, friendly_fire: false } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const n = await c.joinById(a.roomId, { name: 'Nils', seite: 'n' }); n.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(n.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), la = raum.lauf.get(a.sessionId), ln = raum.lauf.get(n.sessionId);
    assert.equal(ln.seite, 'n');
    await bis(() => [...raum.lauf.values()].some(q => q.bot), 8000); const bot = [...raum.lauf.values()].find(q => q.bot); assert.ok(bot, 'Bot da ' + raum.einst.bots?.anzahl); assert.equal(bot.seite ?? 'bw', 'bw');
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0;
    const o = offenerPlatz(15);
    Object.assign(bot, { x: o.x, z: o.z, ebene: 0 }); bot.queue.length = 0;
    let treffer = 0;
    for (let i = 0; i < 20 * 15 && !treffer; i++) {
      Object.assign(la, { x: o.x - 6, z: o.z, ebene: 0, lp: 100 }); la.queue.length = 0;
      Object.assign(ln, { x: o.x + 14, z: o.z, ebene: 0, schutzT: 0, suUnsterblich: false, unten: false }); ln.queue.length = 0;
      ln.lp = 100; raum.schritt(0.05); if (ln.lp < 100) treffer++;
    }
    assert.ok(treffer, 'Nils getroffen');
    // Anna (eigene Seite) bekommt nichts ab
    assert.equal(la.lp, 100);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
