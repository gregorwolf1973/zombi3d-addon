// 13.12. NH90 vom Safehouse-Dach zum Einbruch (server/hubschrauber.mjs): Anflug, Leiter, Abflug, Reiseflug über den Dächern, Abseilen, Landung mit Nachschub, Rückflug
import { DACH_EB } from '../gemeinsam/safedach.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { HELI, safeLage, bahn, bahnOrt, reiseHoehen } from '../gemeinsam/hubschrauber.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Bahn und Reisehöhe: 20 m über dem Höchsten, sanft steigen und sinken', () => {
  const b = bahn([{ x: 0, y: 0, z: 0 }, { x: 0, y: 10, z: 0 }, { x: 100, y: 10, z: 0 }]);
  assert.equal(b.lang, 110); assert.equal(bahnOrt(b, 5).w, null); assert.ok(Math.abs(bahnOrt(b, 60).x - 50) < 1e-9 && Math.abs(bahnOrt(b, 60).w - Math.PI / 2) < 1e-9);
  const p = reiseHoehen(0, 0, 400, 0, x => (x > 190 && x < 210 ? 30 : 0));
  assert.ok(p.every(q => q.y >= HELI.reise), 'nie tiefer als reise'); assert.ok(Math.max(...p.map(q => q.y)) >= 50, 'über dem Hochhaus 20 m');
  for (let i = 1; i < p.length; i++) assert.ok(Math.abs(p[i].y - p[i - 1].y) <= 0.22 * 10 + 1e-9, 'sanft');
});

