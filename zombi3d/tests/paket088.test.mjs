// 0.88.0 Besatzung, Flugabwehr, Artillerie, Abfang- und Beobachtungsdrohne, Abwehr gegen Drohnen (Server)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { BEOB } from '../gemeinsam/drohne.mjs';
import { SCHLAG } from '../server/aufklaerung.mjs';
import { freierPort, bis } from './hilfe.mjs';

test('0.88.0 bemannte Fahrzeuge, Flak, Artillerie, Drohnenarten', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), kn = [], rk = [], meldung = [], mk = [];
    a.onMessage('meldung', m => meldung.push(m)); a.onMessage('mk', m => mk.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), id = a.sessionId, l = raum.lauf.get(id), f = raum.gegner.front, k = raum.welt.kollision;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0; raum.einst.truppen.kolonne = 0; raum.einst.truppen.aufklaerung = 0; l.suUnsterblich = true; raum.aufklaerung.beginn = -1e9;   // 0.99.11 ohne Schonzeit
    const bc = raum.broadcast.bind(raum); raum.broadcast = (n, m, ...r) => { if (n === 'kn') kn.push(m); if (n === 'rk') rk.push(m); return bc(n, m, ...r); };
    const boom = []; const au = raum.einschlaege.ausloesen.bind(raum.einschlaege); raum.einschlaege.ausloesen = (x, y, z, st) => { boom.push({ x, z, st }); return au(x, y, z, st); };
    const netz = fahrNetz(raum.welt), platz = netz.knoten.find(q => !q.zufahrt && jenseits(f, q) < -40 && jenseits(f, q) > -150 && !k.blockiert(q.x + 6, q.z, 1.5)) ?? netz.knoten[0];
    const o = { x: platz.x + 6, z: platz.z }, stellen = (p = o) => { l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; };
    const takt = (sek, bisDa, p = o) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stellen(p); if (bisDa?.()) return true; } return false; };
    stellen(); takt(0.5);

    // 1. BTR-82 hingestellt: bemannt, feuert mit der Maschinenkanone auf Anna
    const t72 = raum.drohnen.zielSetzen('btr82', l); assert.ok(t72?.kolonne?.K.einzel, 'BTR bemannt'); assert.equal(t72.kolonne.K.bleibt, false);
    let sp = null; for (let i = 0; i < 72 && !sp; i++) { const w = i * 0.35, d = 30 + (i % 3) * 10, p = { x: t72.x + Math.sin(w) * d, z: t72.z + Math.cos(w) * d }; if (!k.blockiert(p.x, p.z, 1.5) && k.sichtfrei(t72.x, t72.z, p.x, p.z, 0) && (raum.welt.innen?.hausAn(p.x, p.z) ?? -1) < 0) sp = p; }
    assert.ok(sp, 'Platz mit Sicht'); stellen(sp);
    assert.ok(takt(40, () => kn.some(m => m[0] === t72.k && m[1] === 1), sp), 'BTR schießt');
    raum.kriegswaffen.panzerTreffer({ g: t72, f: t72 }, 1e4, [1, 0, 0], null); assert.ok(t72.platt);

    // 2. Panzir schießt nicht auf Annas FPV-Drohne (0.90.0 Gregor: unrealistisch)
    const pz = raum.drohnen.zielSetzen('panzir', l); assert.ok(pz?.kolonne, 'Panzir bemannt');
    raum.kolonnen.rnd = () => 0.5;
    assert.ok(raum.drohnen.start(id, 'fpv'), 'FPV startet');
    const ende = []; const en = raum.drohnen.ende.bind(raum.drohnen); raum.drohnen.ende = (sid, g) => { ende.push(g); return en(sid, g); };
    const flieg = () => { if (l.drohne) Object.assign(l.drohne, { x: pz.x + 200, z: pz.z + 50, y: raum.welt.gelaende.terrainAn(pz.x + 200, pz.z + 50) + 45, t: 0 }); };
    const rk0 = rk.length; takt(10, () => { flieg(); return false; });
    assert.ok(!ende.includes('abgeschossen') && rk.length === rk0, 'Panzir schießt nicht auf Drohnen'); raum.drohnen.ende(id, 'akku');
    raum.kriegswaffen.panzerTreffer({ g: pz, f: pz }, 1e4, [1, 0, 0], null);

    // 3. Abfangdrohne gegen die feindliche Aufklärungsdrohne
    const ad = raum.aufklaerung.starten('n'); assert.ok(ad, 'Aufklärungsdrohne');
    assert.ok(raum.drohnen.start(id, 'abfang'), 'Abfangdrohne startet');
    Object.assign(l.drohne, { x: ad.x + 2, y: ad.y, z: ad.z, t: 0 });
    takt(0.2); assert.ok(ad.faellt > 0, 'Aufklärungsdrohne abgefangen'); assert.ok(!l.drohne, 'Abfangdrohne verbraucht');
    raum.aufklaerung.neuStart(); raum.aufklaerung.beginn = -1e9;

    // 4. Soldaten schießen die Aufklärungsdrohne ab
    const ad2 = raum.aufklaerung.starten('n'); raum.aufklaerung.rnd = () => 0;
    raum.gegner.trupp(raum.gegner.spieler('bw'), 3, 0, false, false, 'bw', { x: o.x - 4, z: o.z });
    const sold = [...raum.zombies.liste.values()].filter(z => z.soldat && !z.tot && z.seite === 'bw');
    takt(6, () => { sold.forEach((z, i) => { z.x = platz.x + i; z.z = platz.z; z.ebene = 0; }); Object.assign(ad2, { x: platz.x + 15, z: platz.z + 10, y: raum.welt.gelaende.terrainAn(platz.x, platz.z) + 60 }); return ad2.faellt > 0; });
    const bw = [...raum.zombies.liste.values()].filter(z => z.soldat && !z.tot && z.seite === 'bw').map(z => [Math.round(z.x - o.x), Math.round(z.z - o.z)]);
    assert.ok(ad2.faellt > 0, 'von Soldaten abgeschossen: Treffer ' + ad2.treffer + ' BW ' + JSON.stringify(bw) + ' Drohne ' + JSON.stringify([ad2.x - o.x, ad2.y, ad2.z - o.z, ad2.phase])); raum.aufklaerung.rnd = Math.random; raum.aufklaerung.neuStart(); raum.aufklaerung.beginn = -1e9;

    // 5. Beobachtungsdrohne markiert einen Feindtrupp, die PzH 2000 (Bundeswehr) schießt auf ihn
    const pzh = raum.drohnen.zielSetzen('pzh', l); assert.ok(pzh?.kolonne && pzh.kolonne.K.seite === 'bw', 'PzH bemannt (BW)');
    const ziel = netz.knoten.map(q => ({ q, d: Math.hypot(q.x - pzh.x, q.z - pzh.z) })).filter(e => e.d > 500 && e.d < 900 && !k.blockiert(e.q.x, e.q.z, 2)).sort((p, q) => p.d - q.d)[0].q;
    raum.gegner.trupp(raum.gegner.spieler('n'), 3, 0, false, false, 'n', { x: ziel.x, z: ziel.z });
    const feinde = [...raum.zombies.liste.values()].filter(z => z.soldat && z.seite === 'n' && Math.hypot(z.x - ziel.x, z.z - ziel.z) < 15); assert.ok(feinde.length >= 2, 'Feindtrupp');
    for (const z of feinde) z.t = 1e9;   // halten still
    assert.ok(raum.drohnen.start(id, 'beob'), 'Beobachtungsdrohne startet');
    Object.assign(l.drohne, { x: ziel.x, y: raum.welt.gelaende.terrainAn(ziel.x, ziel.z) + 180, z: ziel.z + 40 });
    const n = raum.drohnen.markieren(id, [ziel.x * 100, ziel.z * 100, 2000]); assert.ok(n >= 2, 'markiert: ' + n);
    assert.ok(raum.drohnen.markierte('bw').length >= 2);
    boom.length = 0;
    assert.ok(takt(60, () => boom.some(b => Math.hypot(b.x - ziel.x, b.z - ziel.z) < 60)), 'Einschläge am Ziel: ' + JSON.stringify(boom.slice(0, 3)) + ' Funk ' + meldung.filter(m => /PzH|Feuer/.test(m)).join(' | '));
    await bis(() => mk.some(m => m.length >= 1), 3000); assert.ok(mk.some(m => m.length >= 1), 'Marken an die eigene Seite');
    // Artillerie anfordern (Rechtsklick): 0.90.0 die PzH hat eben geschossen – ein Schlag je 5 min und Seite; nach der Pause einmal, dann wieder Pause
    // 0.91.2 Magazin: SCHLAG.salven Salven je Seite (0.99.11: zwei) (die PzH hat eine verschossen), dazwischen SCHLAG.abstand s, danach 5 min Nachladen
    assert.equal(raum.aufklaerung.salvenRest('bw'), SCHLAG.salven - 1, 'PzH: eine Salve verschossen');
    // 8.12. Artillerieregel (server/artillerieregel.mjs): geschossen wird nur gegen Überzahl – die 1. Salve hat den Trupp am Ziel getötet, also frischen hinstellen
    const feindTrupp = () => { raum.gegner.trupp(raum.gegner.spieler('n'), 3, 0, false, false, 'n', { x: ziel.x, z: ziel.z }); for (const z of raum.zombies.liste.values()) if (z.soldat && z.seite === 'n' && Math.hypot(z.x - ziel.x, z.z - ziel.z) < 15) z.t = 1e9; };
    takt(SCHLAG.abstand + 1); feindTrupp();
    assert.ok(raum.drohnen.feuerAnfordern(id, [ziel.x * 100, ziel.z * 100]), 'Feuer angefordert (2. Salve)');
    assert.equal(raum.aufklaerung.salvenRest('bw'), SCHLAG.salven - 2, '2. Salve verbucht');
    assert.equal(raum.drohnen.feuerAnfordern(id, [ziel.x * 100, ziel.z * 100]), false, 'kurz warten');
    takt(SCHLAG.abstand + 1); l.beobFeuerBis = 0; feindTrupp();   // die Drohnenpause läuft nach der echten Uhr; 0.99.11 zwei Salven je Magazin
    assert.equal(raum.drohnen.feuerAnfordern(id, [ziel.x * 100, ziel.z * 100]), false, 'Magazin leer');
    assert.ok(raum.aufklaerung.frei('bw') > SCHLAG.nachladen - 30, 'lädt 5 min nach: ' + raum.aufklaerung.frei('bw'));
    assert.ok(BEOB.feuerPause <= 10);
    raum.aufklaerung.feuer.length = 0;   // die angeforderten Salven nicht mehr fallen lassen (sie zerstören sonst, was die nächsten Schritte brauchen)
    raum.drohnen.ende(id, 'abbruch');

    // 6. Eigener Leopard aus dem Testmenü: bemannt, Anna steigt ein → die Besatzung übergibt
    l.su = true;
    const leo = raum.fahr.liste.find(g => g.art === 'leopard' && g.nr !== undefined && !g.schema);
    assert.ok(raum.drohnen.zielSetzen('leopard', l, leo), 'Leopard hingestellt'); assert.ok(leo.kolonne?.K.seite === 'bw', 'Leopard bemannt');
    takt(0.2, null, { x: leo.x + Math.sin(leo.w + Math.PI / 2) * (leo.b / 2 + 0.8), z: leo.z + Math.cos(leo.w + Math.PI / 2) * (leo.b / 2 + 0.8) });
    stellen({ x: leo.x + Math.sin(leo.w + Math.PI / 2) * (leo.b / 2 + 0.8), z: leo.z + Math.cos(leo.w + Math.PI / 2) * (leo.b / 2 + 0.8) });
    assert.ok(raum.fahr.einsteigen(id, leo.k), 'eingestiegen'); assert.equal(leo.kolonne, null, 'Besatzung ausgestiegen');
    // 7. T-72 sieht niemanden: rückt über die Straßen auf Anna vor
    raum.fahr.aussteigen(id, true); stellen();
    raum.kriegswaffen.panzerTreffer({ g: pzh, f: pzh }, 1e4, [1, 0, 0], null); for (const z of [...raum.zombies.liste.values()]) if (z.soldat) raum.zombies.liste.delete(z.id);
    raum.fahr.postenZurueck(g => g === leo);
    const t2 = raum.drohnen.zielSetzen('t80', l); assert.ok(t2?.kolonne);
    const weg = netz.knoten.map(q => ({ q, d: Math.hypot(q.x - t2.x, q.z - t2.z) })).filter(e => e.d > 300 && e.d < 500 && !k.blockiert(e.q.x + 4, e.q.z, 1)).sort((p, q) => p.d - q.d)[0].q, fern = { x: weg.x + 4, z: weg.z };
    const vorher = Math.hypot(t2.x - fern.x, t2.z - fern.z);
    assert.ok(takt(60, () => t2.kolonne?.K.phase === 'fahrt', fern), 'fährt los: ' + t2.kolonne?.K.phase);
    const zz = t2.kolonne.K.ziel, v0 = Math.hypot(t2.x - zz.x, t2.z - zz.z);   // 0.90.0 der nächste Feind (auch ein Fahrzeug an einem Bundeswehrposten), nicht unbedingt Anna
    takt(40, null, fern);   // 9.12. 40 s: seit 0.99.62 rückt die Kolonne in Sprüngen mit Halten vor (in 20 s mal nur 27 m)
    const nachher = Math.hypot(t2.x - zz.x, t2.z - zz.z);
    assert.ok(nachher < v0 - 40, `näher: ${v0.toFixed(0)} → ${nachher.toFixed(0)} (vorher zu Anna ${vorher.toFixed(0)})`);
    console.log(`   Kanone ${kn.length}, Raketen ${rk.length}, Marken ${mk.length}, Einschläge ${boom.length}`);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
