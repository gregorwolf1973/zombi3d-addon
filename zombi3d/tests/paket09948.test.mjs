// 0.99.48: große Montagehalle (DEBY_LOD2_4534261, 6016 m²) – innen 20 m hoch, außen die echte Gebäudehöhe; Galerie auf 6 m, keine Fenster, Stützen,
// Lichtbänder, zwei Kranbrücken; Schüsse reichen innen bis unters Dach; Schnitt: Außenhaut und Innenraum getrennt (uY / uYi)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { imHof } from '../gemeinsam/grosshalle.mjs';
import { GH } from '../server/grosshallen.mjs';
import { freierPort, bis } from './hilfe.mjs';

const C = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/');

test('Montagehalle: innen höher als außen, ohne Fenster, Stützen sperren, Galerie auf 6 m, Schuss bis unters Hallendach', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), inn = raum.welt.innen, k = raum.welt.kollision;
    const h = inn.haeuser.find(q => q.plan.gross === 'werkstatt'), p = h?.plan; assert.ok(p, 'Werkstatthalle da');
    assert.ok(p.raumH === 20 && p.huelleH < 12 && p.ebH === 6, `raumH ${p.raumH}, Außenhaut ${p.huelleH}, Galerie ${p.ebH}`);
    assert.ok(p.waende.filter(w => w.aus).every(w => w.h === 20 && !w.oe.some(o => o[4] === 'fenster')), 'Außenwände 20 m, keine Fenster');
    assert.equal(p.fenster.length, 0);
    assert.ok(p.treppe.L >= 10 && p.treppe.h === 6, 'lange Treppe');
    assert.ok(p.stuetzen.length >= 12, 'Stützen: ' + p.stuetzen.length); assert.ok(p.oberlicht.length >= 8, 'Lichtbänder: ' + p.oberlicht.length);
    assert.ok(p.kran.t2 !== undefined && p.kran.seil > 4, 'zwei Kranbrücken, langes Seil');
    const st = p.stuetzen[0]; assert.ok(k.blockiert(st[0], st[1], 0.3, 0) && k.blockiert(st[0], st[1], 0.3, 1), 'Stütze sperrt unten und oben');
    assert.ok(p.moebel.filter(m => m.art !== 'feuerloescher').every(m => p.stuetzen.every(q => Math.hypot(q[0] - m.x, q[1] - m.z) >= 1.4)), 'keine Möbel in den Stützen');
    // Schuss quer durch den Lichthof in 15 m Höhe: kein „Dach“ der echten Gebäudehöhe im Weg
    const hof = p.galerie.hof, mx = hof.reduce((q, v) => q + v[0], 0) / 4, mz = hof.reduce((q, v) => q + v[1], 0) / 4, y = p.yf + 15;
    assert.ok(imHof(p, mx, mz)); assert.equal(inn.strahlHoch(mx - 3, mz - 3, mx + 3, mz + 3, y, y), 1, 'frei im Hallenraum');
    const raus = [hof[0][0] + (hof[0][0] - mx) * 2, hof[0][1] + (hof[0][1] - mz) * 2]; assert.ok(inn.strahlHoch(mx, mz, raus[0], raus[1], y, y) < 1, 'Außenwand hält bis 20 m');
    // Besatzung höchstens 16 (dazu je Runde einer)
    assert.equal(GH.mann[1], 16);
    // Client: Innenraum-Materialien schneiden an uYi, die Außenhaut an uY; draußen kappt die Halle an ihrer Außenhaut
    const sn = fs.readFileSync(C + 'innenschnitt.mjs', 'utf8'), ih = fs.readFileSync(C + 'innenhaus.mjs', 'utf8');
    assert.match(sn, /\(innen \? 'uYi' : 'uY'\)/); assert.match(sn, /if \(kappe\) \{ schnitt\.uY\.value = 1e5; schnitt\.uYi\.value = plan\.yf \+ plan\.huelleH; \}/);
    assert.match(ih, /schnittSetzen\(this\.kappe >= 0 \? this\.innen\.haeuser\[this\.kappe\]\.plan : null, 0, true\)/);
    for (const f of ['innenmodelle.mjs', 'geheimklient.mjs']) assert.match(fs.readFileSync(C + f, 'utf8'), /false, null, true\)/, f);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
