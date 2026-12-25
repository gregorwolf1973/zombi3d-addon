// Weitere Fahrzeuge (E7): Bus, Laster, Feuerwehr, Rettungswagen – Werte je Klasse (Höchsttempo, Beschleunigung, Wendekreis, Plätze), Schlüssel-Regel,
// Blaulicht, Schalter je Level; Modelle mit Rad- und Kettenknoten (tools/fahrzeuge_bauen.mjs) für drehende Räder und laufende Ketten.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { fahrSchritt, FAHRWERK, VMAX_VORGABE } from '../gemeinsam/fahren.mjs';
import { FAHRZEUGE, FAHRKLASSE, FAHRNAME, KLASSEN, PLAETZE, SCHLUESSEL_KLASSE, BLAULICHT, TURM } from '../gemeinsam/fahrzeuge.mjs';
import { ausOptionen, grundwerte, laufzeit, GRUPPEN, LEVEL_FELDER } from '../server/einstellungen.mjs';
import { FZ_BLAULICHT } from '../server/fahrschema.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), WERTE = ausOptionen({}).fahr;
const flach = art => { const k = new Kollision([], 2000, []); k.setzeAutos([{ x: 0, z: 0, w: 0, art }]); return k; };
const fahre = (f, kol, e, sek) => { for (let t = 0; t < sek - 1e-9; t += 0.05) fahrSchritt(f, { st: 7, la: 0, b: 0, g: 0, l: 0, ...e, d: 0.05 }, kol, WERTE); };
const neu = art => ({ art, k: 0, x: 0, z: 0, w: 0, v: 0, lenk: 0 });

test('Jede Art ist fahrbar: Klasse, Name, Fahrwerk, Höchsttempo, Plätze', () => {
  for (const art of Object.keys(FAHRZEUGE).filter(a => !FAHRZEUGE[a].ziel && !FAHRZEUGE[a].anhaenger && a !== 'rostlaube' && a !== 'wolgabock')) {   // 13.12. Anhänger fahren nicht, 16.12. das alte Wrack auch nicht, die Wolga auf Böcken auch nicht
    const kl = FAHRKLASSE[art]; assert.ok(kl && KLASSEN.includes(kl), art + ' hat eine Klasse'); assert.ok(FAHRNAME[art], art + ' hat einen Namen');
    assert.ok(FAHRWERK[kl] && VMAX_VORGABE[kl] > 0 && PLAETZE[kl] >= 1, kl + ': Fahrwerk, Tempo, Plätze');
  }
  for (const kl of KLASSEN) assert.ok(WERTE.an[kl] === true && WERTE.vmax[kl] === VMAX_VORGABE[kl], kl + ': Einstellung = Vorgabe');
  assert.deepEqual([FAHRKLASSE.bus, FAHRKLASSE.iveco, FAHRKLASSE.feuerwehr, FAHRKLASSE.rtw], ['bus', 'laster', 'feuerwehr', 'rtw']);
  assert.ok(PLAETZE.bus >= 12, 'Bus: viele Mitfahrer'); assert.equal(FAHRKLASSE.traktor, undefined, 'Traktor entfernt'); assert.ok(PLAETZE.feuerwehr > PLAETZE.rtw && PLAETZE.laster === 3);
  assert.deepEqual(Object.keys(BLAULICHT).sort(), ['feuerwehr', 'polizei', 'rtw']); assert.deepEqual(Object.keys(SCHLUESSEL_KLASSE).sort(), ['bus', 'laster', 'pkw', 'polizei']);
  for (const [art, b] of Object.entries(BLAULICHT)) assert.ok(b.hoch >= FAHRZEUGE[art].h - 0.5 && b.hoch <= FAHRZEUGE[art].h + 0.2 && Math.abs(b.vor) < FAHRZEUGE[art].l / 2 && b.breit < FAHRZEUGE[art].b, art + ': Balken auf dem Dach');
});

