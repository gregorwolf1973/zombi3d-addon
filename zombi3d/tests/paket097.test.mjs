// 0.97.0 Einschläge: Erdfontäne (hoch, weit, kleine Brocken), Haus-Trümmer bleiben liegen, Polizeisperren und Feuerwehr im Hinterland
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { TruemmerPool, mischung, ARTEN, LEBEN_S } from '../client/truemmerpool.mjs';
import { RauchPool, ART } from '../client/rauchpool.mjs';
import { HINTERLAND } from '../server/hinterland.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort, bis } from './hilfe.mjs';

const hoehe = (pool, s) => {   // höchste Erdstücke und weiteste Wurfweite einer Fontäne
  pool.werfen(s, false, 0, 0, 0); let max = 0, weit = 0;
  for (let i = 0; i < 800; i++) { pool.schritt(0.05); for (const a of Object.values(pool.arten)) for (const q of a.p) if (q.an) { max = Math.max(max, q.y); weit = Math.max(weit, Math.hypot(q.x, q.z)); } }
  return { max, weit };
};

test('Fontäne: Stärke 1 ≈ 10 m, 2 ≈ 20 m, 3 ≈ 30–40 m hoch, Wurfweite bis ≈ 40 m, viel mehr und kleinere Brocken', () => {
  const h = [1, 2, 3].map(s => hoehe(new TruemmerPool({ zufall: mulberry32(7 + s) }), s));
  assert.ok(h[0].max > 7 && h[0].max < 14, 'Stärke 1: ' + h[0].max); assert.ok(h[1].max > 14 && h[1].max < 26, 'Stärke 2: ' + h[1].max); assert.ok(h[2].max > 28 && h[2].max < 42, 'Stärke 3: ' + h[2].max);
  assert.ok(h[2].weit > 20 && h[2].weit < 50, 'Wurfweite ' + h[2].weit);
  const erde = mischung(3, false).find(([a]) => a === 'erde')[1]; assert.ok(erde >= 150, 'Erde: ' + erde);
  const p = new TruemmerPool({ zufall: mulberry32(1) }); p.werfen(3, false, 0, 0, 0);
  const gr = p.arten.erde.p.filter(q => q.an).map(q => q.gr); assert.ok(gr.length > 150 && Math.max(...gr) < 0.9, 'kleine Brocken');
  assert.ok(ARTEN.erde.max >= 800 && ARTEN.stein.max >= 600);
});

test('Haus-Trümmer bleiben liegen (Erde nicht), älteste verschwinden zuerst, auf dem Dach bleibt es liegen', () => {
  const pool = new TruemmerPool({ zufall: mulberry32(3), boden: () => 0, wand: x => x > 4, dach: () => 9 });
  pool.werfen(3, true, 0, 1, 0);
  for (let i = 0; i < (LEBEN_S + 30) / 0.05; i++) pool.schritt(0.05);
  const bleibt = Object.entries(pool.arten).flatMap(([art, a]) => a.p.filter(q => q.an).map(q => ({ art, q })));
  assert.ok(bleibt.length > 100, 'Hausbrocken liegen noch: ' + bleibt.length);
  assert.ok(bleibt.every(({ art, q }) => q.x > 4 || !['erde', 'brocken', 'stein', 'splitter'].includes(art)), 'Erde und Steine am Boden sind versunken');
  assert.ok(bleibt.some(({ q }) => q.x > 4 && Math.abs(q.y - 9) < 0.3), 'etwas liegt auf dem Dach');
  for (let i = 0; i < 40; i++) pool.werfen(3, true, 0, 1, 0);
  let n = 0; for (const a of Object.values(pool.arten)) { const l = a.p.filter(q => q.an && q.haus).length; assert.ok(l <= a.max); n += l; }
  assert.ok(n <= 1500, 'höchstens 1500: ' + n);
  const ohne = new TruemmerPool({ zufall: mulberry32(3), boden: () => 0, wand: x => x > 4 });   // Dachhöhe unbekannt: wie bisher unsichtbar
  ohne.werfen(3, true, 0, 1, 0); for (let i = 0; i < 400; i++) ohne.schritt(0.05);
  assert.ok(Object.values(ohne.arten).every(a => a.p.every(q => !q.an || q.x <= 4)), 'ohne Dachhöhe nicht auf dem Haus');
});

