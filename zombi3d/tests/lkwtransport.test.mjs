// 13.12. Transport-Lkw zum Einbruch (server/lkwtransport.mjs): Anfahrt zum Haupteingang, aufsitzen, Abfahrt, Fahrt über die Straßen, absitzen mit Nachschub, zurück in den Vorrat;
// dazu der Wechsel NH90 ↔ Lkw im Großangriff (server/grossangriff.mjs transport)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { LKW, TRANSPORT_NR, heckPunkt } from '../gemeinsam/lkwtransport.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { bahnPunkt, bahnWinkel } from '../server/strassennetz.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Lkw: Einbruch fern → Haupteingang → aufsitzen → Fahrt → absitzen mit Nachschub → zurück', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), b = await c.join('zombi3d', { name: 'Bert' }), funk = [], lkw = [];
    a.onMessage('*', (typ, m) => { if (typ === 'lkw') lkw.push(m); else if (JSON.stringify(m ?? '').includes('Kranich')) funk.push(JSON.stringify(m)); }); b.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId) && a.state.spieler.has(b.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), T = raum.lkw, A = raum.lauf.get(a.sessionId), B = raum.lauf.get(b.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0 });
    let n = 0; for (let i = 0; i < 8 && !T.t; i++) { raum.grossangriff.lauf = null; raum.kolonnen.neuStart(); n = raum.grossangriff.starten(null, { weit: true, mittel: 'lkw' }); }
    assert.ok(n && T.t?.phase === 'anfahrt', 'Lkw auf dem Weg'); assert.equal(raum.heli.h, null, 'kein NH90');
    const f = T.f; assert.equal(f.nr, TRANSPORT_NR); assert.ok(f.transport && f.x < 1e5 && !f.klasse, 'aus dem Vorrat, nicht fahrbar');
    const tuer = T.tuer(), schritte = (sek, bed = () => false) => { for (let t = 0; t < sek && !bed(); t += 0.1) { if (T.f) T.fahre(T.f); T.schritt(0.1); } };
    let weit = 0; const x0 = f.x, z0 = f.z;
    /* 23.12.: 300 s – der Anfahrtsweg ist rund 2 km, mit den zusätzlichen Autos (16.12.) und dem Ausweichen braucht der Lkw gut 200 s */ schritte(300, () => T.t?.phase === "warten"); assert.equal(T.t.phase, 'warten', 'am Haupteingang: ' + JSON.stringify({ i: T.t.i, n: T.t.teile?.length, s: T.t.s, lang: T.t.teile?.map(q => q.bahn.lang), v: T.t.v, fx: f.x, fz: f.z, w: f.w, rueck: T.teil?.rueck }));
    weit = Math.hypot(f.x - x0, f.z - z0); assert.ok(weit > 100, 'Anfahrt ' + weit.toFixed(0) + ' m');
    assert.ok(Math.hypot(f.x - tuer.x, f.z - tuer.z) < 60, 'nahe der Tür: ' + Math.hypot(f.x - tuer.x, f.z - tuer.z).toFixed(1));
    // Anna sitzt auf (Aktion an der Heckklappe), die Uhr läuft; Bert noch unten
    const h = heckPunkt(f, f.l, 0.6); A.x = h.x; A.z = h.z; A.ebene = 0;
    assert.ok(T.taste(a.sessionId), 'Aufsitzen'); assert.equal(A.aktion?.art, 'aufsitzen'); A.aktion = null; T.einsteigen(a.sessionId);
    assert.ok(A.anBord && T.t.insassen.has(a.sessionId) && T.t.uhr === LKW.abfahrtS, 'an Bord, Uhr läuft');
    schritte(5); assert.equal(T.t.phase, 'warten', 'wartet auf Bert');
    B.x = h.x; B.z = h.z; T.einsteigen(b.sessionId); schritte(0.2); assert.equal(T.t.phase, 'fahrt', 'alle drauf: Abfahrt');
    // Fahrt bis vor den Einbruch, auf der eigenen Seite
    // 13.12. Ausweichen: ein Auto 60 m voraus mitten auf die Bahn stellen – der Lkw nimmt eine Nebenspur (oder fährt durch, wenn keine frei ist)
    const hind = raum.welt.kollision.hind, kA = hind.liste.findIndex((a, k) => k !== f.k && !a.weg && a.hl < 3), bahn = T.teil.bahn, sA = Math.min(60, bahn.lang - 30);
    const [ax, az] = bahnPunkt(bahn, sA), aw = bahnWinkel(bahn, sA), altA = { ...hind.liste[kA] };
    const spurFrei = q => { for (let d = -10; d <= 10; d += 2) { const [px, pz] = bahnPunkt(bahn, sA + d), w2 = bahnWinkel(bahn, sA + d); if (raum.welt.kollision.blockiert(px + Math.cos(w2) * q, pz - Math.sin(w2) * q, LKW.ausweichR, 0, { ohne: f.k })) return false; } return true; };
    const kannSeite = LKW.spuren.some(spurFrei); hind.versetze(kA, ax, az, aw);
    let qMax = 0, naechst = Infinity;
    let vmax = 0; for (let t = 0; t < 400 && T.t.phase === 'fahrt'; t += 0.1) { T.fahre(T.f); T.schritt(0.1); vmax = Math.max(vmax, f.v); qMax = Math.max(qMax, Math.abs(T.t.q ?? 0)); if (T.teil?.bahn === bahn) { naechst = Math.min(naechst, Math.hypot(f.x - ax, f.z - az)); } if (T.t.phase === 'fahrt') assert.ok(Math.hypot(A.x - f.x, A.z - f.z) < 0.01, 'Anna fährt mit'); }
    console.log('Ausweichen: Spur', qMax.toFixed(1), 'm · nächster Abstand', naechst.toFixed(1), 'm · Platz daneben', kannSeite);
    if (kannSeite) assert.ok(qMax >= 2.3 && naechst > 2.0, 'ausgewichen'); hind.versetze(kA, altA.x - altA.ux * (altA.kv ?? 0), altA.z - altA.uz * (altA.kv ?? 0), Math.atan2(altA.ux, altA.uz));
    assert.equal(T.t.phase, 'absitzen', 'angekommen'); assert.ok(vmax > 8 && vmax <= LKW.tempo + 0.01, 'Tempo ' + vmax.toFixed(1));
    const mitte = raum.grossangriff.lauf.mitte, d = Math.hypot(f.x - mitte.x, f.z - mitte.z); assert.ok(d >= LKW.ziel[0] - 5 && d <= LKW.ziel[1] + 5, 'Abstand zum Einbruch ' + d.toFixed(0));
    assert.ok(jenseits(raum.gegner.front, f) < -40, 'eigene Seite');
    assert.ok(!A.anBord && !B.anBord && Math.hypot(A.x - f.x, A.z - f.z) < 10, 'abgesessen');
    assert.ok([...raum.boden.liste.values()].some(q => Math.hypot(q.x - f.x, q.z - f.z) < 10), 'Nachschub am Heck');
    schritte(200, () => !T.t); assert.equal(T.t, null, 'zurück'); assert.ok(f.x > 1e5 && !f.transport, 'im Vorrat');
    await bis(() => lkw.at(-1)?.[0] === 0, 3000).catch(() => {});
    assert.ok(lkw.some(m => m[0] === 3) && lkw.at(-1)?.[0] === 0, 'Meldungen an die Clients'); assert.ok(funk.length >= 4, 'Funk: ' + funk.length);
    // Wechsel: ohne Vorgabe abwechselnd NH90 und Lkw
    const wer = []; for (let i = 0; i < 4; i++) { raum.heli.neuStart(); T.neuStart(); raum.grossangriff.lauf = null; raum.kolonnen.neuStart(); raum.grossangriff.starten(null, { weit: true }); wer.push(raum.heli.h ? 'heli' : T.t ? 'lkw' : '-'); }
    assert.ok(wer.includes('heli') && wer.includes('lkw'), 'Wechsel: ' + wer.join(' '));
    console.log('Lkw: Anfahrt', weit.toFixed(0), 'm · vmax', vmax.toFixed(1), 'm/s · Funk', funk.length, '· Wechsel', wer.join(' '));
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
