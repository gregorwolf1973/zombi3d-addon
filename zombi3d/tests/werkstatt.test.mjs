// Waffen-Werkstatt (0.8.2; seit E5 waffenlage.json Fassung 3 mit zwei Punkten je Waffe, dazu egolage.json): handsockets.json/waffenlage.json (Lesen, Prüfen, Übernahme der Fassung 2, Schreiben, orthonormale Achsen) und der Zugriffsschutz der Werkstatt (nur lokal bzw. WERKSTATT=1).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { HELDEN, HELDEN_COMIC, HELDEN_KRIEG_NEU } from '../gemeinsam/regeln.mjs';
import { GESICHT_HELDEN } from '../gemeinsam/bwgesichter.mjs';
import { WAFFEN_SCHLUESSEL, FINGER, pruefeHandsockets, pruefeWaffenlage, pruefeWaffenlageV2, migriereWaffenlage, pruefeEgolage, EGO_SCHLUESSEL, schoenJson, orthonormal, achsen, quatNormal, MAX_HAND_POS } from '../gemeinsam/handdaten.mjs';
import { werkstattEinbinden, werkstattErlaubt } from '../server/werkstatt.mjs';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DATEN = path.join(WURZEL, 'client', 'daten');
const lies = n => JSON.parse(fs.readFileSync(path.join(DATEN, n), 'utf8'));
const anfrage = (port, { method = 'GET', url = '/', headers = {}, body = null } = {}) => new Promise((ok, fehl) => {
  const r = http.request({ host: '127.0.0.1', port, path: url, method, headers, agent: false }, res => { let t = ''; res.on('data', d => { t += d; }); res.on('end', () => ok({ status: res.statusCode, text: t })); });
  r.on('error', fehl); if (body) r.write(body); r.end();
});

test('handsockets.json: alle zehn Helden (vier Comic, sechs realistische) mit rechtem Socket, Quaternionen normiert, Achsen orthonormal und rechtshändig', () => {
  const d = pruefeHandsockets(lies('handsockets.json'));
  for (const h of HELDEN) {
    if (HELDEN_KRIEG_NEU.includes(h) || GESICHT_HELDEN.includes(h)) continue;   // 23.12. Soldaten und Zivilisten im Gefecht: keine eigenen Haltepunkte; Gesichtshelden nehmen die ihrer Grundfigur
    assert.ok(d.helden[h].R, h + ': Socket rechts');
    for (const [hand, e] of Object.entries(d.helden[h])) {
      assert.ok(Math.abs(Math.hypot(...e.quat) - 1) < 1e-4, `${h}.${hand}: Quaternion normiert`);
      assert.ok(orthonormal(e.quat), `${h}.${hand}: Achsen orthonormal`);
      assert.ok(Math.hypot(...e.pos) < 0.35, `${h}.${hand}: Haltepunkt innerhalb 35 cm vom Handknochen`);
    }
  }
});

test('waffenlage Fassung 3: Waffengröße je Held und Waffe, Unsinn abgewiesen; die Lagen der Fassung 2 bleiben im Block alt erhalten (Comic-Helden)', () => {
  const d = lies('waffenlage.json'), p = pruefeWaffenlage(d), kopie = o => JSON.parse(JSON.stringify(o));
  assert.equal(p.version, 3);
  for (const h of HELDEN_COMIC) for (const w of ['pistole', 'gewehr', 'schrot']) { assert.ok(p.alt.helden[h]?.[w], `${h}.${w}: alte Lage erhalten`); assert.ok(p.groesse[h]?.[w] > 1, `${h}.${w}: Größe übernommen`); }
  const z = kopie(d); z.groesse.sam = { pistole: 1.7 };
  const q = pruefeWaffenlage(z); assert.equal(q.groesse.sam.pistole, 1.7); assert.equal(q.groesse.matt.pistole, p.groesse.matt.pistole, 'Sam ändert nicht Matt');
  z.groesse.sam.pistole = 1; assert.equal(pruefeWaffenlage(z).groesse.sam, undefined, 'Standard 1 wird nicht gespeichert');
  z.groesse.sam.pistole = 9; assert.throws(() => pruefeWaffenlage(z), /Waffengröße/);
  z.groesse.sam.pistole = 1; z.groesse.niemand = {}; assert.throws(() => pruefeWaffenlage(z), /unbekannter Held/);
});

