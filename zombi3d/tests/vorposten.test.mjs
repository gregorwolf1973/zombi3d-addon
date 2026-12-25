// 24.12. Trupps des A400M mit eigenem Auftrag (gemeinsam/vorposten.mjs, server/vorposten.mjs), Startrampe mit Panzerabwehrdrohnen (server/hx2.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SEITE, jenseits } from '../gemeinsam/front.mjs';
import { VP, PLAN, HX2_DATEN, vpPunkte, vpWelt, vpHindernisse } from '../gemeinsam/vorposten.mjs';
import { HX2 } from '../gemeinsam/drohne.mjs';
import { LANDEBAHN, flugLage, rampenFuss, aufFlugfeld, A400 } from '../gemeinsam/transportflug.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('Wellen: zwei Maschinen hintereinander, nach 20 min wieder zwei', async () => {
  const { Transportflug } = await import('../server/transportflug.mjs'); const B = LANDEBAHN.kertsch; assert.equal(B.mass.soldaten, 16); assert.deepEqual(B.fracht, ['puma']);
  const raum = { broadcast() {}, onMessage() {}, clients: [], lauf: new Map(), einst: { spielart: 'gefecht', level: 'kertsch' }, welt: { gelaende: { terrainAn: () => 5 }, start: [], meta: { level: { x0: -750, z0: -750, x1: 750, z1: 750 } } }, aufgaben: { runde: 1 }, boden: { legeHin() {} } };
  const T = new Transportflug(raum, () => 0.9), ab = []; let t = 0, da = false; for (; t < 2400; t += 0.5) { T.schritt(0.5); if (T.f && !da) ab.push(Math.round(t)); da = !!T.f; }
  assert.equal(ab.length, 4, ab.join(' ')); assert.ok(ab[0] < 30); assert.ok(ab[1] - ab[0] < T.Z.ende + 25, 'kurz hintereinander'); assert.ok(Math.abs(ab[2] - 1225) < 5, 'zweite Welle'); assert.ok(ab[3] - ab[2] < T.Z.ende + 25);
});

