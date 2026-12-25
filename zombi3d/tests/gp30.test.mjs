// 25.12. GP-30: AK-74 mit Granatwerfer unter dem Lauf – ein Platz, zwei Teile (Gewehr / Werfer), eigene Munition; jeder vierte Schütze der Seite N schießt damit und lässt sie liegen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, waffeGeben, SU_WAFFEN } from '../server/superuser.mjs';
import { schiessen } from '../server/schiessen.mjs';
import { aktiveWaffe, werferSchalten, waffeWechseln, ausgabe } from '../server/waffen.mjs';
import { beuteWunsch, werferArt } from '../server/botbeute.mjs';
import { WAFFEN, WAFFEN_ID, MUNITIONSARTEN, UNTERLAUF, VISIER_WEITE, ZF_ZOOM, waffenPlatz, visierWinkel } from '../gemeinsam/waffen.mjs';
import { GEGENSTAENDE, WAFFEN_ID_ERWEITERT, munitionsItem } from '../gemeinsam/gegenstaende.mjs';
import { startDinge, startAngebot } from '../gemeinsam/startausruestung.mjs';
import { GEGNER, GP30_KI, traegtGp, waffeVon } from '../gemeinsam/gegner.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

async function spiel(f) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, superuser_passwort: 'richtig-geheim' } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna', testzugang: 'richtig-geheim' }), post = []; a.onMessage('*', (t, m) => post.push([t, m]));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {}; raum.kriegswaffen.lagerT = 1e9;
    const o = offenerPlatz(30); Object.assign(l, { x: o.x, z: o.z, ebene: 0, schutzT: 0 }); l.suUnsterblich = true;
    const lauf = s2 => { for (let t = 0; t < s2; t += 0.05) raum.schritt(0.05); };
    await f({ raum, l, a, o, post, lauf, id: a.sessionId });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}

test('GP-30: Einträge, eigene Munition, Platz des Gewehrs', () => {
  for (const L of [WAFFEN_ID, WAFFEN_ID_ERWEITERT]) assert.deepEqual(L.slice(-2), ['akgp', 'gp30']);
  assert.equal(UNTERLAUF.akgp, 'gp30'); assert.equal(waffenPlatz('akgp'), 1); assert.equal(waffenPlatz('gp30'), 1);
  for (const k of ['magazin', 'pause', 'schaden', 'reichweite', 'munition']) assert.equal(WAFFEN.akgp[k], WAFFEN.ak[k], k);
  assert.equal(WAFFEN.gp30.munition, 'vog25'); assert.ok(MUNITIONSARTEN.includes('vog25') && GEGENSTAENDE[munitionsItem('vog25')].art === 'vog25'); assert.notEqual(WAFFEN.gl40.munition, 'vog25');
  assert.equal(ZF_ZOOM.gp30.length, VISIER_WEITE.gp30.length); let w = 0; VISIER_WEITE.gp30.forEach((m, i) => { const e = visierWinkel('gp30', i); assert.ok(e > w, m + ' m'); w = e; });
  assert.ok(!werferArt('gp30')); for (const id of ['mun_vog25', 'gp30']) assert.equal(beuteWunsch({ einst: { spielart: 'gefecht' } }, { inv: { zaehle: () => 0 }, w: {} }, id, () => 1), 0, id);
  assert.ok(SU_WAFFEN.includes('akgp')); assert.ok(startAngebot('n').some(e => e.id === 'akgp') && !startAngebot('bw').some(e => e.id === 'akgp'));
  const d = startDinge(['akgp']); assert.equal(d.find(x => x.id === 'mun_vog25').n, 4); assert.equal(d.find(x => x.id === 'mun_gewehr').n, 60);
});

test('GP-30: jeder vierte Schütze der Seite N, nie MG, Bundeswehr oder Ukrainer', () => {
  const zahl = art => Array.from({ length: 400 }, (_, i) => traegtGp(art, i)).filter(Boolean).length;
  assert.equal(zahl('g_s1'), 100); assert.equal(zahl('g_s3'), 0); assert.equal(zahl('b_s1'), 0); assert.equal(zahl('u_s1'), 0);
  assert.equal(waffeVon('g_s1', '8'), 'akgp'); assert.equal(waffeVon('g_s1', '9'), 'ak'); assert.equal(waffeVon('g_s3', 8), 'pkm'); assert.equal(traegtGp('g_s1', undefined), false);
});