test('waffenlage: Fassung 2 wird übernommen, nichts geht verloren (Griffpunkt = Socket-Ursprung im Waffenrahmen, Größen, alles Alte unter alt)', () => {
  const v2 = { version: 2, waffen: {}, helden: { sam: {} } }, g = { daumen: 0.5, zeige: 0.5, mittel: 0.7, ring: 0.7, klein: 0.7 };
  for (const w of WAFFEN_SCHLUESSEL) v2.waffen[w] = { pos: [0.04, 0.05, 0.01], quat: [0, 0, 0, 1], vorder: w === 'gewehr' ? [0.2, 0.05, 0] : null, anzug: 0, griff: g };
  v2.waffen.schlaeger.quat = [0, 0, Math.SQRT1_2, Math.SQRT1_2];   // 90° um z: x → y
  v2.helden.sam.pistole = { ...v2.waffen.pistole, skala: 1.4, pos: [0.1, 0, 0] };
  const m = migriereWaffenlage(v2), p = pruefeWaffenlage(v2);
  assert.deepEqual(p, pruefeWaffenlage(m), 'pruefeWaffenlage übernimmt Fassung 2 selbst');
  assert.deepEqual(p.waffen.pistole.griff, [-0.04, -0.05, -0.01]); assert.deepEqual(p.waffen.gewehr.vorder, [0.2, 0.05, 0]); assert.deepEqual(p.waffen.gewehr.finger, g);
  assert.deepEqual(p.waffen.schlaeger.griff, [-0.05, 0.04, -0.01], 'mit Drehung: −q⁻¹·pos');
  assert.equal(p.groesse.sam.pistole, 1.4); assert.deepEqual(p.alt.helden.sam.pistole.pos, [0.1, 0, 0], 'eigene Lage des Helden bleibt im Archiv');
  assert.deepEqual(p.alt, pruefeWaffenlageV2(v2)); assert.deepEqual(pruefeWaffenlage(p), p, 'Fassung 3 ist stabil');
});

test('egolage.json: Lage des Ego-Viewmodels für jede Waffe und die Faust, Unsinn abgewiesen', () => {
  const d = lies('egolage.json'), p = pruefeEgolage(d), kopie = o => JSON.parse(JSON.stringify(o));
  assert.deepEqual(Object.keys(p.waffen).sort(), [...EGO_SCHLUESSEL].sort());
  for (const [w, e] of Object.entries(p.waffen)) { assert.ok(e.pos[2] < -0.05 && e.ziel[2] < -0.05, w + ': vor der Kamera'); assert.ok(e.pos[1] < 0 && e.pos[0] > 0, w + ': unten rechts'); }
  for (const w of ['pistole', 'gewehr', 'schrot']) assert.ok(Math.abs(p.waffen[w].ziel[0]) < 0.02, w + ': beim Zielen in der Bildmitte');
  let x = kopie(d); delete x.waffen.faust; assert.throws(() => pruefeEgolage(x), /faust fehlt/);
  x = kopie(d); x.waffen.gewehr.pos = [0, 'a', 0]; assert.throws(() => pruefeEgolage(x), /3 Zahlen/);
  x = kopie(d); x.waffen.laser = x.waffen.gewehr; assert.throws(() => pruefeEgolage(x), /unbekannte Waffe/);
  // E14: linke Hand am Vorderschaft und Armrichtungen der Ego-Ansicht bleiben beim Prüfen erhalten
  for (const w of ['gewehr', 'schrot']) { assert.deepEqual(p.waffen[w].stuetz, d.waffen[w].stuetz, w + ': stuetz'); assert.deepEqual(p.waffen[w].arme, d.waffen[w].arme, w + ': arme'); assert.deepEqual([p.waffen[w].skala, p.waffen[w].zielDreh], [d.waffen[w].skala, d.waffen[w].zielDreh], w + ': skala, zielDreh'); assert.ok(p.waffen[w].arme.L.arm[0] > 0 && p.waffen[w].arme.L.arm[1] > 0, w + ': linker Unterarm von links unten'); }
  x = kopie(d); x.waffen.gewehr.stuetz.flaeche = x.waffen.gewehr.stuetz.finger; assert.throws(() => pruefeEgolage(x), /dieselbe Richtung/);
  x = kopie(d); x.waffen.gewehr.arme.L.arm = [0, 0, 0]; assert.throws(() => pruefeEgolage(x), /keine Richtung/);
  x = kopie(d); x.waffen.gewehr.arme.L.streck = 3; assert.throws(() => pruefeEgolage(x), /streck muss/);
});

