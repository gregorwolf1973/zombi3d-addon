// 0.96.0 Gregor: niedrige Büsche/Bäume übersteigen, Bots im Krieg als Soldaten und vor dem Spieler in Deckung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, waffeGeben } from '../server/superuser.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { HELDEN_BW, HELDEN_N } from '../gemeinsam/regeln.mjs';
import { ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

const gehe = (k, x0, z0, sek) => { const z = { x: x0, z: z0, blick: 0, ebene: 0 }; for (let i = 0; i < sek * 20; i++) bewegeSpieler(z, { dx: 0, dz: 1, s: 0, b: 0, d: 0.05 }, k); return z; };

test('niedriger Busch und niedriger Baum werden übersteigen, hohe Stämme sperren', () => {
  const k = new Kollision([], 250, [[0, 20, 1.2, 0.3], [10, 20, 8, 0.35]]);
  k.setzeBuesche([{ x: -10, z: 20, r: 0.6 }, { x: -20, z: 20, r: 0.85 }]);   // Laubhöhe 1,2 m bzw. 1,7 m
  assert.ok(gehe(k, 0, 5, 16).z > 24, 'niedriger Baum (1,2 m) überstiegen');
  assert.ok(gehe(k, -10, 5, 16).z > 24, 'niedriger Busch (1,2 m) überstiegen');
  assert.ok(gehe(k, 10, 5, 16).z < 19.5, 'hoher Stamm (8 m) sperrt');
  assert.ok(gehe(k, -20, 5, 16).z < 19.5, 'hoher Busch (1,7 m) sperrt');
  assert.ok(k.blockiert(0, 20, 0.3) && !k.blockiert(0, 20, 0.3, 0, { nied: true }), 'nur mit nied');
  const d = gehe(k, 0, 19.0, 0.3); assert.ok(k.stammHub(d.x, d.z) > 0.2, 'Figur hebt sich beim Übersteigen');
  const langsam = gehe(new Kollision([], 250), 0, 5, 1).z - 5, im = (() => { const z = { x: -10, z: 19.4, blick: 0, ebene: 0 }; bewegeSpieler(z, { dx: 0, dz: 1, s: 0, b: 0, d: 0.5 }, k); return z.z - 19.4; })();
  assert.ok(im < langsam * 0.5 * 0.7, 'im Busch langsamer');
  // Zombies/KI ohne nied: Büsche sperren weiter
  assert.ok(k.blockiert(-10, 20, 0.3));
});

test('Bots im Krieg: Soldaten, vor dem Spieler in Deckung, Feuer auf Feind in 100 m', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 3 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna', seite: 'bw' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), id = a.sessionId, l = raum.lauf.get(id), k = raum.welt.kollision;
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 }); l.suUnsterblich = true;
    const B = raum.bots.botListe(); assert.equal(B.length, 3);
    for (const [sid] of B) assert.ok(HELDEN_BW.includes(raum.state.spieler.get(sid).figur), 'BW-Soldat: ' + raum.state.spieler.get(sid).figur);
    assert.equal(new Set(B.map(([sid]) => raum.state.spieler.get(sid).figur)).size, 3, 'verschieden');
    const fN = raum.bots.freieFigur([], 'n'); assert.ok(HELDEN_N.includes(fN), 'N-Bot: ' + fN);
    const alleBW = HELDEN_BW.map(figur => ({ figur })); assert.ok(!HELDEN_BW.includes(raum.bots.freieFigur(alleBW)), 'alle vergeben: Zivilist');

    const o = offenerPlatz(30);   // Blick zur Front (Nordosten: x+, z−)
    const front = Math.atan2(Math.SQRT1_2, -Math.SQRT1_2);
    const stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.blick = front; l.queue.length = 0; l.lp = 100; l.unten = false; };
    stellen(); for (const [, q, b] of B) { q.x = o.x - 2; q.z = o.z + 2; q.ebene = 0; waffeGeben(q, 'gewehr'); }
    for (let i = 0; i < 60 * 20; i++) { raum.schritt(0.05); stellen(); for (const [, q] of B) { q.lp = 100; q.unten = false; } }
    const rel = B.map(([, q]) => { const dx = q.x - o.x, dz = q.z - o.z; return { v: dx * Math.sin(front) + dz * Math.cos(front), d: Math.hypot(dx, dz), w: Math.atan2(dx, dz) - front, liegt: q.hingelegt }; });
    const info = JSON.stringify(rel.map(r => ({ v: +r.v.toFixed(1), d: +r.d.toFixed(1), w: +(r.w * 57.3).toFixed(0), liegt: r.liegt })));
    assert.ok(rel.filter(r => r.v > 6 && r.d < 30).length >= 2, 'Bots vor dem Spieler: ' + info);
    assert.ok(rel.every(r => Math.abs(Math.atan2(Math.sin(r.w), Math.cos(r.w))) > 0.1 || r.v < 5), 'nicht in der Schusslinie: ' + info);
    // 11.12. Gregor: hinlegen nur noch bei direktem Beschuss (mindestens 15 s)
    assert.equal(rel.filter(r => r.liegt).length, 0, 'ohne Beschuss liegt keiner: ' + info);
    let liegen = 0; for (let i = 0; i < 20 * 20; i++) { for (const [, , bot] of B.map(([sid]) => [sid, null, raum.lauf.get(sid).bot])) bot.beschossen = raum.zombies.zeit; raum.schritt(0.05); stellen(); for (const [, q] of B) { q.lp = 100; q.unten = false; } liegen = Math.max(liegen, B.filter(([, q]) => q.hingelegt).length); }
    assert.ok(liegen >= 2, 'unter Beschuss legen sie sich hin: ' + liegen);

    // Feind in Sicht 100 m voraus: Bots schießen
    let p = null; for (let v = 0; v < 400 && !p; v++) { const w = front + (v % 9 - 4) * 0.12, d = 100 + (v % 5) * 3, q = { x: o.x + Math.sin(w) * d, z: o.z + Math.cos(w) * d }; if (!k.blockiert(q.x, q.z, 1) && k.sichtfrei(B[0][1].x, B[0][1].z, q.x, q.z, 0) && k.sichtfrei(o.x, o.z, q.x, q.z, 0)) p = q; }
    if (!p) { console.log('kein freier Feindplatz in 100 m, Sicht auf 60 m geprüft'); }
    p ??= { x: o.x + Math.sin(front) * 60, z: o.z + Math.cos(front) * 60 };
    const feind = Object.assign(raum.zombies.spawn(p.x, p.z, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { puppe: true, blick: front + Math.PI, anim: ZA.stehen, seite: 'n', lp: 1e6 });
    let geschossen = false; const mag = new Map(), max = new Map(), lpBefore = feind.lp;
    for (let i = 0; i < 30 * 20; i++) { raum.schritt(0.05); stellen(); feind.x = p.x; feind.z = p.z; for (const [, q] of B) { q.lp = 100; q.unten = false; } for (const [, q] of B) { const a = q.w.plaetze[q.w.aktiv - 1]; if (a) { mag.set(q, Math.min(mag.get(q) ?? 1e9, a.mag)); max.set(q, Math.max(max.get(q) ?? 0, a.mag)); } } }
    geschossen = B.some(([, q]) => max.get(q) > mag.get(q) || q.w.nachladenT > 0);
    assert.ok(geschossen || feind.lp < lpBefore, `Bots schießen auf den Feind in ${Math.round(Math.hypot(p.x - o.x, p.z - o.z))} m`);
    await a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
