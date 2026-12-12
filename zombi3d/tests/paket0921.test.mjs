// 0.92.1 (Gregor): Knalltrauma (≤ 15 m: Töne auf 30 %, Piepen, 30 s), feindlicher Drohnenschlag fest auf die gemeldete Stelle (30 m) mit Funk
// „Volle Deckung! Granateinschlag!“, PzH 2000 steht immer und feuert sichtbar, 2S19 schießt, Panzer von Artillerie zerstört = 'fzc' Art 3 (riesiger Feuerball)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { ART } from '../server/aufklaerung.mjs';
import { ARTI } from '../server/kolonne.mjs';
import { traumaStand, traumaKnall, TRAUMA } from '../client/knalltrauma.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('0.92.1 Knalltrauma: Verlauf und Auslöser', () => {
  const a = traumaStand(0), m = traumaStand(TRAUMA.dauer / 2), e = traumaStand(TRAUMA.dauer);
  assert.ok(Math.abs(a.laut - 0.3) < 1e-9 && a.hz <= 600 && a.piep > 0.2, 'sofort: 30 %, dumpf, lautes Piepen');
  assert.ok(m.laut > a.laut && m.laut < 1 && m.hz > a.hz && m.piep < a.piep && m.piep > 0, 'nach halber Zeit halb zurück');
  assert.deepEqual(e, { laut: 1, hz: TRAUMA.offenHz, piep: 0 }); assert.deepEqual(traumaStand(null), e);
  assert.ok(traumaKnall('einschlag', { knall: true }, 14) && traumaKnall('kanone', { knall: true }, 10), 'Einschlag, fremde Kanone nah');
  assert.ok(!traumaKnall('einschlag', { knall: true }, 16) && !traumaKnall('kanone', { knall: true, eigen: true }, 2) && !traumaKnall('schritt', {}, 1), 'fern, eigene Kanone, kein Knall');
});