test('Hand-Sockets: Grenze ±0,25 m (Waffenlage bleibt bei 0,6), verständliche Meldung mit Entfernung', () => {
  const s = lies('handsockets.json'), kopie = o => JSON.parse(JSON.stringify(o));
  let x = kopie(s); x.helden.matt.L = { pos: [0.5, 0.5, 0], quat: [0, 0, 0, 1] };
  assert.throws(() => pruefeHandsockets(x), e => e.message === 'Haltepunkt linke Hand von matt ist 0,71 m von der Hand entfernt (erlaubt 0,25 m)');
  x = kopie(s); x.helden.lis.R.pos = [0, -0.3, 0]; assert.throws(() => pruefeHandsockets(x), /Haltepunkt rechte Hand von lis ist 0,30 m/);
  x = kopie(s); x.helden.sam.L = { pos: [0.25, -0.25, 0.25], quat: [0, 0, 0, 1] }; assert.deepEqual(pruefeHandsockets(x).helden.sam.L.pos, [0.25, -0.25, 0.25], 'genau 0,25 ist erlaubt');
  x = kopie(s); x.helden.sam.L = { pos: [0.2501, 0, 0], quat: [0, 0, 0, 1] }; assert.throws(() => pruefeHandsockets(x), /erlaubt 0,25 m/);
  x = kopie(s); x.helden.sam.L = { pos: [0, 'a', 0], quat: [0, 0, 0, 1] }; assert.throws(() => pruefeHandsockets(x), /3 Zahlen/);
  assert.equal(MAX_HAND_POS, 0.25);
});

test('waffenlage.json: alle sechs Waffen mit Griffpunkt, Fingerwerte 0–1, Stützhand-Punkt bei Schusswaffen (auf der Waffe), Modelldateien vorhanden', () => {
  const d = pruefeWaffenlage(lies('waffenlage.json'));
  assert.deepEqual(Object.keys(d.waffen).sort(), [...WAFFEN_SCHLUESSEL].sort());
  for (const w of ['pistole', 'gewehr', 'schrot']) assert.equal(d.waffen[w].vorder?.length, 3, w + ': vorder');
  for (const [w, e] of Object.entries(d.waffen)) { assert.ok(orthonormal(e.dreh), w); assert.ok(Math.hypot(...e.griff) < 0.12, w + ': Griffpunkt am Griff'); for (const f of FINGER) assert.ok(e.finger[f] >= 0 && e.finger[f] <= 1); }
  for (const w of ['messer_kampf', 'messer_fleischer', 'schlaeger']) assert.equal(d.waffen[w].vorder, null, w + ': einhändig');
  for (const f of ['egoarme', 'egoarme_arm3', 'egoarme_arm5', 'egoarme_arm6']) assert.ok(fs.existsSync(path.join(WURZEL, 'client', 'modelle', f + '.glb')), f);
  for (const f of ['pistole', 'gewehr', 'schrot', 'messer', 'fleischermesser', 'schlaeger']) assert.ok(fs.existsSync(path.join(WURZEL, 'client', 'modelle', f + '.glb')), f);
});