test('Eigene Fahrwerte: Höchsttempo, Beschleunigung und Wendekreis je Klasse', () => {
  const kmh = { bus: 80, iveco: 80, feuerwehr: 90, rtw: 110 }, zeit30 = {}, radius = {};
  for (const [art, v] of Object.entries(kmh)) {
    const kol = flach(art), f = neu(art);
    let t = 0; while (f.v < 30 / 3.6 && t < 20) { fahre(f, kol, { g: 1 }, 0.05); t += 0.05; } zeit30[art] = t;
    fahre(f, kol, { g: 1 }, 30); assert.ok(Math.abs(f.v * 3.6 - v) < 0.1, `${art}: Höchsttempo ${v} km/h, ist ${f.v * 3.6}`);
    fahre(f, kol, { g: -1 }, 20); assert.ok(f.v < 0 && Math.abs(f.v) <= v / 3.6 * FAHRWERK[FAHRKLASSE[art]].rueck + 0.01, art + ': rückwärts langsamer');
    // Wendekreis: langsam im Kreis fahren (Stufe 30, zusätzlich „langsam“), Radius = Tempo / Drehrate
    const g = neu(art); g.x = 500; g.z = 500; fahre(g, kol, { g: 0.4, st: 0 }, 6); fahre(g, kol, { g: 0.4, st: 0, l: 1 }, 3.5); const w1 = g.w; fahre(g, kol, { g: 0.4, st: 0, l: 1 }, 1);
    const om = Math.abs(Math.atan2(Math.sin(g.w - w1), Math.cos(g.w - w1))); radius[art] = g.v / om;
    assert.ok(Math.abs(radius[art] - FAHRWERK[FAHRKLASSE[art]].radstand / Math.tan(FAHRWERK[FAHRKLASSE[art]].einschlag)) < 0.4, `${art}: Kurvenradius ${radius[art]}`);
  }
  assert.ok(radius.rtw < radius.feuerwehr && radius.feuerwehr < radius.iveco && radius.iveco < radius.bus, 'Wendekreis: RTW < Feuerwehr < Laster < Bus ' + JSON.stringify(radius));
  assert.ok(radius.bus > 8 && radius.rtw < 8);
  assert.ok(zeit30.bus > zeit30.iveco && zeit30.iveco > zeit30.feuerwehr && zeit30.feuerwehr > zeit30.rtw, 'Beschleunigung: Bus am trägsten, RTW am flottesten ' + JSON.stringify(zeit30));
  const opel = neu('opel'); let t = 0; while (opel.v < 30 / 3.6) { fahre(opel, flach('opel'), { g: 1 }, 0.05); t += 0.05; } assert.ok(t < zeit30.rtw, 'ein Auto beschleunigt schneller als alle Großen');
});

test('Einstellungen: Schalter je Level und Höchsttempo für die neuen Klassen', () => {
  for (const k of ['fzLaster', 'fzBus', 'fzFeuerwehr', 'fzRtw']) assert.ok(LEVEL_FELDER.some(f => f.k === k), k);
  const felder = GRUPPEN.find(g => g.id === 'fahrzeuge').felder.map(f => f.k); for (const k of ['lasterTempo', 'busTempo', 'feuerwehrTempo', 'rtwTempo']) assert.ok(felder.includes(k), k);
  const e = ausOptionen({ fahr_bus: false }).fahr; assert.equal(e.an.bus, false); assert.equal(e.an.traktor, undefined); assert.equal(e.an.feuerwehr, true); assert.equal(e.an.pkw, true);
  const w = grundwerte(); w.fahrzeuge.busTempo = 54; assert.ok(Math.abs(laufzeit(w).fahr.vmax.bus - 15) < 1e-9);
});

