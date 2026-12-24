// 0.98.2 Angriff: Halt der Kolonnen nur 4–7 s, Infanterie begleitet BW-Gegenstoß und N-Großangriff, Fahrzeuge fahren im Client weiter, wenn Zustände zu spät kommen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { KOLONNE } from '../server/kolonne.mjs';
import { VOR } from '../server/vorruecken.mjs';
import { FahrNetz } from '../client/fahrnetz.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Client: Fahrzeug fährt bei verspäteten Zuständen bis 0,5 s weiter statt stehenzubleiben', () => {
  let jetzt = 1000;
  const fn = new FahrNetz({ ereignis: {}, versatz: 0 }, null, null, [], () => jetzt);
  const s = (t, z) => ({ t, x: 0, z, w: 0, v: 5, lenk: 0, turm: 0, rohr: 0 });
  fn.fz.set(0, { k: 0, art: 't80', puffer: [s(1000, 0), s(1050, 0.25)], flags: 0, insassen: [] });
  jetzt = 1050 + 130; assert.ok(Math.abs(fn.alle()[0].z - 0.25) < 1e-6, 'pünktlich: letzter Zustand');
  jetzt = 1050 + 130 + 300; const z3 = fn.alle()[0].z; assert.ok(z3 > 1.5 && z3 < 2.0, 'nach 300 ms Verspätung weitergefahren: ' + z3);
  jetzt = 1050 + 130 + 5000; const zmax = fn.alle()[0].z; assert.ok(zmax < 3.0, 'Extrapolation ist auf 0,5 s begrenzt: ' + zmax);
  fn.fz.get(0).puffer = [{ ...s(1000, 0), v: 0 }, { ...s(1050, 0), v: 0 }]; jetzt = 2000; assert.equal(fn.alle()[0].z, 0, 'stehendes Fahrzeug bleibt stehen');
});

test('Kolonne wartet nach dem Halt 4–7 s, Gegenstoß und Großangriff mit Infanterie', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), f = raum.gegner.front, k = raum.welt.kollision, V = raum.vorruecken, G = raum.grossangriff;
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, vorruecken: true }); l.suUnsterblich = true;
    const netz = fahrNetz(raum.welt), platz = netz.knoten.find(q => !q.zufahrt && jenseits(f, q) < -60 && jenseits(f, q) > -160 && !k.blockiert(q.x + 6, q.z, 1.5)) ?? netz.knoten[0];
    const o = { x: platz.x + 6, z: platz.z }, stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; };
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stellen(); if (bisDa?.()) return true; } return false; };
    const neu = () => { V.neuStart(); raum.kolonnen.neuStart(); for (const z of [...raum.zombies.liste.values()]) raum.zombies.liste.delete(z.id); };
    stellen(); takt(0.5);
    assert.deepEqual(KOLONNE.ruhe, [4, 7]);

    // 1. Halt ohne Feindkontakt: höchstens 4–7 s
    raum.kolonnen.feinde = () => [];
    const zeiten = [];
    for (let i = 0; i < 3; i++) {
      neu(); const K = raum.kolonnen.starten('n', l, [250, 550], ['t80']); assert.ok(K, 'Kolonne');
      K.phase = 'kampf'; K.v = 0; K.ruhe = 0; K.ruheS = undefined; let t = 0;
      for (; t < 20 && K.phase === 'kampf'; t += 0.05) { raum.schritt(0.05); l.lp = 100; stellen(); }
      zeiten.push(t); assert.ok(t >= 3.9 && t <= 7.3, `Halt ${t.toFixed(2)} s`);
    }
    assert.ok(new Set(zeiten.map(t => t.toFixed(1))).size > 1, 'zufällig: ' + zeiten);
    delete raum.kolonnen.feinde;   // wieder die echte Methode (Prototyp)

    // 2. Gegenstoß: Infanterie begleitet den Leopard
    neu(); G.gegenListe.length = 0; const g = G.gegenstoss({ q: 0, auf: o }); assert.ok(g?.K, 'Gegenstoß'); assert.ok(g.m >= 6, 'Infanterie: ' + g.m);
    assert.equal(G.gegenListe.length, 1, '0.99.40 erst im Marder'); assert.ok(!V.liste.some(v => v.seite === 'bw'), 'noch niemand zu Fuß');
    G.absitzen(G.gegenListe.pop(), false);   // abgesessen: im Einzelfile hinter dem Leopard
    const vB = V.liste.find(v => v.seite === 'bw'); assert.ok(vB && vB.trupps.length === 2, 'Infanterie an den Leopard gebunden');
    const leo = g.K.glieder[0]; assert.equal(leo.art, 'leopard');
    const mit = V.mitglieder(vB); assert.ok(mit.every(z => Math.hypot(z.x - leo.x, z.z - leo.z) < 40), 'Infanterie beim Panzer');
    for (const z of mit) z.lp = z.lpMax = 1e6;
    takt(40, () => Math.hypot(leo.x - o.x, leo.z - o.z) < 150);
    // 0.99.153 Paket G (11.12.): in bebautem Gebiet gehen je Kampffahrzeug höchstens VOR.vornMax Mann VOR dem Panzer, der Rest dahinter; im offenen Gelände alle dahinter
    const alle = vB.trupps.flatMap(q => q.glieder.filter(m => !m.tot)), kfz = V.kampfFahrzeuge(vB), fzVon = z => kfz[alle.indexOf(z) % kfz.length];
    const vorne = z => { const fz = fzVon(z); return (z.x - fz.x) * Math.sin(fz.w) + (z.z - fz.z) * Math.cos(fz.w) > 0; };
    for (const fz of kfz) assert.ok(mit.filter(z => z.s.vorn && fzVon(z) === fz).length <= VOR.vornMax, 'höchstens ' + VOR.vornMax + ' vor ' + fz.art);
    if (!vB.voraus) assert.ok(mit.every(z => !z.s.vorn), 'offenes Gelände: keiner nach vorn');
    const richtig = mit.filter(z => vorne(z) === !!z.s.vorn).length;
    assert.ok(richtig >= mit.length * 0.6, `Infanterie auf ihrer Seite des Panzers ${richtig}/${mit.length} (bebaut: ${vB.voraus})`);
    assert.ok(mit.filter(z => Math.hypot(z.x - leo.x, z.z - leo.z) < 75).length >= mit.length * 0.6, 'bleibt beim Panzer');   // 0.99.40 der Panzer bremst erst ab 30 m Rückstand (VOR.warte)

    // 3. Großangriff N: auf dem T-90 sitzt zusätzlich Infanterie (mit Zufall: erzwingen)
    neu(); const echt = V.rnd; V.rnd = () => 0.9;
    const n = G.starten(l); assert.ok(n >= 1); const vN = V.liste.filter(v => v.seite === 'n'); V.rnd = echt;
    assert.ok(vN.length >= 1 && vN.some(v => v.reiter.length >= 3), 'Aufgesessene am T-90: ' + vN.map(v => v.reiter.length));
    // aus: Einstellung vorruecken=false → keine Bindung
    neu(); raum.einst.truppen.vorruecken = false; G.lauf = null; G.starten(l); assert.equal(V.liste.length, 0, 'Einstellung aus: nichts gebunden');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