test('NH90: Einbruch fern → Dach → Leiter → Flug → Abseilen und Landung', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), b = await c.join('zombi3d', { name: 'Bert' }), funk = [], heli = [], hs = [];
    a.onMessage('*', (typ, m) => { if (typ === 'hs') hs.push(m); else if (typ === 'heli') heli.push(m); else if (JSON.stringify(m ?? '').includes('Adler')) funk.push(JSON.stringify(m)); }); b.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId) && a.state.spieler.has(b.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), H = raum.heli, A = raum.lauf.get(a.sessionId), B = raum.lauf.get(b.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0 });
    const L = safeLage(raum.welt.hausInfo, raum.welt.hausStart); assert.ok(L && L.dach.y > 8 && L.dach.y < 14, 'Dach: ' + JSON.stringify(L?.dach));
    assert.ok(!raum.welt.kollision.blockiert(L.leiter.fx, L.leiter.fz, 0.45), 'Leiterfuß frei');
    // Einbruch fern: der Hubschrauber kommt
    let n = 0; for (let i = 0; i < 6 && !H.h; i++) { raum.grossangriff.lauf = null; raum.kolonnen.neuStart(); n = raum.grossangriff.starten(null, { weit: true }); }
    assert.ok(n && H.h?.phase === 'anflug', 'NH90 im Anflug'); const land = H.h.land;
    assert.ok(jenseits(raum.gegner.front, land) < -60, 'Landeplatz auf der eigenen Seite'); assert.ok(Math.hypot(land.x - raum.grossangriff.lauf.mitte.x, land.z - raum.grossangriff.lauf.mitte.z) < 450, 'nahe am Einbruch');
    const schritte = (sek, bed = () => false) => { for (let t = 0; t < sek && !bed(); t += 0.1) H.schritt(0.1); };
    // 14.12. schon im Anflug: das Gerüst hinauf aufs Dach (Ebene DACH_EB), dort zusehen, wie er landet
    const G = raum.welt.gelaende, K = raum.welt.kollision, D = G.dach; assert.ok(D, 'Dach eingebaut');
    A.x = L.leiter.fx; A.z = L.leiter.fz; A.ebene = 0; assert.ok(H.taste(a.sessionId), 'Gerüst hinauf'); assert.equal(A.aktion?.was, 'hinauf');
    A.aktion = null; H.leiterFertig(a.sessionId, 'hinauf'); assert.equal(A.ebene, DACH_EB, 'auf dem Dach');
    const yOben = G.hoeheAn(A.x, A.z, A.ebene); assert.ok(yOben > 9.3 && yOben < 9.7, 'Dachhaut: ' + yOben.toFixed(2));
    assert.ok(Math.abs(G.hoeheAn(L.dach.x + 3, L.dach.z, DACH_EB) - L.dach.y) < 0.01, 'erhöhtes Quadrat = Landefläche');
    assert.equal(K.ebeneNach(A.x, A.z, DACH_EB), DACH_EB, 'bleibt oben');
    schritte(120, () => H.h.phase === 'dach'); assert.equal(H.h.phase, 'dach', 'gelandet');
    { const o = { x: L.dach.x - L.leiter.nx * 12, z: L.dach.z - L.leiter.nz * 12 }, u = { x: L.dach.x - L.leiter.nx * 70, z: L.dach.z - L.leiter.nz * 70 };   // 14.12. Schuss/Sicht vom Dach über die Brüstung
      assert.equal(K.strahl(o.x, o.z, u.x, u.z, DACH_EB, null, [G.hoeheAn(o.x, o.z, DACH_EB) + 1.5, G.terrainAn(u.x, u.z) + 1]), 1, 'vom Dach nach unten schießen'); assert.ok(K.sichtfrei(u.x, u.z, o.x, o.z, 0, DACH_EB) && K.sichtfrei(o.x, o.z, u.x, u.z, DACH_EB, 0), 'Sicht Dach ↔ Boden'); }
    assert.ok(Math.abs(H.h.y - L.dach.y) < 0.1, 'auf dem Dach');
    assert.ok(K.blockiert(H.h.x, H.h.z, 0.3, DACH_EB) && !K.blockiert(H.tuerDach().x, H.tuerDach().z, 0.3, DACH_EB), 'Rumpf sperrt, Tür frei');
    // von weitem geht es nicht: hinlaufen, dann E an der Tür
    A.x = L.dach.x + L.leiter.nx * 14; A.z = L.dach.z + L.leiter.nz * 14; assert.equal(H.taste(a.sessionId), false, 'zu weit weg');
    const t = H.tuerDach(); A.x = t.x; A.z = t.z; assert.ok(H.taste(a.sessionId), 'E an der Tür'); assert.equal(A.aktion?.was, 'ein');
    A.aktion = null; H.leiterFertig(a.sessionId, 'ein');
    assert.ok(A.anBord && H.h.insassen.has(a.sessionId) && H.h.uhr === HELI.abflugS, 'an Bord, Uhr läuft');
    // Bert: hinauf, über den Rand → fällt (Ebene 0, 60 % LP weg); dann wieder hinauf und das Gerüst hinunter
    B.x = L.leiter.fx; B.z = L.leiter.fz; B.ebene = 0; H.leiterFertig(b.sessionId, 'hinauf'); assert.equal(B.ebene, DACH_EB);
    const lp0 = B.lp, aussen = { x: L.dach.x + L.leiter.nx * 30, z: L.dach.z + L.leiter.nz * 30 };
    assert.equal(K.ebeneNach(aussen.x, aussen.z, DACH_EB), 0, 'über den Rand');
    B.x = aussen.x; B.z = aussen.z; B.ebene = 0; raum.vomDachGefallen(b.sessionId, B);
    assert.ok(Math.abs(lp0 - B.lp - 60) < 1e-6 && !B.unten, 'Sturz: ' + lp0 + ' → ' + B.lp); assert.ok(!K.blockiert(B.x, B.z, 0.45, 0), 'unten frei');
    B.lp = lp0; B.x = L.leiter.x + L.leiter.nx * 0.4; B.z = L.leiter.z + L.leiter.nz * 0.4; B.ebene = 0; raum.vomDachGefallen(b.sessionId, B);
    assert.ok(B.lp === lp0 && Math.hypot(B.x - L.leiter.fx, B.z - L.leiter.fz) < 0.01, 'am Gerüst über die Kante: hinunter, kein Sturz');
    H.leiterFertig(b.sessionId, 'hinauf'); assert.ok(H.taste(b.sessionId), 'E oben am Gerüst'); assert.equal(B.aktion?.was, 'runter');
    B.aktion = null; H.leiterFertig(b.sessionId, 'runter'); assert.ok(B.ebene === 0 && Math.hypot(B.x - L.leiter.fx, B.z - L.leiter.fz) < 3, 'unten am Gerüst');
    schritte(10); assert.equal(H.h.phase, 'dach', 'wartet auf Bert'); assert.ok(Math.abs(H.h.uhr - (HELI.abflugS - 10)) < 0.2);
    // Bert steigt zu: alle drin → Start
    B.x = L.leiter.fx; B.z = L.leiter.fz; H.einsteigen(b.sessionId); schritte(0.2); assert.equal(H.h.phase, 'start', 'alle drin: Start');
    schritte(30, () => H.h.phase === 'flug' && H.h.s > 120);
    const o = bahnOrt(H.h.b, H.h.s); assert.ok(o.w !== null, 'Reiseflug');
    assert.ok(H.h.y >= H.hoch(H.h.x, H.h.z) + HELI.reise - 3, `über den Dächern: ${H.h.y.toFixed(1)} / ${H.hoch(H.h.x, H.h.z).toFixed(1)}`);
    assert.ok(Math.hypot(A.x - H.h.x, A.z - H.h.z) < 0.01, 'Anna fliegt mit');
    // Doorgunner: ein Feind 120 m auf der Türseite (+x des Modells) → Feuerstöße; einer auf der anderen Seite → nicht
    const feinde = raum.kolonnen.feinde.bind(raum.kolonnen), tuer = (s2, d) => ({ x: H.h.x + Math.cos(H.h.w) * d * s2, z: H.h.z - Math.sin(H.h.w) * d * s2, y: 1, soldat: {} });
    const sVor = H.h.s; raum.kolonnen.feinde = () => [tuer(-1, 120)]; H.h.gunner = null; await new Promise(r => setTimeout(r, 300)); const vorHs = hs.length; schritte(8, () => { H.h.s = sVor; return false; }); await new Promise(r => setTimeout(r, 300)); assert.equal(hs.length, vorHs, 'andere Seite: kein Schuss (vorher schon ' + vorHs + ')');
    raum.kolonnen.feinde = () => [tuer(1, 120)]; schritte(10, () => { H.h.s = sVor; return false; }); await bis(() => hs.length >= vorHs + 5, 3000); assert.ok(hs.length >= vorHs + 5, 'Doorgunner schießt: ' + (hs.length - vorHs));
    raum.kolonnen.feinde = feinde;   // während der Gunner-Prüfung steht die Strecke (kurze Strecken: sonst schon im Landeanflug)
    // Bert seilt sich ab (über einem Dach geht es nicht – dann etwas weiter fliegen)
    let ok = false; for (let i = 0; i < 60 && !ok; i++) { ok = H.taste(b.sessionId); if (!ok) schritte(0.5); }
    assert.ok(ok && H.h.phase === 'schweben', 'schwebt zum Abseilen: ' + H.h.phase + ' s ' + H.h.s.toFixed(0) + '/' + H.h.b.lang.toFixed(0));
    schritte(30, () => !H.h.insassen.has(b.sessionId)); assert.ok(!B.anBord && !raum.welt.kollision.blockiert(B.x, B.z, 0.3), 'Bert unten, frei');
    schritte(10, () => H.h.phase === 'flug'); assert.equal(H.h.phase, 'flug', 'weiter mit Anna');
    // Landung: Anna steigt aus, Nachschub liegt am Boden
    const vorher = raum.boden.liste.size; schritte(120, () => H.h.phase === 'landen');
    assert.equal(H.h.phase, 'landen'); assert.ok(!A.anBord && Math.hypot(A.x - land.x, A.z - land.z) < 12, 'Anna am Landeplatz');
    assert.ok(raum.boden.liste.size > vorher, 'Nachschub am Boden');
    schritte(80, () => !H.h); assert.equal(H.h, null, 'zurückgeflogen und weg');
    await bis(() => heli.at(-1)?.[0] === 0, 3000).catch(() => {});
    assert.ok(heli.some(m => m[0] === 4) && heli.at(-1)?.[0] === 0, 'Meldungen an die Clients');
    console.log('Funk:', funk.length, '· Flugweg', Math.round(Math.hypot(land.x - L.dach.x, land.z - L.dach.z)), 'm');
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