// GLB lesen: JSON-Teil (Knotennamen, extras)
const glb = art => { const b = fs.readFileSync(path.join(hier, '../client/modelle/fahrzeuge', art + '.glb')); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
test('Modelle: Räder und Ketten sind eigene Knoten (Drehpunkt Radmitte, Kettenlauf in den extras)', () => {
  for (const art of ['bus', 'quad', 'iveco', 'feuerwehr', 'rtw', 'unimog', 'passat', 'octavia', 'golf', 'sprinter', 'opel', 'limousine', 'polizei']) {
    const alle = glb(art).nodes, unter = new Set(alle.filter(n => /^rad_/.test(n.name)).flatMap(n => n.children ?? [])), kn = alle.filter((n, i) => /^rad_/.test(n.name) && !unter.has(i)),   // Reifen und Felge im Rad (rad_vl_reifen) zählen nicht, das Spiel nimmt nur die äußeren Knoten
      vorn = kn.filter(n => n.name[4] === 'v'), hinten = kn.filter(n => n.name[4] === 'h');
    assert.equal(vorn.length, 2, art + ': zwei lenkbare Vorderräder'); assert.ok(hinten.length >= 1, art + ': Hinterräder');
    const l = vorn.find(n => n.name === 'rad_vl'), r = vorn.find(n => n.name === 'rad_vr'); assert.ok(l && r, art + ': rad_vl und rad_vr');
    assert.ok(l.translation[0] > 0 && r.translation[0] < 0 && Math.abs(l.translation[0] + r.translation[0]) < 0.15 * Math.abs(l.translation[0] - r.translation[0]), art + ': links = +x, rechts = −x, etwa mittig');
    for (const h of hinten) assert.ok(h.translation[2] < l.translation[2], art + ': Hinterräder hinter den Vorderrädern (vorn = +z)');
    for (const n of kn) assert.ok(!n.rotation && !n.scale && n.children?.length >= 1, art + ": Radknoten nur verschoben");
  }
  for (const art of ['leopard', 'marder']) {
    const nodes = glb(art).nodes; assert.ok(TURM[art] && nodes.some(n => n.name === 'turm') && nodes.some(n => n.name === 'rohr'), art + ': Turm bleibt');
    for (const s of ['kette_l', 'kette_r']) { const n = nodes.find(q => q.name === s); assert.ok(n, art + ': ' + s); const [achse, rate] = n.extras.kette; assert.ok((achse === 0 || achse === 1) && Math.abs(rate) > 0.01, `${art} ${s}: Lauf ${n.extras.kette}`); }
    assert.equal(nodes.find(q => q.name === 'kette_l').extras.kette[0], nodes.find(q => q.name === 'kette_r').extras.kette[0]);
  }
  // E13: Leopard – Laufrollen (7 je Seite) samt Treib- und Leitrad, Drehpunkt = Achse
  const rollen = glb('leopard').nodes.filter(n => /^rolle_/.test(n.name));
  for (const [k, vz] of [['l', 1], ['r', -1]]) { const l = rollen.filter(n => n.name[6] === k); assert.equal(l.length, 9, 'neun Rollen ' + k); assert.ok(l.every(n => n.translation[0] * vz > 0 && !n.rotation && !n.scale && n.children?.length === 1), 'Rolle nur verschoben, richtige Seite'); }
});

// ---------- gegen den echten Server ----------
let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  raum.meldungen = []; raum.onMessage('meldung', m => raum.meldungen.push(m)); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
const neben = (sr, l, f) => { const p = sr.fahr.platzNeben(f); l.x = p.x; l.z = p.z; l.schutzT = 99; };

test('Server: Bus mit Schlüssel und Mitfahrer, Feuerwehr/RTW mit Blaulicht, Level-Schalter', async () => {
  const a = await eintreten('Fahrer'), sr = matchMaker.getLocalRoomById(a.roomId), b = await eintreten('Mitfahrer', a), la = sr.lauf.get(a.sessionId), lb = sr.lauf.get(b.sessionId);
  sr.zombies.nachschubAn = false;
  const art = n => sr.fahr.liste.find(f => f.art === n), rein = async (c, l, f) => { neben(sr, l, f); c.send('einsteigen', f.k); return bis(() => l.fz === f.k, 1500); }, raus = async (c, l) => { c.send('aussteigen'); await bis(() => l.fz === null); };
  for (const n of ['bus', 'iveco', 'feuerwehr', 'rtw']) assert.equal(art(n).klasse, FAHRKLASSE[n], n + ' steht in der Welt und hat seine Klasse');
  // RTW: sofort fahrbar, fährt los (Eingaben über das Netz)
  const tr = art('rtw'); assert.ok(await rein(a, la, tr), 'RTW ohne Schlüssel');
  const z0 = tr.z, x0 = tr.x; for (let i = 0; i < 20; i++) { a.send('f', [i + 1, 1, 0, 0, 0.05, 2, 0]); await warte(50); }
  assert.ok(tr.v > 1 || Math.hypot(tr.x - x0, tr.z - z0) > 0.3, 'RTW fährt: ' + tr.v); await raus(a, la);
  // Bus: Schlüssel nötig, dann steigt der zweite als Mitfahrer zu
  const bus = art('bus'); a.meldungen.length = 0; assert.ok(!await rein(a, la, bus), 'Bus ohne Schlüssel nicht'); assert.ok(a.meldungen.some(m => /Autoschlüssel/.test(m)));
  la.inv.hinzu('autoschluessel', 1); assert.ok(await rein(a, la, bus), 'Bus mit Schlüssel'); assert.ok(await rein(b, lb, bus), 'Mitfahrer braucht keinen Schlüssel'); assert.deepEqual(bus.insassen, [a.sessionId, b.sessionId]);
  a.send('fzs', 'blaulicht'); await warte(150); assert.equal(bus.flags & FZ_BLAULICHT, 0, 'Bus hat kein Blaulicht'); await raus(b, lb); await raus(a, la);
  // Laster: Schlüssel (hat der Fahrer jetzt)
  const la2 = art('iveco'); assert.ok(!await rein(b, lb, la2), 'Laster ohne Schlüssel nicht'); assert.ok(await rein(a, la, la2), 'Laster mit Schlüssel'); await raus(a, la);
  // Feuerwehr und RTW: ohne Schlüssel, Blaulicht nur der Fahrer; aus, wenn alle draußen sind
  for (const n of ['feuerwehr', 'rtw']) {
    const f = art(n); assert.ok(await rein(b, lb, f), n + ' ohne Schlüssel'); assert.ok(await rein(a, la, f), n + ': zweiter Platz');
    a.send('fzs', 'blaulicht'); await warte(150); assert.equal(f.flags & FZ_BLAULICHT, 0, n + ': Mitfahrer schaltet nicht');
    b.send('fzs', 'blaulicht'); assert.ok(await bis(() => (f.flags & FZ_BLAULICHT) !== 0), n + ': Blaulicht an');
    assert.ok(await bis(() => (b.state.fahrzeuge.get(String(f.k))?.flags & FZ_BLAULICHT) !== 0), n + ': Blaulicht im Zustand');
    await raus(a, la); await raus(b, lb); assert.equal(f.flags & FZ_BLAULICHT, 0, n + ': leer = Blaulicht aus');
  }
  // Level-Schalter
  server.einstellungenAnwenden({ zombies: { level: { [sr.einst.level]: { fzRtw: false } } } }); a.meldungen.length = 0;
  assert.ok(!await rein(a, la, tr), 'RTW abgeschaltet'); assert.ok(a.meldungen.some(m => /Rettungswagen: in diesem Level nicht fahrbar/.test(m)), a.meldungen.join(' | ')); assert.ok(await rein(a, la, art('feuerwehr')), 'Feuerwehr weiter fahrbar');
  server.einstellungenAnwenden({ zombies: { level: { [sr.einst.level]: { fzRtw: true } } } });
  await a.leave(); await b.leave();
});
