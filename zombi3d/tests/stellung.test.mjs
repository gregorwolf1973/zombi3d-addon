// 0.75.0 Hausbesatzung jenseits der Linie: Häuser werden besetzt, die Soldaten stehen hinter Fenstern (gern im Obergeschoss), sehen und treffen durchs Fenster,
// wechseln nach Feuerstößen das Fenster und lassen sich durchs Fenster treffen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Server: Häuser besetzt, Feuer durchs Fenster, Wechselstellung', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } }), url = `http://127.0.0.1:${port}`;
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' } });
    const c = new Client(url), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), welt = raum.welt;
    Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 5, jeHaus: 3, linie: 90 });
    l.schutzT = 9999; l.lp = 100;
    raum.gegner.besatzT = 0;
    assert.ok(await bis(() => raum.gegner.soldaten().filter(z => z.stellung).length >= 6, 8000), 'Häuser besetzt: ' + raum.gegner.soldaten().length);
    assert.ok(await bis(() => raum.gegner.soldaten().some(z => z.stellung && z.ebene === 1), 25000), 'auch im Obergeschoss');
    const sold = raum.gegner.soldaten().filter(z => z.stellung), f = raum.gegner.front;
    assert.ok(sold.every(z => welt.innen.hausAn(z.x, z.z) >= 0), 'alle im Haus');
    assert.ok(sold.every(z => jenseits(f, z) > 0), 'jenseits der Linie');
    assert.ok(sold.filter(z => z.trupp === sold[0].trupp).length >= 2);
    // Spieler vor ein Fenster eines Postens stellen: die Besatzung sieht ihn und schießt
    const z = sold.find(q => q.ebene === 1) ?? sold[0], p = z.stellung.posten[0];
    const nx = p.fx - p.x, nz = p.fz - p.z, nl = Math.hypot(nx, nz);
    let stand = null; for (let d = 14; d <= 40 && !stand; d += 2) { const x = p.fx + nx / nl * d, zz = p.fz + nz / nl * d; if (!welt.kollision.blockiert(x, zz, 0.5) && welt.innen.hausAn(x, zz) < 0) stand = { x, z: zz }; }
    assert.ok(stand, 'Platz vor dem Fenster');
    for (const q of sold) if (q.trupp !== z.trupp) raum.zombies.liste.delete(q.id);
    l.x = stand.x; l.z = stand.z; l.ebene = 0; l.queue.length = 0;
    const gs = []; a.onMessage('gs', m => gs.push(...m));
    assert.ok(await bis(() => gs.some(g => String(g[0]) === z.id) || gs.length > 3, 15000), 'Besatzung schießt aus dem Fenster: ' + JSON.stringify([z.ziel, z.s.sieht, z.anim, Math.hypot(z.x - p.x, z.z - p.z)]));
    // Wechselstellung nach ein paar Feuerstößen
    const i0 = z.stellung.i;
    assert.ok(await bis(() => z.stellung.i !== i0, 25000), 'wechselt das Fenster');
    // Spieler trifft durchs Fenster (Strahl vom Platz auf den Soldaten am Posten)
    z.x = p.x; z.z = p.z; z.anim = 0; z.geduckt = false; z.hingelegt = false;
    const gy = welt.gelaende.hoeheAn(z.x, z.z, z.ebene), o = [stand.x, welt.gelaende.hoeheAn(stand.x, stand.z) + 1.6, stand.z], ziel = [z.x, gy + 1.3, z.z];
    const dv = ziel.map((v, i) => v - o[i]), dl = Math.hypot(...dv), d = dv.map(v => v / dl);
    const r = schiesse({ o, d, auge: o, reichweite: dl + 2, ziele: [{ id: z.id, x: z.x, z: z.z, e: z.ebene, typ: z.typ, anim: z.anim }], kollision: welt.kollision, gelaende: welt.gelaende, ebene: 0 });
    assert.equal(r.art, 'zombie', 'Treffer durchs Fenster: ' + r.art);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