test('Prüfung weist Fehler ab (fehlender Held, unbekannte Waffe, Griff > 1, Quaternion 0, absurde Position)', () => {
  const s = lies('handsockets.json'), l = lies('waffenlage.json'), kopie = o => JSON.parse(JSON.stringify(o));
  let x = kopie(s); delete x.helden.mara; assert.throws(() => pruefeHandsockets(x), /mara/);
  x = kopie(s); x.helden.soldat.R.quat = [0, 0, 0, 0]; assert.throws(() => pruefeHandsockets(x), /Länge 0/);
  x = kopie(s); x.helden.soldat.R.pos = [5, 0, 0]; assert.throws(() => pruefeHandsockets(x), /soldat ist 5,00 m von der Hand entfernt/);
  x = kopie(s); x.helden.fremder = x.helden.soldat; assert.throws(() => pruefeHandsockets(x), /unbekannter Held/);
  x = kopie(l); x.waffen.pistole.finger.zeige = 1.5; assert.throws(() => pruefeWaffenlage(x), /0–1/);
  x = kopie(l); x.waffen.laser = x.waffen.pistole; assert.throws(() => pruefeWaffenlage(x), /unbekannte Waffe/);
  x = kopie(l); x.waffen.gewehr.griff = [0.7, 0, 0]; assert.throws(() => pruefeWaffenlage(x), /außerhalb ±0.6/);   // Waffenlage bleibt bei 0,6 m
  x = kopie(l); x.waffen.gewehr.griff = [1, 'a', 0]; assert.throws(() => pruefeWaffenlage(x), /3 Zahlen/);
  x = kopie(l); x.waffen.gewehr.dreh = [0, 0, 0, 0]; assert.throws(() => pruefeWaffenlage(x), /Länge 0/);
  assert.deepEqual(quatNormal([0, 0, 0, 2]), [0, 0, 0, 1]);   // wird normiert
  const q = [0.3, -0.5, 0.2, 0.78]; assert.ok(orthonormal(quatNormal(q)) && !orthonormal([2, 0, 0, 0]));
  assert.ok(Math.abs(achsen([0, 0, 0, 1])[0][0] - 1) < 1e-9);
});

