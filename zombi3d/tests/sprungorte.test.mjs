// 24.12. Testmenü: Sprungpunkte je Level (server/sprungorte.mjs) – jeder Punkt der Liste führt im echten Spielraum an einen freien, trockenen Platz am genannten Ort
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, befehl } from '../server/superuser.mjs';
import { LEVEL_ORTE, sprungListe } from '../server/sprungorte.mjs';
import { LEVEL_KATALOG } from '../gemeinsam/levelkatalog.mjs';
import { pktVon } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { HD_EB } from '../gemeinsam/hochdach.mjs';
import { freierPort, bis } from './hilfe.mjs';

const PFLICHT = { geretsried: ['Panzerhaubitzen', 'Rathaus', 'Tiefgarage', 'Baustelle', 'Tankstelle', 'Gewerbehalle 1'], koenigsdorf: ['Stützpunkt 1', 'Stützpunkt 4', 'Landebahn', 'Bibisee', 'Feindort', 'Auffanglager'], wetrowsk: ['Safehouse', 'Kai', 'Hochhaus', 'Werksgelände', 'Kirche', 'Tankstelle'], kertsch: ['Frachter', 'Hafenkräne', 'Containerlager', 'Tanklager', 'Hochhaus', 'Landestreifen', 'Bosporus-Platz', 'Weizenfeld'] };

test('jedes Level hat eigene Sprungpunkte, Kennungen sind eindeutig', () => {
  for (const { id } of LEVEL_KATALOG) { const e = LEVEL_ORTE[id]?.flatMap(([, l]) => l); assert.ok(e?.length >= 12, id); assert.equal(new Set(e.map(q => q[0])).size, e.length, id); assert.equal(new Set(e.map(q => q[1])).size, e.length, id); }
});