test('GP-30 des Spielers: umschalten, laden, Bogenschuss, zurück zum Gewehr; Ablegen lässt eine AK mit GP-30 zurück', () => spiel(async ({ raum, l, id, a, lauf }) => {
  waffeGeben(l, 'akgp'); const p = l.w.plaetze[1]; assert.equal(l.w.aktiv, 2); p.mag = 17; l.w.munition.vog25 = 3; p.werfer.mag = 0; lauf(0.4);
  assert.equal(aktiveWaffe(l).art, 'akgp'); assert.deepEqual(ausgabe(l).p[1], ['akgp', 17, 0, 0]);
  assert.ok(werferSchalten(l)); assert.equal(aktiveWaffe(l).art, 'gp30'); assert.equal(p.art, 'akgp', 'auf dem Platz bleibt die AK');
  lauf(WAFFEN.gp30.nachlade + 0.6); assert.deepEqual(ausgabe(l).p[1], ['akgp', 17, 1, 1], 'lädt von selbst'); assert.equal(l.w.munition.vog25, 2);
  raum.netzAbgleich?.(); assert.equal(raum.state.spieler.get(id).waffe, WAFFEN_ID.indexOf('gp30'));
  const auge = [l.x, raum.welt.gelaende.hoeheAn(l.x, l.z, 0) + 1.5, l.z], w = 12 * Math.PI / 180;
  const r = schiessen(raum, id, [...auge, 0, Math.sin(w), Math.cos(w), 1, 0], () => 0.5); assert.ok(!r.grund, r.grund);
  assert.equal(raum.kriegswaffen.raketen.length, 1); assert.equal(p.werfer.mag, 0); assert.equal(p.mag, 17, 'das Gewehrmagazin bleibt');
  assert.ok(werferSchalten(l)); lauf(0.5); assert.equal(aktiveWaffe(l).art, 'akgp'); assert.ok(!(l.w.nachladenT > 0), 'Umschalten bricht das Laden ab');
  a.send('waffe', 9); await bis(() => aktiveWaffe(l).art === 'gp30'); assert.ok(waffeWechseln(l, 1)); assert.equal(werferSchalten(l), false, 'an der Pistole gibt es keinen');
  assert.ok(waffeWechseln(l, 2)); waffeGeben(l, 'gewehr'); assert.ok(l.inv.plaetze.some(q => q.id === 'akgp' && q.mag === 17));
}));

test('GP-30 der Soldaten: erste Granate daneben, danach nah; Vorrat; Gefallene lassen AK mit GP-30 und Granaten liegen', () => spiel(async ({ raum, l, lauf }) => {
  const Z = raum.zombies, typ = ZOMBIE_TYPEN.indexOf('g_s1'), y = raum.welt.gelaende;
  const welle = w => { let m = 0; for (let s = 0; s <= 105; s += 3) m = Math.max(m, Math.abs(y.hoeheAn(l.x + Math.sin(w) * s, l.z + Math.cos(w) * s, 0) - y.hoeheAn(l.x, l.z, 0))); return m; };   // ebene Richtung: der flache Bogen streut sonst an jeder Bodenwelle
  const w0 = Array.from({ length: 32 }, (_, i) => i / 32 * Math.PI * 2).filter(w => raum.welt.kollision.sichtfrei(l.x, l.z, l.x + Math.sin(w) * 90, l.z + Math.cos(w) * 90, 0, 0)).sort((a, b) => welle(a) - welle(b))[0];
  const soldat = { id: 8, soldat: 'g_s1', seite: 'n', typ, x: l.x + Math.sin(w0) * 90, z: l.z + Math.cos(w0) * 90, ebene: 0, s: {} }, ort = { x: l.x, z: l.z, e: 0 }, K = GP30_KI;
  const ablage = warn => { const vor = raum.kriegswaffen.raketen.length; Z.feindWerfer(soldat, ort, warn); const g = raum.kriegswaffen.raketen[vor]; return { d: Math.hypot(g.b.punkt[0] - ort.x, g.b.punkt[2] - ort.z), g }; };
  const w = Array.from({ length: 12 }, () => ablage(true)), n = Array.from({ length: 30 }, () => ablage(false)), frei = l2 => l2.filter(e => e.g.b.art === 'boden');
  for (const e of frei(w)) assert.ok(e.d > K.warnschuss[0] * 0.8, 'Warnschuss ' + e.d);
  const nah = frei(n); assert.ok(nah.length > 15, 'fliegt über den Platz: ' + nah.length); { const s = nah.map(e => e.d).sort((a, b) => a - b); assert.ok(s[s.length >> 1] < 7.5, s.map(d => d.toFixed(1)).join(' ')); }   // Mittelwert der Reihe: der flache Bogen (4° bei 90 m) streut in der Weite mit jeder Bodenwelle
  assert.equal(n[0].g.wd.rakete.spieler, K.rakete.spieler); assert.equal(WAFFEN.gp30.rakete.spieler, 80, 'die Werte der Spielerwaffe bleiben'); raum.kriegswaffen.raketen.length = 0;
  let ak = 0, vog = 0; for (let i = 0; i < 80; i++) { raum.boden.liste.clear(); raum.kriegswaffen.gefallen({ ...soldat, x: l.x + 5 }); const d = [...raum.boden.liste.values()].map(b => b.item); if (d.some(q => q.id === 'akgp')) { ak++; const v = d.find(q => q.id === 'mun_vog25'); if (v) { vog++; assert.ok(v.n >= 1 && v.n <= 4); } } assert.ok(!d.some(q => q.id === 'ak')); }
  assert.ok(ak > 35 && vog === ak, ak + ' / ' + vog);
}));