test('Staubwolke breitet sich flach aus (kaum Auftrieb) und verdünnt sich; Rauch nur noch hoch, wenn etwas brennt', () => {
  const r = new RauchPool(480, mulberry32(5)); r.einschlag([0, 0, 0]); r.explosion([0, 0.5, 0], true);
  const hoch = [...r.p].filter(q => q.an).map(q => q.auftrieb); assert.ok(hoch.length > 20 && Math.max(...hoch) <= 0.1, 'kaum Auftrieb');
  for (let i = 0; i < 60; i++) r.schritt(0.1);
  const seitlich = Math.max(...r.p.filter(q => q.an).map(q => Math.hypot(q.x, q.z))); assert.ok(seitlich > 8, 'nach 6 s weit verteilt: ' + seitlich);
  assert.ok(Math.max(...r.p.filter(q => q.an).map(q => q.y)) < 8, 'bleibt bodennah');
  for (let i = 0; i < 400; i++) r.schritt(0.1); assert.equal(r.aktiv(), 0, 'nach 40 s weg (Einschlagwolken ohne Brand)');
  assert.ok(ART.STAUB === 1);
});

test('Hinterland: Polizeisperren an den Straßen, Zivilautos fahren nicht durch, Feuerwehr löscht einen Brand', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' } });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), hint = [];
    a.onMessage('hint', m => hint.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), H = raum.hinterland, f = raum.gegner.front;
    raum.einst.menschen.autos = 8; raum.verkehr.neuStart(); H.neuStart();
    assert.ok(H.sperren.length >= 1, 'Sperren gestellt: ' + H.sperren.length);
    for (const sp of H.sperren) {
      const w = raum.fahr.liste[sp.k]; assert.equal(w.art, 'polizei'); assert.ok(Math.abs(w.x - sp.x) < 0.5 && Math.abs(w.z - sp.z) < 0.5, 'Polizeiwagen steht an der Sperre');
      assert.ok(sp.leute.length >= 1 && sp.leute.every(l => l.figur.startsWith('rb_polizist')), 'Polizisten');
      assert.ok(Math.abs(jenseits(f, sp) + HINTERLAND.sperrVor) < 14, 'Sperrlinie ' + jenseits(f, sp));
    }
    assert.ok(await bis(() => hint.at(-1)?.s.length === H.sperren.length, 3000), 'Client bekommt die Sperren: ' + JSON.stringify(hint.map(h => h.s.length)));
    const fahrend = raum.verkehr.autos.map(k => raum.fahr.liste[k]).filter(g => g.zivil); assert.ok(fahrend.length > 0);
    assert.ok(fahrend.every(g => jenseits(f, g) < -HINTERLAND.sperrVor - 10), 'Zivilautos bleiben vor den Sperren');
    for (const sp of H.sperren) assert.ok([...raum.verkehr.gesperrt.entries()].some(([i, b]) => b === Infinity && Math.hypot(raum.verkehr.netz.knoten[i].x - sp.x, raum.verkehr.netz.knoten[i].z - sp.z) < 40), 'Straße hinter der Sperre gesperrt');
    // Granate tötet einen Polizisten
    const l0 = H.sperren[0].leute[0]; H.sprengen(o => (o === l0 ? 99 : 0)); assert.equal(l0.tot, true);
    // Feuerwehr: Einsatz bis zum Ende durchspielen
    H.pause = 0; let t = 0; while (!H.einsatz && t++ < 60) { H.pause = 0; H.schritt(1); H.pause = Math.min(H.pause, 1); }
    H.pause = 1e9; const e = H.einsatz; assert.ok(e, 'Einsatz begonnen'); assert.equal(e.phase, 0);
    const wehr = raum.fahr.liste[e.wehr]; assert.equal(wehr.art, 'feuerwehr'); assert.ok(wehr.flags & 2, 'Blaulicht');
    assert.ok(jenseits(f, { x: e.haus[0], z: e.haus[1] }) <= -HINTERLAND.brandVon + 5, 'Brandhaus hinter der Sperrlinie');
    for (let i = 0; i < 400 && e.phase === 0; i++) H.schritt(0.5); assert.equal(e.phase, 1, 'angekommen'); H.fahre(wehr);
    assert.ok(Math.hypot(wehr.x - e.pose.x, wehr.z - e.pose.z) < 0.5 && e.leute.length >= 1 && e.leute.every(l => l.figur === 'rb_feuerwehr'), 'Löschmannschaft steht dort');
    assert.ok(e.dauer >= 60 && e.dauer <= 120, 'Löschdauer ' + e.dauer);
    for (let i = 0; i < 300 && e.phase === 1; i++) H.schritt(1); assert.equal(e.phase, 2, 'Brand aus');
    assert.ok(await bis(() => hint.at(-1)?.e?.phase === 2, 2000), 'Client erfährt: Brand aus');
    for (let i = 0; i < 40; i++) H.schritt(1); assert.equal(H.einsatz, null, 'Einsatz beendet');
    const park = raum.welt.autos[e.wehr]; assert.ok(Math.hypot(wehr.x - park.x, wehr.z - park.z) < 0.5, 'Löschfahrzeug zurück am Parkplatz');
    // Neustart räumt die Sperren ab, wenn die Spielart wechselt
    raum.einst.spielart = 'zombies'; H.schritt(0.1); assert.equal(H.sperren.length, 0);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