test('Kertsch: Orte, Aufbau, Haus, Nachschub, Verbandsplatz, Drohnen, Verlust', { timeout: 100000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vp-')), ed = path.join(dir, 'einstellungen.json');
  fs.writeFileSync(ed, JSON.stringify({ level: 'kertsch', spielart: { art: 'gefecht' }, schiessstand: { an: false }, bots: { anzahl: 0, afk: 0, vertretung: 0 } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, einstellungsDatei: ed });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); let netz = null; const meldung = []; a.onMessage('*', (t, m) => { if (t === 'vp') netz = m; if (t === 'meldung') meldung.push(String(m)); if (t === 'drp') drp = m; }); let drp = [];
    await bis(() => a.state?.spieler?.has(a.sessionId)); const sid = a.sessionId, raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(sid), V = raum.vorposten, G = raum.gegner, k = raum.welt.kollision; raum.takten = () => {}; raum.transportflug.ueberspringen(sid); raum.transportflug.schritt = () => {}; V.neuStart(); l.suUnsterblich = true;
    const T = raum.einst.truppen = { ...raum.einst.truppen, auftraege: false, grund: 0, jeSpieler: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0, gegenwehr: 0, vrAlle: 0, feindhaeuser: false, auflauern: 'aus', dachschuetzen: false, haeuserkampf: false, streifen: 0 };
    const leeren = () => { for (const z of [...raum.zombies.liste.values()]) if (z.soldat) raum.zombies.liste.delete(z.id); G.trupps = []; }, lauf = (sek, halt = () => false) => { for (let t = 0; t < sek && !halt(); t += 0.1) raum.schritt(0.1); }; leeren(); assert.ok(T);
    const h = flugLage(raum.transportflug.Z.oeffnen, LANDEBAHN.kertsch, raum.transportflug.boden), fuss = rampenFuss(h, A400, 1);
    // die vier Aufträge der Reihe nach, jeder an einem eigenen freien Ort auf der richtigen Seite
    const alle = [0, 1, 2, 3].map(() => V.zuteilen(h)); assert.deepEqual(alle.map(v => v?.art), VP.arten); for (const v of alle) for (const w of alle) if (v !== w) assert.ok(Math.hypot(v.x - w.x, v.z - w.z) >= VP.abstand - 1, `${v.art}/${w.art} zu nah`);
    for (const v of alle.slice(1)) { assert.ok(jenseits(G.front, v) < -20, v.art + ' hinter der Linie'); for (const [u, vv, r] of vpPunkte(v.art)) { const p = vpWelt(v, u, vv); assert.ok(!k.blockiert(p.x, p.z, Math.min(0.8, r)) && raum.welt.innen.hausAn(p.x, p.z) < 0, `${v.art}: ${u}/${vv} frei`); assert.ok(!aufFlugfeld(LANDEBAHN.kertsch, p.x, p.z), v.art + ' neben dem Flugfeld'); } }
    const [haus, stuetz, verband, rampe] = alle;
    assert.match(fs.readFileSync(path.join(import.meta.dirname, '../client/netz.mjs'), 'utf8'), /onMessage\('vp'/);   // Nachricht im Client angemeldet
    for (let i = 0; i < 4; i++) V.absetzen(haus, { x: haus.x + 4 + i, z: haus.z + 3 }, i);
    // Aufbau: der Bautrupp läuft hin und baut; Hilfe eines Spielers beschleunigt
    for (let i = 0; i < 4; i++) V.absetzen(stuetz, raum.transportflug.frei(stuetz.x + 25, stuetz.z + 4), i); assert.ok(V.leute(stuetz).length >= 14, String(V.leute(stuetz).length)); lauf(60, () => stuetz.phase === 'bau'); assert.equal(stuetz.phase, 'bau');
    lauf(6); const b0 = stuetz.bau; lauf(4); const ohne = stuetz.bau - b0; Object.assign(l, { x: stuetz.x + 3, z: stuetz.z + 9, ebene: 0 }); const b1 = stuetz.bau; lauf(4); assert.ok(stuetz.bau - b1 > ohne * 1.5, 'mit Hilfe schneller'); lauf(70, () => stuetz.phase === 'steht'); assert.equal(stuetz.phase, 'steht'); assert.ok(V.leute(stuetz).every(z => !z.baut));
    assert.ok(k.vp && vpHindernisse(stuetz).length >= 5); const kiste = raum.nachschub.punkte.find(p => p === stuetz.kiste); assert.ok(kiste, 'Kiste steht'); for (const q of l.w.plaetze) if (q) q.mag = 0; Object.assign(l, { x: kiste.x, z: kiste.z, durst: 20, hunger: 20 }); l.anBord = false;
    raum.nachschub.griff.clear(); assert.ok(raum.nachschub.fuellen(sid, kiste.id), 'aufgefüllt ' + meldung.at(-1)); assert.ok(raum.nachschub.punkte.includes(kiste), 'die Kiste bleibt'); raum.nachschub.griff.clear(); assert.equal(raum.nachschub.fuellen(sid, kiste.id), false, 'erst nach der Pause wieder'); lauf(6); assert.ok(l.durst > 30 && l.hunger > 30, 'Wasser und Essen');
    // Haus: Sturm mit dem vorhandenen Trupp, danach Fensterposten
    for (const z of V.leute(haus)) z.lp = z.lpMax = 1e5; verband.seit = rampe.seit = -1e9;   // hier geht es um den Ablauf, nicht um den Ausgang des Gefechts; die beiden haben im Test keine Trupps (sonst gäbe V sie nach 180 s auf)
    lauf(420, () => haus.phase === 'steht'); assert.equal(haus.phase, 'steht', 'Haus genommen: ' + haus.phase + ' ' + (haus.sturm?.phase ?? '')); assert.ok(V.leute(haus).length <= 16 && !raum.haeuserkampf.liste.length); assert.ok(V.leute(haus).some(z => z.stellung), 'Mann an den Fenstern');
    // Verbandsplatz: heilt und bringt Bewusstlose auf die Beine
    V.fertig(verband); Object.assign(l, { x: verband.x, z: verband.z, lp: 30, ebene: 0 }); lauf(5); assert.ok(l.lp > 40, 'geheilt'); l.suUnsterblich = false; Object.assign(l, { unten: true, untenSek: 40, lp: 0 }); lauf(VP.aufhelfen + 2, () => !l.unten); assert.equal(l.unten, false, 'aufgeholfen'); l.suUnsterblich = true;
    // Rampe: Drohne auf das Fahrzeug in Blickrichtung, trifft; Vorrat sinkt und füllt sich
    V.fertig(rampe); assert.equal(rampe.vorrat, HX2_DATEN.vorrat); V.hx2.zielBlick = () => null; assert.equal(V.anfordern(sid), false); delete V.hx2.zielBlick; await bis(() => meldung.some(m => /Kein feindliches Fahrzeug|Drohne/.test(m)), 2000);
    raum.drohnen.zieleAufstellen('n'); const f = raum.fahr.liste.filter(g => ['btr82', 'kamaz', 't80'].includes(g.art) && V.hx2.feindFz(g) && Math.hypot(g.x - rampe.x, g.z - rampe.z) < HX2_DATEN.reich).sort((x, y) => Math.hypot(x.x - rampe.x, x.z - rampe.z) - Math.hypot(y.x - rampe.x, y.z - rampe.z))[0]; assert.ok(f, 'ein Ziel in Reichweite'); assert.ok(!raum.fahr.liste.some(g => ['opel', 'golf', 'unimog', 'puma'].includes(g.art) && V.hx2.feindFz(g)), 'keine Zivil- und eigenen Fahrzeuge');
    Object.assign(l, { x: f.x - 120, z: f.z }); l.blick = Math.PI / 2; for (const g of raum.fahr.liste) if (g !== f && V.hx2.feindFz(g) && Math.hypot(g.x - f.x, g.z - f.z) < 200) g.platt = 1; leeren(); haus.leerT = -1e9; assert.equal(V.hx2.zielBlick(l), f); l.blick = -Math.PI / 2; assert.notEqual(V.hx2.zielBlick(l), f); l.blick = Math.PI / 2;
    rampe.selbstT = rampe.nachT = 1e9; raum.drohnen.abwehr = () => false; for (let n = 0; n < 2 && !f.platt; n++) { assert.ok(V.anfordern(sid), meldung.at(-1)); assert.equal(rampe.vorrat, HX2_DATEN.vorrat - 1 - n); lauf(2); assert.ok(drp.length === 0 || drp.every(q => q[4] !== undefined)); assert.ok(V.hx2.netz().every(q => q[4] === HX2)); lauf(60, () => !V.hx2.liste.length); assert.equal(V.hx2.liste.length, 0, 'eingeschlagen'); }
    assert.ok(f.platt, 'Fahrzeug zerstört'); rampe.nachT = 0.1; const vr = rampe.vorrat; lauf(1); assert.equal(rampe.vorrat, vr + 1);
    // überrannt: Feinde am Platz, kein eigener Mann in der Nähe → verloren; der Auftrag wird bei der nächsten Maschine wieder vergeben
    Object.assign(l, { x: -560, z: 160 }); for (const q of V.leute(stuetz)) raum.zombies.liste.delete(q.id); for (let i = 0; i < 3; i++) Object.assign(raum.zombies.spawn(stuetz.x + i, stuetz.z - 1, 10, 0, {}, 0), { soldat: 'n_schuetze', seite: SEITE.N, trupp: null, lauerstarr: true });
    for (let i = 0; i < 60; i++) V.halten(stuetz, 0.5); assert.ok(!V.liste.includes(stuetz)); assert.ok(!raum.nachschub.punkte.includes(kiste)); assert.equal(V.zuteilen(h)?.art, 'stuetzpunkt');
    await bis(() => netz?.length >= 3); assert.ok(netz.every(q => q.length === 8)); V.neuStart(); assert.equal(V.liste.length, 0); assert.equal(k.vp, null);
    await a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});
