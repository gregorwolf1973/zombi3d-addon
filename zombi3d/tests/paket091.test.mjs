// 0.91.0 Infanterie: Angriffstrupp in der Reihe (geduckt, Vordermann 0,75 m voraus), Reihe löst sich bei Feindkontakt; Haltungsgewichte im Client
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { REIHE } from '../server/gegner_ki.mjs';
import { ZA, ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { lageGewichte, vordermann, LAGE_ZEIT } from '../client/soldatlogik.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Haltungsgewichte: Hinlegen geht über das Knie, Vordermann nur vorn und gleich ausgerichtet', () => {
  const w = { k: 0, l: 0 }; let knie = 0;
  for (let t = 0; t < LAGE_ZEIT * 1.2; t += 0.05) knie = Math.max(knie, lageGewichte(w, 2, 0.05).k);
  assert.ok(knie > 0.7 && w.l === 1, 'über das Knie hingelegt ' + knie);
  assert.ok(lageGewichte(w, 2, 0.05).k < 0.05, 'liegt: kein Knie mehr');
  const ich = { x: 0, z: 0, blick: 0 };
  assert.equal(vordermann(ich, [{ x: 0, z: 0.75, blick: 0.1 }]).z, 0.75);
  assert.equal(vordermann(ich, [{ x: 0, z: -0.75, blick: 0 }]), null, 'hinter mir');
  assert.equal(vordermann(ich, [{ x: 0, z: 0.75, blick: Math.PI }]), null, 'schaut mich an');
  assert.equal(vordermann(ich, [{ x: 0, z: 3, blick: 0 }]), null, 'zu weit');
});

test('0.91.0 Angriffstrupp in der Reihe, geduckt; bei Feindkontakt aufgelöst', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 }); l.suUnsterblich = true;
    const o = offenerPlatz(40), weg = { x: o.x + 800, z: o.z + 800 }, stellen = () => { l.x = weg.x; l.z = weg.z; l.ebene = 0; l.queue.length = 0; };
    stellen(); for (let i = 0; i < 10; i++) raum.schritt(0.05);
    const n = raum.gegner.trupp(raum.gegner.spieler('n'), 4, 0, false, false, 'n', { x: o.x, z: o.z }); assert.equal(n, 4);
    const t = raum.gegner.trupps.at(-1), Z = { x: o.x + 70, z: o.z }; t.reihe = true; t.ziel = Z;
    const glieder = () => [...raum.zombies.liste.values()].filter(z => z.trupp === t && !z.tot);
    let gut = 0, schritte = 0, geduckt = 0, start = null, weit = 0, aufgeloest = null;
    for (let i = 0; i < 20 * 25; i++) {
      t.ziel = Z; raum.schritt(0.05); stellen();   // befehl() würde das Ziel auf den fernen Spieler legen
      const g = t.glieder ?? []; if (g.length < 4 || i < 20 * 8) continue;   // erst formieren
      schritte++; start ??= Math.hypot(g[0].x - Z.x, g[0].z - Z.z); weit = start - Math.hypot(g[0].x - Z.x, g[0].z - Z.z);
      const ok = g.slice(1).every((z, k) => { const p = g[k], d = Math.hypot(p.x - z.x, p.z - z.z); return d > 0.4 && d < 1.3; });
      if (ok) gut++;
      if (g.every(z => z.anim !== ZA.gehen || !!z.geduckt === z.s.feuerT > 0)) geduckt++;
      if (schritte === 200) {   // Feindkontakt: Reihe aufgelöst
        assert.ok(t.reihe, 'Reihe besteht ohne Feindkontakt');
        t.gesehen = { id: a.sessionId, x: g[0].x, z: g[0].z, e: 0, t: raum.zombies.zeit }; t.ziel = Z; raum.schritt(0.05); aufgeloest = !t.reihe; break;
      }
    }
    assert.equal(schritte, 200, 'Trupp blieb zusammen');
    assert.ok(gut / schritte > 0.8, `meist dicht hintereinander: ${gut}/${schritte}`);
    assert.equal(geduckt, schritte, 'gebückt geht nur, wer unter Beschuss ist (11.12.)');
    assert.ok(weit > 8, 'kommt voran ' + weit.toFixed(1));
    assert.equal(aufgeloest, true, 'bei Kontakt aufgelöst');
    assert.equal(REIHE.abstand, 0.75);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('0.91.1 Soldaten werden nicht von sich selbst weggeschoben (beide Seiten nah am Spieler)', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; l.suUnsterblich = true;
    const o = offenerPlatz(40); l.x = o.x - 20; l.z = o.z; l.ebene = 0;
    const zs = raum.zombies, neu = (art, x) => Object.assign(zs.spawn(x, o.z, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0), { puppe: true, blick: 0, anim: ZA.stehen });
    const n = neu('g_s1', o.x), b = neu('b_s1', o.x + 6);
    for (let i = 0; i < 20; i++) { raum.schritt(0.05); l.x = o.x - 20; l.z = o.z; }
    assert.ok(raum.gegner.ziele(new Map()).size >= 2, 'Soldaten stehen in der Zielliste');
    for (const q of [n, b]) assert.ok(Math.hypot(q.x - (q === n ? o.x : o.x + 6), q.z - o.z) < 0.05, 'steht still ' + q.soldat);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
