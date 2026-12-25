// 21.12. Granatwerfer GL40: Werte, Bogenbahn (75 m/s), Blindgänger unter 14 m, Splitterwirkung um den Aufschlag, nur für Spieler
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, waffeGeben } from '../server/superuser.mjs';
import { schiessen } from '../server/schiessen.mjs';
import { LAGER, STUETZ_LAGER } from '../server/kriegswaffen.mjs';
import { werferArt, beuteWunsch } from '../server/botbeute.mjs';
import { WAFFEN, WAFFEN_ID, MUNITIONSARTEN, waffenPlatz, SCHUSS_AUGEN } from '../gemeinsam/waffen.mjs';
import { GEGENSTAENDE, WAFFEN_ID_ERWEITERT, munitionsItem } from '../gemeinsam/gegenstaende.mjs';
import { bogenBahn, SCHWERKRAFT } from '../gemeinsam/ballistik.mjs';
import { startDinge, startAngebot } from '../gemeinsam/startausruestung.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

async function spiel(f) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, superuser_passwort: 'richtig-geheim' } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna', testzugang: 'richtig-geheim' }), post = []; a.onMessage('*', (t, m) => post.push([t, m]));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {};
    const o = offenerPlatz(30); Object.assign(l, { x: o.x, z: o.z, ebene: 0, schutzT: 0 });
    const lauf = s2 => { for (let t = 0; t < s2; t += 0.05) raum.schritt(0.05); };
    await f({ raum, l, a, o, post, lauf, id: a.sessionId });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}

test('GL40: Werte, Waffen-ID nur am Ende, Munition, Platz der Pistole, Bots lassen ihn liegen', () => {
  const w = WAFFEN.gl40, R = w.rakete;
  assert.equal(WAFFEN_ID[13], 'gl40'); assert.equal(WAFFEN_ID_ERWEITERT[13], 'gl40'); assert.deepEqual(WAFFEN_ID.slice(14, 16), ['mg5', 'g28']); assert.deepEqual(WAFFEN_ID_ERWEITERT, WAFFEN_ID);   // 21.12. MG5 dahinter
  assert.deepEqual(WAFFEN_ID.slice(0, 13), ['faust', 'pistole', 'gewehr', 'schrot', 'messer', 'schlaeger', 'armbrust', 'ak', 'pkm', 'mg3', 'scharf', 'rpg7', 'panzerfaust'], 'alte IDs bleiben');
  assert.equal(w.magazin, 1); assert.equal(w.nachlade, 3); assert.equal(R.tempo, 75); assert.equal(R.scharf, 14); assert.equal(R.radius, 5);
  assert.ok(MUNITIONSARTEN.includes('gl40') && munitionsItem('gl40') === 'mun_gl40' && GEGENSTAENDE.mun_gl40.art === 'gl40' && GEGENSTAENDE.gl40.typ === 'waffe');
  assert.equal(waffenPlatz('gl40'), 0);
  assert.ok(!werferArt('gl40') && werferArt('panzerfaust'));
  assert.equal(beuteWunsch({ einst: { spielart: 'gefecht' } }, { inv: { zaehle: () => 0 }, w: {} }, 'gl40', () => 1), 0, 'Bots nehmen ihn nicht');
  assert.ok(LAGER.some(([id]) => id === 'gl40') && LAGER.some(([id]) => id === 'mun_gl40') && STUETZ_LAGER.some(([id]) => id === 'gl40'));
  assert.ok(startAngebot('bw').some(e => e.id === 'gl40') && !startAngebot('n').some(e => e.id === 'gl40'));
  const d = startDinge(['gewehr', 'gl40']); assert.deepEqual(d.find(x => x.id === 'gl40'), { id: 'gl40', n: 1, mag: 1 }); assert.deepEqual(d.find(x => x.id === 'mun_gl40'), { id: 'mun_gl40', n: 5 }, '1 im Rohr + 5 = 6 Granaten');
});

test('GL40: Bogenbahn über ebenem Boden – 22° Erhöhung ≈ 400 m, 45° ≈ Höchstweite', () => {
  const flach = (a, r, l) => { const e = a[1] + r[1] * l; return e <= 0 ? { punkt: [a[0] + r[0] * (a[1] / (a[1] - e)) * l, 0, a[2] + r[2] * (a[1] / (a[1] - e)) * l], art: 'boden', id: null } : { punkt: [a[0] + r[0] * l, e, a[2] + r[2] * l], art: 'luft', id: null }; };
  const weit = (grad, v = 75) => { const w = grad * Math.PI / 180, b = bogenBahn({ m: [0, 0.01, 0], d: [Math.cos(w), Math.sin(w), 0], tempo: v, weit: WAFFEN.gl40.reichweite, bahn: flach, schritt: 2 }); return { art: b.art, x: b.punkt[0], t: b.s / v }; };
  const a = weit(22.1); assert.equal(a.art, 'boden'); assert.ok(Math.abs(a.x - 400) < 12, 'Weite ' + a.x); assert.ok(a.t > 5 && a.t < 6.5, 'Flugzeit ' + a.t);
  const b = weit(45); assert.equal(b.art, 'boden'); assert.ok(Math.abs(b.x - 75 * 75 / SCHWERKRAFT) < 12, 'Höchstweite ' + b.x);
  assert.ok(weit(10).x < a.x && weit(30).x > a.x, 'steiler = weiter bis 45°');
});