test('Schreiben und Lesen: Roundtrip, Sicherung als .bak, Änderung kommt zurück (Kopie des Datenordners, nicht das Repo)', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'z3d-werkstatt-')), dd = path.join(tmp, 'client', 'daten'); fs.mkdirSync(dd, { recursive: true });
  for (const n of ['handsockets.json', 'waffenlage.json']) fs.copyFileSync(path.join(DATEN, n), path.join(dd, n));
  const app = express(); werkstattEinbinden(app, tmp, { frei: false }); const srv = await new Promise(ok => { const x = app.listen(0, '127.0.0.1', () => ok(x)); }), port = srv.address().port;
  try {
    const neu = lies('waffenlage.json'); neu.waffen.pistole.griff = [0.01, -0.02, 0.003]; neu.waffen.pistole.finger.daumen = 0.9; neu.groesse.susi = { gewehr: 1.15 };
    const r = await anfrage(port, { method: 'POST', url: '/werkstatt/speichern', headers: { 'Content-Type': 'application/json', Host: `127.0.0.1:${port}` }, body: JSON.stringify({ waffenlage: neu, handsockets: lies('handsockets.json') }) });
    assert.equal(r.status, 200, r.text);
    const gespeichert = JSON.parse(fs.readFileSync(path.join(dd, 'waffenlage.json'), 'utf8'));
    assert.deepEqual(gespeichert.waffen.pistole.griff, [0.01, -0.02, 0.003]); assert.equal(gespeichert.waffen.pistole.finger.daumen, 0.9); assert.equal(gespeichert.groesse.susi.gewehr, 1.15);
    assert.deepEqual(gespeichert.alt, lies('waffenlage.json').alt, 'die früheren Lagen (alt) bleiben beim Speichern erhalten');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dd, 'waffenlage.json.bak'), 'utf8')), lies('waffenlage.json'), 'alte Fassung als .bak');
    assert.equal(fs.readFileSync(path.join(dd, 'waffenlage.json'), 'utf8'), schoenJson(pruefeWaffenlage(neu)));
    const schlecht = lies('waffenlage.json'); schlecht.waffen.gewehr.finger.ring = 2;   // ungültig → 400, Datei bleibt
    const r2 = await anfrage(port, { method: 'POST', url: '/werkstatt/speichern', headers: { 'Content-Type': 'application/json', Host: `127.0.0.1:${port}` }, body: JSON.stringify({ waffenlage: schlecht }) });
    assert.equal(r2.status, 400); assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dd, 'waffenlage.json'), 'utf8')), gespeichert);
    assert.equal((await anfrage(port, { method: 'POST', url: '/werkstatt/speichern', headers: { 'Content-Type': 'text/plain', Host: `127.0.0.1:${port}` }, body: '{}' })).status, 415);
  } finally { srv.closeAllConnections?.(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('Zugriffsschutz: fremde IP, fremder Host-Kopf, Weiterleitungs-Köpfe und fremder Origin → 403; WERKSTATT=1 gibt frei', async () => {
  assert.equal(werkstattErlaubt({ ip: '127.0.0.1', headers: { host: '127.0.0.1:2567' } }, false), true);
  assert.equal(werkstattErlaubt({ ip: '::1', headers: { host: 'localhost:2567' } }, false), true);
  assert.equal(werkstattErlaubt({ ip: '192.168.0.50', headers: { host: '127.0.0.1:2567' } }, false), false, 'fremde IP');
  assert.equal(werkstattErlaubt({ ip: '127.0.0.1', headers: { host: 'zombi3d.example.org' } }, false), false, 'fremder Host (DNS-Rebinding/Tunnel)');
  assert.equal(werkstattErlaubt({ ip: '127.0.0.1', headers: { host: '127.0.0.1', 'x-forwarded-for': '203.0.113.9' } }, false), false, 'Proxy auf demselben Rechner');
  assert.equal(werkstattErlaubt({ ip: '127.0.0.1', headers: { host: '127.0.0.1', 'cf-connecting-ip': '203.0.113.9' } }, false), false, 'Cloudflare-Tunnel');
  assert.equal(werkstattErlaubt({ ip: '10.0.0.7', headers: { host: 'nas.local' } }, true), true, 'WERKSTATT=1');
  // echter Server: Seite und Speichern
  const port = await freierPort(), server = await starte({ port, leise: true, werkstattFrei: false, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  try {
    const gut = { Host: `127.0.0.1:${port}` };
    assert.equal((await anfrage(port, { url: '/werkstatt.html', headers: gut })).status, 200);
    assert.equal((await anfrage(port, { url: '/werkstatt.mjs', headers: gut })).status, 200);
    for (const [name, h] of [['fremder Host', { Host: 'spiel.example.org' }], ['Weiterleitung', { ...gut, 'X-Forwarded-For': '198.51.100.4' }], ['Cloudflare', { ...gut, 'CF-Connecting-IP': '198.51.100.4' }]]) {
      assert.equal((await anfrage(port, { url: '/werkstatt.html', headers: h })).status, 403, name + ' (Seite)');
      assert.equal((await anfrage(port, { url: '/werkstatt.mjs', headers: h })).status, 403, name + ' (Skript)');
      assert.equal((await anfrage(port, { method: 'POST', url: '/werkstatt/speichern', headers: { ...h, 'Content-Type': 'application/json' }, body: '{}' })).status, 403, name + ' (Speichern)');
    }
    assert.equal((await anfrage(port, { method: 'POST', url: '/werkstatt/speichern', headers: { ...gut, 'Content-Type': 'application/json', Origin: 'https://boese.example' }, body: '{}' })).status, 403, 'fremder Origin');
    assert.equal((await anfrage(port, { method: 'POST', url: '/werkstatt/speichern', headers: { ...gut, 'Content-Type': 'application/json' }, body: '{"nix":1}' })).status, 400, 'nichts zu speichern');
    assert.equal((await anfrage(port, { url: '/daten/handsockets.json', headers: { Host: 'spiel.example.org' } })).status, 200, 'das Spiel selbst lädt die Daten weiter');
  } finally { await server.gracefullyShutdown(false).catch(() => {}); }
});