test('0.92.1 Drohnenschlag fest auf 30 m, Funk, PzH feuert, Feuerball', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufklaerung; A.beginn = -1e9;   // 0.99.11 ohne Schonzeit
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 }); l.suUnsterblich = true;
    const o = offenerPlatz(40); l.x = o.x; l.z = o.z; A.uhr ??= 0;
    assert.ok(ARTI.haubitze && ARTI.pzh, '2S19 und PzH schießen');
    const gesendet = [], bc = raum.broadcast.bind(raum); raum.broadcast = (n, m, ...x) => { gesendet.push([n, m]); return bc(n, m, ...x); };
    // Aufklärungsdrohne der Seite N meldet Anna: Funk an Anna, Auftrag fest
    const texte = [], funk = A.funk.bind(A); A.funk = (d, t) => { texte.push(t); return funk(d, t); };
    const d = { nr: 99, seite: 'n', x: o.x, z: o.z, y: 80, beob: new Map([[a.sessionId, 100]]), t: 100, pauseBis: 0 };
    A.beobachten(d, 0.1);
    assert.ok(texte.some(t => /Volle Deckung! Granateinschlag!/.test(t)), 'Funk ' + JSON.stringify(texte));
    const auf = A.feuer.at(-1); assert.ok(auf?.fest && auf.ohneEinschiessen && auf.streu === ART.festR, 'Auftrag fest');
    const ort = { x: auf.x, z: auf.z }; l.x += 80;   // Anna läuft weg: die Granaten fallen trotzdem auf die gemeldete Stelle
    const pkt = [], knall = A.knall; A.knall = (x, z) => pkt.push([x, z]);
    for (let i = 0; i < 400 && A.feuer.includes(auf); i++) A.artillerie(0.1);
    A.knall = knall;
    assert.equal(pkt.length, auf.walze, 'alle Granaten');
    const ab = pkt.map(([x, z]) => Math.hypot(x - ort.x, z - ort.z));
    assert.ok(ab.every(v => v <= ART.festR + 1e-6), 'alle im Umkreis 30 m ' + Math.max(...ab).toFixed(1)); assert.ok(Math.max(...ab) > 12, 'über den Kreis verteilt');
    // PzH 2000 steht im Hinterland und feuert einen Schlag der Beobachtungsdrohne sichtbar
    raum.drohnen.pzhAufstellen(); const pzh = raum.fahr.liste.find(g => g.art === 'pzh' && !g.platt && g.x < 1e5); assert.ok(pzh, 'PzH steht');
    raum.drohnen.pzhAufstellen(); assert.equal(raum.fahr.liste.filter(g => g.art === 'pzh' && !g.platt && g.x < 1e5).length, 1, 'nur eine');
    A.mag = {}; gesendet.length = 0;
    const ziel = { x: pzh.x + 700, z: pzh.z };
    // 8.12. Artillerieregel (server/artillerieregel.mjs): geschossen wird nur gegen Überzahl – am Ziel steht darum ein Feind der Seite N
    Object.assign(raum.zombies.spawn(ziel.x, ziel.z, ZOMBIE_TYPEN.indexOf('g_s1'), 0, {}, 0), { puppe: true, seite: 'n' });
    assert.ok(A.auftrag({ drohne: null, seite: 'bw', x: ziel.x, z: ziel.z, t: -10, n: 0, walze: 8, walzeS: 9, streu: 16 }), 'Auftrag angenommen');
    assert.ok(Math.abs(pzh.turm - Math.atan2(ziel.x - pzh.x, ziel.z - pzh.z)) < 1e-6, 'Turm zum Ziel');
    for (let i = 0; i < 300; i++) A.schussTakt(0.1);
    const schuesse = gesendet.filter(([n, m]) => n === 'kn' && m[0] === pzh.k).length;
    assert.ok(schuesse >= 4, 'PzH feuert sichtbar ' + schuesse);
    // Panzer von Artillerie getroffen: zerstört, 'fzc' Art 3
    const kw = raum.kriegswaffen, pz = kw.fahrzeuge().find(e => kw.istPanzer(e.f) && e.g && !e.g.platt && e.g !== pzh);
    assert.ok(pz, 'Panzer da'); gesendet.length = 0;
    kw.artillerieTreffer(pz.g.x + 1, pz.g.z);
    assert.ok(pz.g.platt, 'Volltreffer zerstört'); assert.ok(gesendet.some(([n, m]) => n === 'fzc' && m[0] === pz.g.k && m[1] === 3), 'Feuerball (Art 3)');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('0.96.1 Knalltrauma: Piepen 30 % kürzer, nur mit eigener Figur am Ort', async () => {
  const { readFileSync } = await import('node:fs');
  assert.equal(TRAUMA.piepDauer, 8); assert.equal(TRAUMA.dauer, 8);   // 0.99.91 Gregor: Pfeifen und Dämpfung 8 s
  assert.ok(traumaStand(TRAUMA.piepDauer - 1).piep > 0 && traumaStand(TRAUMA.piepDauer).piep === 0 && traumaStand(TRAUMA.dauer - 1).laut < 1, 'Piepen und Dämpfung 8 s');
  const ton = readFileSync(new URL('../client/ton.mjs', import.meta.url), 'utf8'), spiel = readFileSync(new URL('../client/spiel.mjs', import.meta.url), 'utf8');
  assert.match(ton, /if \(this\.traumaErlaubt && !this\.traumaErlaubt\(\)\) return;/);
  assert.match(spiel, /ton\.traumaErlaubt = \(\) => spielt && !netz\.ich\.unten && !kameraFrei && !drohne\?\.aktiv && !suUnsichtbar/);
});

test('0.99.91 Knalltrauma: Radius je Knall (klein 8 m, Kanone 10 m, sonst 15 m)', () => {
  assert.ok(traumaKnall('einschlag', { knall: true, trauma: TRAUMA.klein }, 7.9) && !traumaKnall('einschlag', { knall: true, trauma: TRAUMA.klein }, 8.1), 'RPG/Handgranate 8 m');
  assert.ok(traumaKnall('kanone', { knall: true }, 9.9) && !traumaKnall('kanone', { knall: true }, 10.1), 'Panzerkanone 10 m');
  assert.ok(traumaKnall('einschlag', { knall: true }, 14.9) && !traumaKnall('einschlag', { knall: true }, 15.1), 'Artillerie/Fahrzeug 15 m');
});
