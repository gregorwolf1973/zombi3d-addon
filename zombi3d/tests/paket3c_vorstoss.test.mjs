// Paket 3c: Puma im Vorstoß (BW_ARTEN, Bordwaffe, beweglich) und Trefferzonen der Aufgesessenen (Fuß = Deck − Sitztiefe, gemeinsam/vorruecken.mjs sitzFuss)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { BORD } from '../server/kolonne.mjs';
import { zielTreffer } from '../gemeinsam/schuss.mjs';
import { sitzFuss, deckHoehe } from '../gemeinsam/vorruecken.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Aufgesessene: Trefferzonen sitzen auf dem Deck, nicht am Boden', () => {
  const z = { id: 5, typ: 0, deck: deckHoehe('t80') }, hoch = sitzFuss(z);
  assert.ok(hoch > 0.5 && hoch < deckHoehe('t80'), String(hoch));
  assert.equal(sitzFuss({ id: 5, typ: 0, deck: 0 }), 0);
  const ziel = { x: 0, z: 0, y: hoch, typ: 0, anim: 0, merkmal: 0, groesse: 1.8 };
  // waagerechter Schuss auf Kopfhöhe der Sitzenden (Deck + ~0,8 m) trifft; derselbe Schuss auf Bodenhöhe 1,6 m (alter Kopf) geht darüber nicht mehr vorbei – er trifft nur, wenn er sitzt
  assert.ok(zielTreffer([0, hoch + 0.8, -10], [0, 0, 1], ziel, 0, 20), 'Kopfhöhe sitzend');
  assert.equal(zielTreffer([0, 0.3, -10], [0, 0, 1], ziel, 0, 20), null, 'Strahl am Boden geht darunter durch');
});

test('Puma: Bordwaffe vorhanden und im Vorstoß der BW wählbar', async () => {
  assert.equal(BORD.puma.waffe, 'mk');
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), f = raum.gegner.front, k = raum.welt.kollision, V = raum.vorruecken;
    raum.takten = () => {}; raum.gegner.t = 1e9;
    const netz = fahrNetz(raum.welt), p = netz.knoten.find(q => !q.zufahrt && jenseits(f, q) < -60 && jenseits(f, q) > -160 && !k.blockiert(q.x + 6, q.z, 1.5)) ?? netz.knoten[0];
    l.x = p.x + 6; l.z = p.z; l.ebene = 0;
    V.rnd = () => 0.99;   // Mischung: [leopard, marder, puma].sort(() => rnd() - 0.5) behält die Reihenfolge nicht zwingend – darum mehrere Versuche mit wechselnden Zufallswerten
    const gesehen = new Set(); let n = 0;
    for (let i = 0; i < 40 && !gesehen.has('puma'); i++) { V.rnd = () => (n = (n * 7 + 3) % 10) / 10; V.neuStart(); raum.kolonnen.neuStart(); const v = V.starten('bw', l); if (v) gesehen.add(v.fz.art); }
    assert.ok(gesehen.has('puma'), [...gesehen].join());
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
