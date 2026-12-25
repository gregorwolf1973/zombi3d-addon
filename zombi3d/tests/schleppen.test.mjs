// Bergepanzer Büffel (22.12.): Schleppen (starre Stange, Kurve, zurück, Lösen, Zerstörung, liegengeblieben) und Vorrat/Netzkennungen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nachziehen, anordnen, heckPunkt, bugPunkt, SCHLEPP, TEIL } from '../gemeinsam/schleppen.mjs';
import { anhaengen, loesen, liegenbleiben, instandsetzen, schleppVor, schleppSchritt } from '../server/schleppen.mjs';
import { fahrSchritt, winkelDiff } from '../gemeinsam/fahren.mjs';
import { autosMitPosten, BUEFFEL_NR } from '../gemeinsam/postenpanzer.mjs';
import { FAHRZEUGE, ZIELARTEN, zielSeite, turmFliegt, mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { TRANSPORT_NR } from '../gemeinsam/lkwtransport.mjs';
import { MUNLKW_NR } from '../gemeinsam/munlkw.mjs';

const stange = (z, l) => Math.hypot(heckPunkt(z).x - bugPunkt(l).x, heckPunkt(z).z - bugPunkt(l).z);
const paar = () => { const zug = { art: 'bueffel', k: 0, x: 0, z: 0, w: 0, v: 0 }; return [zug, { art: 'leopard', k: 1, v: 0, ...anordnen(zug, 'leopard', 0) }]; };
const fahre = (zug, last, v, dreh, n) => { for (let i = 0; i < n; i++) { const ds = Math.abs(v) * 0.05; zug.w += dreh * 0.05; zug.x += Math.sin(zug.w) * v * 0.05; zug.z += Math.cos(zug.w) * v * 0.05; Object.assign(last, nachziehen(zug, last, ds, v < 0)); assert.ok(Math.abs(stange(zug, last) - SCHLEPP.stange) < 1e-6, 'Stange starr'); assert.ok(Math.abs(winkelDiff(zug.w, last.w)) <= SCHLEPP.knick + 1e-6, 'Knick begrenzt'); } };

test('Schleppen: Abstand bleibt starr, Last folgt in der Kurve', () => {
  const [zug, last] = paar();
  fahre(zug, last, 4, 0, 100); assert.ok(Math.abs(winkelDiff(zug.w, last.w)) < 1e-6, 'geradeaus hinterher');
  fahre(zug, last, 4, 0.35, 80); const k = winkelDiff(last.w, zug.w); assert.ok(k > 0.15 && k < 1.2, 'in der Kurve läuft die Last nach: ' + k);
  fahre(zug, last, 4, 0, 200); assert.ok(Math.abs(winkelDiff(zug.w, last.w)) < 0.05, 'danach wieder gerade');
  fahre(zug, last, 0, 0.8, 200);   // auf der Stelle drehen: begrenzt
});
test('Schleppen: beim Zurücksetzen knickt nichts weg', () => {
  const [zug, last] = paar();
  fahre(zug, last, 4, 0.3, 60); fahre(zug, last, -2, 0, 200);
  assert.ok(Math.abs(winkelDiff(zug.w, last.w)) < 0.05, 'richtet sich aus');
});
test('Anhängen, Lösen, Zerstörung, liegengeblieben', () => {
  const [zug, last] = paar(); zug.insassen = []; last.insassen = []; last.turm = 0; last.rohr = 0;
  const weit = { art: 'leopard', k: 2, x: 0, z: -60, w: 0 };
  assert.equal(anhaengen(zug, weit), false, 'zu weit weg');
  assert.equal(liegenbleiben(last), true); const vorher = { x: last.x, z: last.z, w: last.w };
  fahrSchritt(last, { g: 1, l: 1, b: 0, d: 0.1 }, {}, {}, null); assert.deepEqual({ x: last.x, z: last.z, w: last.w }, vorher, 'liegengeblieben: fährt und dreht nicht');
  assert.equal(anhaengen(zug, last), true); assert.ok(zug.teile & TEIL.STANGE); assert.equal(anhaengen(zug, last), false, 'nur einmal');
  assert.equal(loesen(zug), last); assert.ok(!(zug.teile & TEIL.STANGE) && !zug.schlepp && !last.gezogenVon);
  assert.equal(anhaengen(zug, last), true);
  const raum = { welt: { kollision: {} }, behaelter: null }, fahr = { raum, einst: {}, aktiv: new Set([zug, last]), wirkung() {}, meldeAlle() {} };
  schleppVor(fahr); schleppSchritt(fahr, 0.05); assert.equal(zug.schlepp, last);
  last.platt = true; schleppSchritt(fahr, 0.05); assert.ok(!zug.schlepp && !last.gezogenVon, 'Last zerstört: löst sich');
  last.platt = false; assert.equal(anhaengen(zug, last), true); zug.platt = true; schleppSchritt(fahr, 0.05); assert.ok(!zug.schlepp && !last.gezogenVon, 'Zug zerstört: löst sich');
  assert.equal(instandsetzen(last), true); assert.equal(last.liegt, false);
});
test('Büffel: hinten am Vorrat, frühere Netzkennungen unverändert, nie als Ziel', () => {
  const l = autosMitPosten([], { posten: [], kisten: [] }), i = l.findIndex(a => a.art === 'bueffel');
  assert.ok(i > l.findIndex(a => a.nr === TRANSPORT_NR), 'nach dem Transport-Unimog');
  assert.ok(l.slice(i).every(a => a.art === 'bueffel' || a.nr === MUNLKW_NR), 'ganz am Ende, danach nur noch der Munitions-Lkw (25.12.)');
  assert.deepEqual(l.filter(a => a.art === 'bueffel' && !a.wrack).map(a => a.nr), [BUEFFEL_NR, BUEFFEL_NR + 1]);
  assert.equal(l.filter(a => a.nr === BUEFFEL_NR).length, 1);
  assert.ok(!ZIELARTEN.includes('bueffel') && !FAHRZEUGE.bueffel.ziel); assert.equal(zielSeite('bueffel'), 'bw'); assert.equal(turmFliegt('bueffel'), false);
  assert.ok(mitMassen([{ art: 'bueffel', x: 0, z: 0, w: 0 }])[0].kl);
});

// ---------- gegen den echten Server: aufstellen, zurücksetzen (kuppelt selbst an), schleppen, lösen, Vorrat ----------
test('Server: Testaufbau, Ankuppeln beim Zurücksetzen, Schleppfahrt ≤ 15 km/h, Netzfelder, zurück in den Vorrat', { timeout: 90000 }, async () => {
  const { starte } = await import('../server/index.mjs'), { Client } = await import('@colyseus/sdk'), { matchMaker } = await import('@colyseus/core');
  const { freierPort, bis, warte } = await import('./hilfe.mjs'), { testBefehl } = await import('../server/schleppen.mjs');
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), r = await c.create('zombi3d', { name: 'Schlepper' }); r.onMessage('*', () => {});
    assert.ok(await bis(() => r.state?.spieler?.has(r.sessionId)));
    const sr = matchMaker.getLocalRoomById(r.roomId), l = sr.lauf.get(r.sessionId); sr.gegner.t = 1e9; sr.zombies.nachschubAn = false; l.schutzT = 999; l.suUnsterblich = true;
    assert.equal(testBefehl(sr, l, 'aufstellen'), null);
    const zug = [...sr.fahr.aktiv].find(f => f.art === 'bueffel'), leo = [...sr.fahr.aktiv].find(f => f.art === 'leopard' && f.liegt);
    assert.ok(zug && leo && !zug.schlepp);
    const p = sr.fahr.platzNeben(zug); l.x = p.x; l.z = p.z; r.send('einsteigen', zug.k); assert.ok(await bis(() => l.fz === zug.k), 'eingestiegen');
    let n = 1; const gas = async (g, lenk, mal, ende) => { for (let i = 0; i < mal && !ende?.(); i++) { r.send('f', [n++, g, lenk, 0, 0.05, 7, 0]); await warte(50); } };
    await gas(-1, 0, 120, () => zug.schlepp); r.send('f', [n++, 0, 0, 1, 0.1, 7, 0]); await warte(300);
    assert.equal(zug.schlepp, leo, 'selbst angekuppelt');
    const start = { x: leo.x, z: leo.z }; let vmax = 0, fehler = 0;
    const mess = setInterval(() => { vmax = Math.max(vmax, Math.abs(zug.v)); if (zug.schlepp) fehler = Math.max(fehler, Math.abs(stange(zug, leo) - SCHLEPP.stange)); }, 20);
    await gas(1, 0, 120); clearInterval(mess);
    assert.ok(Math.hypot(leo.x - start.x, leo.z - start.z) > 5, 'die Last kommt mit: ' + Math.hypot(leo.x - start.x, leo.z - start.z).toFixed(1));
    assert.ok(vmax <= SCHLEPP.vmax + 1e-6 && vmax > 2, 'höchstens 15 km/h: ' + (vmax * 3.6).toFixed(1)); assert.ok(fehler < 1e-6, 'Stange starr');
    assert.ok(await bis(() => r.state.fahrzeuge.get(String(leo.k))?.zug === zug.k + 1), 'Netzfeld zug');
    assert.ok(r.state.fahrzeuge.get(String(leo.k)).teile & TEIL.LIEGT); assert.ok(r.state.fahrzeuge.get(String(zug.k)).teile & TEIL.STANGE);
    r.send('fzs', 'schild'); r.send('fzs', 'kran'); assert.ok(await bis(() => (zug.teile & (TEIL.SCHILD | TEIL.KRAN)) === (TEIL.SCHILD | TEIL.KRAN)));
    r.send('fzs', 'schlepp'); assert.ok(await bis(() => !zug.schlepp), 'gelöst');
    sr.drohnen.neuStart(); assert.ok(zug.x > 1e5 && !zug.schema && !zug.teile, 'Büffel wieder im Vorrat'); assert.equal(l.fz, null);
  } finally { await server.gracefullyShutdown(false).catch(() => {}); }
});