for (const level of Object.keys(PFLICHT)) test(`${level}: alle Punkte der Liste sind erreichbar`, { timeout: 100000 }, async () => {
  begrenzungZuruecksetzen();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'so-')), ed = path.join(dir, 'einstellungen.json');
  fs.writeFileSync(ed, JSON.stringify({ level, spielart: { art: 'gefecht' }, schiessstand: { an: false }, bots: { anzahl: 1, afk: 0, vertretung: 0 } }));
  const port = await freierPort(), s = await starte({ port, leise: true, vorrat: false, einstellungsDatei: ed });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), sid = a.sessionId, l = raum.lauf.get(sid), cl = { sessionId: sid }, k = raum.welt.kollision, g = raum.welt.gelaende; raum.takten = () => {}; for (let i = 0; i < 40; i++) raum.schritt(0.05); l.su = true;
    let bekam = null; const alt = raum.clientSenden.bind(raum); raum.clientSenden = (id, art, m) => (art === 'sprungliste' ? (bekam = m) : alt(id, art, m));
    assert.equal(befehl(raum, cl, { befehl: 'sprungliste' }), null); assert.equal(bekam.level, level);
    const L = sprungListe(raum, l), alle = L.gruppen.flatMap(([t, q]) => q.map(e => [t, ...e])), namen = alle.map(e => e[3]), fest = alle.filter(e => e[0] !== 'Gerade los');
    for (const n of PFLICHT[level]) assert.ok(namen.some(q => q.includes(n)), `${level}: ${n} fehlt`);
    const soll = LEVEL_ORTE[level].flatMap(([, q]) => q.map(e => e[1])), fehlt = soll.filter(n => !namen.includes(n)); assert.deepEqual(fehlt, [], 'feste Orte ohne Treffer in der Welt');
    if (level === 'kertsch') {   // Sprung während des Einflugs: der Spieler verlässt den A400M; auf dem Hochhausdach meldet der Chat das Dach
      assert.ok(l.anBord && raum.transportflug.insassen.has(sid), 'sitzt im A400M'); assert.ok(befehl(raum, cl, { befehl: 'punkt', art: 'hh_hoch' })); assert.ok(!l.anBord && !raum.transportflug.insassen.has(sid), 'ist ausgestiegen');
      raum.transportflug.anBord(); assert.ok(!l.anBord, 'wird nicht wieder eingesammelt'); assert.equal(l.ebene, HD_EB); assert.equal(raum.chat.ort(l), 'auf dem Dach');
    }
    for (const [gruppe, b, wert, name, pkt] of fest) {
      l.fz = null; const text = befehl(raum, cl, { befehl: b, art: wert }); assert.ok(text?.startsWith(name + ' (Pkt '), `${gruppe}/${name}: ${text}`);
      const da = pktVon(l.x, l.z, rahmen(raum.welt.meta)), m = Math.hypot(+pkt.slice(0, 2) - da.sp, +pkt.slice(2) - da.ze); if (process.env.ZEIG) console.log(name.padEnd(34), Math.round(l.x), Math.round(l.z), 'Eb', l.ebene, 'y', g.hoeheAn(l.x, l.z, l.ebene).toFixed(1), da.text, pkt);
      assert.ok(m <= 2.3, `${name}: weit weg (${da.text} statt ${pkt})`); assert.ok(!k.blockiert(l.x, l.z, 0.35, l.ebene), `${name}: steckt fest`);
      if (g.meer != null) assert.ok(g.hoeheAn(l.x, l.z, l.ebene) > g.meer + 0.3, `${name}: im Wasser`);
      if (/^Dach|Höchstes/.test(name)) { assert.equal(l.ebene, HD_EB, name); assert.ok(g.hoeheAn(l.x, l.z, HD_EB) > g.terrainAn(l.x, l.z) + 8, `${name}: nicht auf dem Dach`); }
      if (/an Bord|Achterdeck/.test(name)) assert.ok(g.hoeheAn(l.x, l.z, 0) > g.meer + 4, `${name}: nicht auf dem Schiff`);
      if (/Safehouse|Halle|halle|Depot/.test(name)) assert.ok(raum.welt.innen.hausAn(l.x, l.z) >= 0, `${name}: nicht drinnen`);
    }
    // freie Eingabe „Pkt 0808“, Unsinn, im Fahrzeug
    assert.match(befehl(raum, cl, { befehl: 'punkt', art: '0808' }), /^Pkt 0[789]0[789]$/); assert.equal(befehl(raum, cl, { befehl: 'punkt', art: '9999' }), 'Diesen Punkt gibt es auf der Karte nicht');
    assert.equal(befehl(raum, cl, { befehl: 'punkt', art: 'nirgends' }), 'Diesen Ort gibt es nicht'); l.fz = 3; assert.equal(befehl(raum, cl, { befehl: 'punkt', art: fest[0][2] }), 'Erst aussteigen'); l.fz = null;
    // laufender Auftrag steht oben in der Liste
    if (level === 'kertsch') { befehl(raum, cl, { befehl: 'punkt', art: 'safehouse' }); let da = null; for (let i = 0; i < 20 && !da; i++) { raum.aufgaben.platzMachen('beschuetzen'); da = raum.aufgaben.ziehen('beschuetzen'); } if (da) { const j = sprungListe(raum, l).gruppen[0]; assert.equal(j[0], 'Gerade los'); assert.ok(j[1].some(e => e[2] === 'Auftrag: PzH beschützen')); assert.ok(j[1].some(e => e[2] === 'Panzerhaubitze (eigene)'));
      assert.match(befehl(raum, cl, { befehl: 'punkt', art: j[1].find(e => e[2] === 'Auftrag: PzH beschützen')[1] }), /^Auftrag: PzH beschützen/); assert.match(befehl(raum, cl, { befehl: 'springen', art: 'pzh' }), /^Bei der Panzerhaubitze/); } else assert.fail('kein PzH-Auftrag'); }
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Testmenü: Drohnen und Aufklärungsdrohne (brachen seit 0.88.0 mit „id is not defined“ ab)', () => {
  const l = { su: true, x: 0, z: 0, seite: 'bw', fz: null, queue: [], ebene: 0 }, d = {}, an = [];
  const raum = { einst: { spielart: 'gefecht' }, lauf: new Map([['ich', l]]), aufklaerung: { starten: () => d }, drohnen: { stand: () => 1, setzen: (q, art, n) => an.push(art, n), vorrat: id => an.push(id) }, welt: {} };
  assert.equal(befehl(raum, { sessionId: 'ich' }, { befehl: 'drohne', art: 'fpv' }), null); assert.deepEqual(an, ['fpv', 3, 'ich']);
  assert.match(befehl(raum, { sessionId: 'ich' }, { befehl: 'aufklaerung' }), /im Anflug/); assert.equal(d.ziel, 'ich');
});
