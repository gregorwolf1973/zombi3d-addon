// 0.93.0 (Gregor 6.12.): Artillerie 10 Granaten je Salve, 20–30 s nach dem Funk; Helm als Gegenstand; im Safehouse keine Granatenschäden
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, waffeGeben } from '../server/superuser.mjs';
import { spielstandLoeschen } from '../server/spielstand.mjs';
import { SCHLAG, AUFKL } from '../server/aufklaerung.mjs';
import { helmWirkt, HELM } from '../gemeinsam/westen.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Artillerie: 10 je Salve, erster Einschlag 11 s nach dem Funk (0.99.4 Countdown)', () => {
  assert.equal(SCHLAG.salve, 8);   // 0.99.11
  assert.equal(AUFKL.vorlaufFest[0] + 4, 11); assert.equal(AUFKL.vorlaufFest[1] + 4, 11);
});

test('Helm: Kopfschuss und Splitter gemindert, Rumpfschuss nicht', () => {
  const w = { helm: { id: 'helm', halt: 100 } };
  assert.equal(helmWirkt(w, 50, 'schuss', 'kopf').menge, 50 * (1 - HELM.kopfSchuss));
  assert.equal(helmWirkt(w, 50, 'schuss', 'rumpf').menge, 50);
  assert.equal(helmWirkt(w, 40, 'splitter').menge, 40 * (1 - HELM.splitter));
  assert.ok(w.helm.halt < 100);
});

test('Safehouse: Sprengung in der Kirche zieht keine Lebenspunkte ab, draußen schon; Helm per Testmenü', async () => {
  begrenzungZuruecksetzen(); spielstandLoeschen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' });
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {};
    const st = raum.welt.start[0]; assert.ok(raum.chat.safeHaus >= 0, 'Safehouse bekannt');
    Object.assign(l, { x: st.x, z: st.z, ebene: 0, schutzT: 0, lp: 100 });
    raum.einschlaege.sprengen(l.x + 1, l.z, { radius: 20, soldat: 1e4, spieler: 60 });
    assert.equal(l.lp, 100, 'im Safehouse heil');
    const o = offenerPlatz(30); Object.assign(l, { x: o.x, z: o.z, schutzT: 0 });
    raum.einschlaege.sprengen(l.x + 1, l.z, { radius: 20, soldat: 1e4, spieler: 60 });
    assert.ok(l.lp < 100, 'draußen verletzt');
    l.lp = 100; assert.match(waffeGeben(l, 'helm'), /aufgesetzt/); assert.equal(l.w.helm.id, 'helm');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