// freie Richtung, in der der flache Schuss auf dem Boden aufschlägt (Gebäude/Bäume ausgelassen)
const schuss = (raum, l, id, hoch) => {
  for (let k = 0; k < 16; k++) {
    const w = k * Math.PI / 8, d = [Math.sin(w) * Math.cos(hoch), Math.sin(hoch), Math.cos(w) * Math.cos(hoch)], y = raum.welt.gelaende.hoeheAn(l.x, l.z) + SCHUSS_AUGEN;
    raum.kriegswaffen.raketen.length = 0; waffeGeben(l, 'gl40'); l.w.aktiv = 1; l.w.feuerT = 0; l.w.nachladenT = 0; l.w.plaetze[0].mag = 1;
    const e = schiessen(raum, id, [l.x, y, l.z, ...d, 1], () => 0.5); if (!e) continue;
    const g = raum.kriegswaffen.raketen.at(-1); if (g?.b.art === 'boden') return g;
  }
  return null;
};

test('GL40: Aufschlag nach über 14 m zündet mit Splitterwirkung im Radius, Blindgänger darunter nicht', () => spiel(async ({ raum, l, post, lauf, id }) => {
  raum.kriegswaffen.lagerT = 1e9; waffeGeben(l, 'gl40'); l.suUnsterblich = true;
  let sprengungen = []; const alt = raum.einschlaege.sprengen.bind(raum.einschlaege); raum.einschlaege.sprengen = (x, z, W, ...r) => { sprengungen.push([x, z, W]); return alt(x, z, W, ...r); };
  // scharf: flacher Schuss, Aufschlag nach etwa 40 m
  const g = schuss(raum, l, id, 0); assert.ok(g, 'Schuss auf freien Boden'); const [px, py, pz] = g.b.punkt;
  assert.ok(!g.blind && Math.hypot(px - l.x, pz - l.z) > 14, 'scharf'); assert.ok(g.t > 0.2 && g.t < 2, 'Flugzeit ' + g.t);
  const rk = post.filter(([t]) => t === 'rk').at(-1)?.[1]; await bis(() => post.some(([t]) => t === 'rk'));
  const rk2 = post.filter(([t]) => t === 'rk').at(-1)[1]; assert.equal(rk2[9], 0); assert.equal(rk2[10], 1, 'als 40-mm-Granate gekennzeichnet'); assert.ok(rk === undefined || rk.length >= 11);
  const nah = raum.zombies.spawn(px + 2, pz, ZOMBIE_TYPEN.indexOf(Object.keys(GEGNER).find(k => GEGNER[k].waffe === 'ak')), 0, {}, 0), fern = raum.zombies.spawn(px + 9, pz, ZOMBIE_TYPEN.indexOf(Object.keys(GEGNER).find(k => GEGNER[k].waffe === 'ak')), 0, {}, 0);
  const lp0 = nah.lp ?? nah.hp; raum.zombies.liste.forEach(z => { z.sp = 0; });
  lauf(2.5);
  assert.equal(sprengungen.length, 1, 'ein Einschlag'); assert.equal(sprengungen[0][2].radius, 5); assert.ok(sprengungen[0][2].soldat > 0);
  assert.ok(nah.tot || (nah.lp ?? nah.hp) < lp0, 'im Splitterradius getroffen'); assert.ok(!fern.tot && (fern.lp ?? fern.hp) === (fern.lpMax ?? fern.lp ?? fern.hp), '9 m entfernt unverletzt');
  // Blindgänger: steil nach unten, schlägt nach wenigen Metern auf
  sprengungen = []; raum.zombies.liste.clear();
  const b = schuss(raum, l, id, -0.5); assert.ok(b, 'Blindgänger-Schuss'); assert.ok(Math.hypot(b.b.punkt[0] - l.x, b.b.punkt[2] - l.z) < 14 && b.blind, 'Blindgänger'); const [bx, , bz] = b.b.punkt;
  const wehr = raum.zombies.spawn(bx + 1, bz, ZOMBIE_TYPEN.indexOf(Object.keys(GEGNER).find(k => GEGNER[k].waffe === 'ak')), 0, {}, 0), l0 = wehr.lp ?? wehr.hp;
  lauf(2); assert.equal(sprengungen.length, 0, 'keine Explosion'); assert.equal(wehr.lp ?? wehr.hp, l0, 'kein Splitterschaden');
  await bis(() => post.some(([t, m]) => t === 'rk' && m[9] === 1), 3000); assert.ok(post.some(([t, m]) => t === 'rk' && m[9] === 1 && m[10] === 1), 'Blindgänger-Flag in der rk-Nachricht');
}));

test('GL40: Einzellader – nach dem Schuss leer, Nachladen dauert 3 s, Reserve aus dem Inventar', () => spiel(async ({ raum, l, id, lauf }) => {
  raum.kriegswaffen.lagerT = 1e9; waffeGeben(l, 'gl40'); l.w.munition.gl40 = 5; l.w.plaetze[0].mag = 1; l.w.feuerT = 0; l.w.aktiv = 1;
  const y = raum.welt.gelaende.hoeheAn(l.x, l.z) + SCHUSS_AUGEN; schiessen(raum, id, [l.x, y, l.z, 1, 0, 0, 1], () => 0.5);
  assert.equal(l.w.plaetze[0].mag, 0); assert.equal(l.w.munition.gl40, 5);
  assert.ok(WAFFEN.gl40.nachlade >= 3 - 1e-9 && WAFFEN.gl40.nachlade <= 3 + 1e-9);
}));
