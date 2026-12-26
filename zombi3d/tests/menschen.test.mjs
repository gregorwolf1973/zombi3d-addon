// 0.32.0: Menschen der Stadt und Zivilverkehr – Aufstellen, Flucht, Biss und Verwandlung, Spieler können sie nicht verletzen, Zivilautos fahren und halten,
// Scheibenangriff auf den Fahrer, neues Spiel und Einstellungen. Der Raum läuft ohne Zeitgeber: die Tests rechnen die Takte selbst.
import { umschwenken } from '../server/zombie_ki.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SAETZE, STIMMEN } from '../gemeinsam/stimmen.mjs';
import fs from 'node:fs';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { grundwerte, laufzeit, bereinige, ausOptionen, menschenUmstellen } from '../server/einstellungen.mjs';
import { MenschenSystem } from '../server/menschen.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { MENSCH_ARTEN, ZIVIL_ARTEN, MENSCH_ANIM, MA, istMensch, menschTakt, gestaltWaehlen, gestaltCode, gestaltAus, zivilArten, GEDECKT, farbton } from '../gemeinsam/menschen.mjs';
import { ZA, HELDEN, zombieTempoFaktor, zombieGroesse, vonCm, ZOMBIE_SICHT_RADIUS } from '../gemeinsam/regeln.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { FZ_ZIVIL, FZ_PLATT } from '../server/fahrschema.mjs';
import { FahrNetz, FZ_ZIVIL as C_ZIVIL } from '../client/fahrnetz.mjs';
import { schussbahn } from '../server/botkampf.mjs';
import { schiessen } from '../server/schiessen.mjs';
import { fussNetz } from '../server/fussweg.mjs';
import { gemischt } from '../server/verkehr.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

test('Daten: Figuren (nahes und fernes Netz mit je einem Zeichenaufruf, Bewegungen, keine Heldengestalt), Einstellungen je Level, Animations-Sparstufen', () => {
  assert.equal(MENSCH_ARTEN.length, 16); assert.equal(ZIVIL_ARTEN.length, 12, '0.48.0: dazu zwei Soldaten, nur als Zombies; 25.12. zwei nur in Kertsch');
  const dateien = fs.readdirSync(new URL('../client/modelle/menschen/', import.meta.url)).filter(d => d.endsWith('.glb')).sort();
  assert.match(fs.readFileSync(new URL('../client/modelle/menschen/LICENSE-Rocketbox.md', import.meta.url), 'utf8'), /MIT License[\s\S]*Copyright \(c\) 2020 Microsoft/);
  assert.deepEqual(dateien, MENSCH_ARTEN.map(a => a.name + '.glb').sort(), 'keine alten oder überzähligen Modelle');
  for (const a of MENSCH_ARTEN) {
    assert.ok(!HELDEN.includes(a.name), a.name);
    const b = fs.readFileSync(new URL(`../client/modelle/menschen/${a.name}.glb`, import.meta.url)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
    assert.deepEqual(j.meshes.map(m => m.name).sort(), ['fern', 'nah'], a.name); assert.equal(j.materials.length, 1, a.name);
    for (const m of j.meshes) assert.equal(m.primitives.length, 1, a.name + ': ein Zeichenaufruf');
    const dreiecke = n => j.accessors[j.meshes.find(m => m.name === n).primitives[0].indices].count / 3;
    assert.ok(dreiecke('nah') <= 11000 && dreiecke('fern') <= 3600, `${a.name}: ${dreiecke('nah')}/${dreiecke('fern')} Dreiecke`);
    assert.ok(j.skins.every(s => s.joints.length === 22), a.name + ': 22 Knochen');
    assert.deepEqual(j.animations.map(x => x.name).sort(), [...MENSCH_ANIM.filter(n => !['ducken', 'deckung', 'kauern', 'aufschauen', 'aufschauen_tief'].includes(n) && MA[n] < MA.sitzen), 'Idle', 'Walk', 'Idle_Attack'].sort(), a.name);
    const x = j.scenes[0].extras.mensch; assert.ok(Math.abs(x.hoehe - a.hoehe) < 0.002, `${a.name}: Höhe ${x.hoehe}`); assert.ok((a.soldat || x.mittel > 0) && x.tempo.gehen > 0.5 && x.tempo.rennen > 2, a.name);
    assert.ok(a.hoehe >= 1.64 && a.hoehe <= 1.86, 'passt in die Zombie-Größen'); assert.ok(a.soldat || a.farben.length >= 4 && a.farben.length <= 15 && new Set(a.farben).size === a.farben.length, a.name + ': Farben');
    assert.ok(b.length < 500_000, a.name + ' klein: ' + b.length);
  }
  assert.deepEqual(laufzeit(grundwerte()).menschen, { anzahl: 12, autos: 4, flucht: 50, verwandlung: 180 });
  const g = grundwerte(), lv = g.level, neu = bereinige({ zombies: { level: { [lv]: { menschen: 0, zivilautos: 99, verwandlung: 60 } } } }, g);
  assert.deepEqual(laufzeit(neu).menschen, { anzahl: 0, autos: 8, flucht: 50, verwandlung: 60 });
  assert.deepEqual(ausOptionen({ zombies_grund: 0 }).menschen, { anzahl: 0, autos: 0, flucht: 0, verwandlung: 180 }, 'andere Tests bleiben ungestört');
  assert.equal(menschTakt(10, true), 1); assert.equal(menschTakt(40, true), 2); assert.equal(menschTakt(90, true), 8); assert.equal(menschTakt(60, false), 0); assert.equal(menschTakt(300, true), 0);
  assert.ok(istMensch('~m1') && !istMensch('m1') && !istMensch(null));
});

test('25.12. Kertsch: zwei Figuren mehr (Jackett, Strickkleid), nirgends sonst; verwandelt sehen sie aus wie eine vorhandene', () => {
  const K = zivilArten('kertsch'), namen = K.map(i => MENSCH_ARTEN[i].name); assert.equal(K.length, 14); assert.ok(namen.includes('mann_jackett') && namen.includes('frau_strickkleid'));
  const W = zivilArten('wetrowsk').map(i => MENSCH_ARTEN[i]); assert.ok(W.length === 11 && W.every(a => !a.leicht), 'im Schnee niemand in kurzen Ärmeln');
  for (const l of ['geretsried', 'koenigsdorf', undefined]) assert.deepEqual(zivilArten(l), ZIVIL_ARTEN, l);
  const da = []; for (let i = 0; i < 24; i++) da.push(gestaltWaehlen(da, Math.random, K)); assert.equal(new Set(da.map(m => m.typ)).size, 14, 'alle 14 kommen vor'); assert.equal(new Set(da.map(m => m.typ + ':' + m.farbe)).size, 24);
  for (const [i, a] of MENSCH_ARTEN.entries()) { assert.deepEqual(gestaltAus(gestaltCode(i, a.farben.length)), { typ: i, farbe: a.farben.length }); assert.ok(gestaltCode(i, a.farben.length) < 256, 'passt ins Netzfeld'); if (a.nur) assert.equal(MENSCH_ARTEN[a.wie].name.slice(0, 4), a.name.slice(0, 4)); }
});

test('Gestalten: 12 Menschen sind 12 verschiedene Figuren, mehr verteilen sich gleich und nie sehen zwei gleich aus', () => {
  for (let lauf = 0; lauf < 20; lauf++) {
    const da = []; for (let i = 0; i < 12; i++) da.push(gestaltWaehlen(da));
    assert.equal(new Set(da.map(m => m.typ)).size, 12); assert.ok(da.every(m => m.farbe === 0), 'Originalfarben');
    for (let i = 12; i < 56; i++) {
      da.push(gestaltWaehlen(da));
      const zahl = ZIVIL_ARTEN.map(t => da.filter(m => m.typ === t).length); assert.ok(Math.max(...zahl) - Math.min(...zahl) <= 1, 'gleich verteilt: ' + zahl);
      assert.equal(new Set(da.map(m => m.typ + ':' + m.farbe)).size, da.length, 'nie zweimal gleich');
    }
    // Lücken werden zuerst gefüllt: verschwindet eine Figur, kommt wieder genau sie
    const elf = da.slice(0, 12).filter(m => m.typ !== 3); assert.deepEqual(gestaltWaehlen(elf), { typ: 3, farbe: 0 });
  }
  for (const [t, a] of MENSCH_ARTEN.entries()) for (let f = 0; f <= a.farben.length; f++) { const c = gestaltCode(t, f); assert.ok(c > 0 && c < 256); assert.deepEqual(gestaltAus(c), { typ: t, farbe: f }); }
  assert.equal(gestaltAus(0), null); assert.equal(gestaltAus(undefined), null);
});

let server, url, raum, sr, sid;
before(async () => {
  const port = await freierPort(); url = `http://127.0.0.1:${port}`;
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, fahr_schluessel: false, fahr_scheibe: 3, menschen: 12, zivilautos: 4, verwandlung: 60 } });
  raum = await new Client(url).create('zombi3d', { name: 'Zeuge' }); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  sr = matchMaker.getLocalRoomById(raum.roomId); sid = raum.sessionId;
  sr.setSimulationInterval(() => {}, 1e8); sr.zombies.nachschubAn = false;
});
after(async () => { await raum?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });

const lauf = () => sr.lauf.get(sid);
const takte = (n, vor = () => {}) => { for (let i = 0; i < n; i++) { vor(i); sr.schritt(0.05); } };
const civ = () => sr.verkehr.autos.map(k => sr.fahr.liste[k]);
// leere Bühne: keine Zombies, keine Menschen, Zivilautos weg; der Spieler steht abseits und ist geschützt
function buehne() {
  sr.zombies.liste.clear(); sr.menschen.liste.clear(); sr.verkehr.abraeumen(); sr.fahr.neuStart();
  sr.menschen.nachschub = []; sr.menschen.weitT = 1e9;   // der Spieler steht abseits: sonst gälten alle als weit weg
  const l = lauf(); sr.fahr.aussteigen(sid, true); l.x = -200; l.z = 200; l.schutzT = 1e9; l.lp = 100; l.unten = false;
}
const platz = offenerPlatz(15);

test('Spielbeginn: 12 Menschen draußen beim Startplatz, 4 Zivilautos mit Fahrer frei auf den Straßen; Netz mit Sichtfilter', async () => {
  const start = sr.welt.start[0], ms = [...sr.menschen.liste.values()];
  // 1,5-km-Karte: zusätzlich ferne Menschen und Autos über die Karte verteilt (fernZahl), am Startplatz bleibt es bei 12 und 4
  const nah = ms.filter(m => Math.hypot(m.x - start.x, m.z - start.z) <= 190);
  assert.equal(nah.length, 12); assert.equal(ms.length, 12 + sr.menschen.fernZahl()); assert.ok(sr.menschen.fernZahl() > 0 && sr.menschen.fernZahl() <= 12);
  assert.equal(sr.verkehr.autos.filter(k => !sr.fahr.liste[k].zivil.anker).length, 4); assert.equal(sr.verkehr.autos.length, 4 + sr.verkehr.fernZahl());
  for (const m of ms) assert.ok(m.tut?.sitzt || sr.menschen.frei(m.x, m.z, 0.3), 'frei und draußen');   // 25.12. oder er sitzt auf einer Bank
  for (const m of ms.filter(m => !nah.includes(m))) assert.ok(Math.hypot(m.x - start.x, m.z - start.z) > 220, 'ferne Menschen weit weg');
  assert.equal(new Set(ms.slice(0, 12).map(m => m.typ)).size, 12, 'jede Figur genau einmal'); assert.ok(ms.slice(0, 12).every(m => m.farbe === 0));
  for (const f of civ()) {
    assert.ok(f.zivil && FAHRZEUGE[f.art].zivil, f.art); assert.ok(f.zivil.anker || Math.hypot(f.x - start.x, f.z - start.z) < 140);
    assert.ok(fahrzeugFrei(sr.welt.kollision, f.art, f.k, f.x, f.z, f.w), 'steht frei');
  }
  lauf().x = start.x; lauf().z = start.z; lauf().schutzT = 1e9; sr.broadcastPatch();
  const inSicht = ms.filter(m => Math.hypot(m.x - start.x, m.z - start.z) < ZOMBIE_SICHT_RADIUS - 5).length;
  assert.ok(await bis(() => raum.state.menschen.size >= inSicht && raum.state.menschen.size <= ms.length), 'Menschen beim Client: ' + raum.state.menschen.size + '/' + inSicht);
  const s = [...raum.state.menschen.values()][0]; assert.ok(Number.isFinite(vonCm(s.x)) && s.lp === 0 && s.typ < MENSCH_ARTEN.length && s.farbe === 0);
  for (const f of civ()) assert.ok(raum.state.fahrzeuge.get(String(f.k)).flags & FZ_ZIVIL);
  lauf().x = 240; lauf().z = 240; sr.broadcastPatch();
  assert.ok(await bis(() => raum.state.menschen.size < ms.length), 'ferne werden nicht übertragen');
});

test('Menschen gehen umher und fliehen vor Zombies; Zombies jagen und beißen sie; Verwandlung nach 30–60 s, erst unter der Obergrenze', () => {
  buehne();
  const m = sr.menschen.neu(platz.x, platz.z), x0 = m.x, z0 = m.z; m.steht = 0; m.versteckLust = false;   // dieser läuft nur weg
  let weit = 0; takte(600, () => { weit = Math.max(weit, Math.hypot(m.x - x0, m.z - z0)); });
  assert.ok(weit > 4, 'geht umher: ' + weit.toFixed(1));
  Object.assign(m, { x: platz.x, z: platz.z, steht: 99, ziel: null });
  const z = sr.zombies.spawn(platz.x, platz.z - 9); z.blick = 0; z.reakT = 0;
  const d0 = 9; takte(60); assert.equal(z.ziel, m.kennung, 'Zombie jagt den Menschen'); assert.ok(m.flucht > 0 && m.netzAnim === MA.rennen, 'er flieht');
  assert.ok(Math.hypot(m.x - platz.x, m.z - platz.z) > 3, 'weggelaufen'); assert.ok(d0);
  for (let i = 0; i < 1200 && !m.gebissen; i++) { if (i % 100 === 0) { z.x = m.x; z.z = m.z - 1.2; z.ziel = m.kennung; z.verloren = 0; } sr.schritt(0.05); }
  assert.ok(m.gebissen, 'gebissen'); assert.ok(m.gebissen.nach >= 30 && m.gebissen.nach <= 60, 'Zeit: ' + m.gebissen.nach);
  assert.ok(!sr.menschen.beute().has(m.kennung), 'Gebissene sind keine Ziele mehr');
  sr.zombies.liste.clear(); const ort = { x: m.x, z: m.z };
  takte(40); assert.equal(m.netzAnim, MA.liegen); assert.deepEqual({ x: m.x, z: m.z }, ort, 'liegt still');
  const alt = sr.zombies.einst.zombiesMax; sr.einst.zombiesMax = 0; m.gebissen.t = m.gebissen.nach - 0.1; takte(10);
  assert.ok(sr.menschen.liste.has(m.kennung) && sr.zombies.lebend === 0, 'Obergrenze: später');
  sr.einst.zombiesMax = alt; takte(2);
  assert.ok(!sr.menschen.liste.has(m.kennung)); assert.equal(sr.zombies.lebend, 1);
  const neu = [...sr.zombies.liste.values()][0]; assert.ok(Math.hypot(neu.x - ort.x, neu.z - ort.z) < 1 && neu.anim === ZA.aufstehen && neu.verwandelt && zombieTempoFaktor(neu.typ) >= 1);
  assert.equal(ZOMBIE_TYPEN[neu.typ], 'zr_' + MENSCH_ARTEN[m.typ].name, '0.37.0: er wird zur Zombie-Art seiner eigenen Figur (gleicher Körper, Zombiegesicht)');
  // er bleibt er selbst: Gestalt und Körpergröße im Zombie-Zustand, ein neuer Mensch bekommt eine andere Figur
  assert.deepEqual(gestaltAus(neu.aus), { typ: m.typ, farbe: m.farbe }); assert.ok(Math.abs(zombieGroesse(neu.id) - MENSCH_ARTEN[m.typ].hoehe) <= 0.04, 'Größe ' + zombieGroesse(neu.id));
  sr.zombiesAbgleichen(); assert.equal(sr.state.zombies.get(neu.id).aus, neu.aus);
  for (let i = 0; i < 11; i++) assert.notEqual(sr.menschen.neu(platz.x - 3 - i, platz.z - 12).typ, m.typ);
  for (const [k] of sr.menschen.liste) if (k !== m.kennung) sr.menschen.liste.delete(k);
  // ohne Verwandlung (0) bleiben sie liegen und verschwinden wie Leichen
  sr.einst.menschen.verwandlung = 0; const n = sr.menschen.neu(platz.x + 3, platz.z); sr.menschen.beissen(n); n.gebissen.t = 100; takte(2);
  assert.equal(n.gebissen.nach, 0); assert.ok(sr.menschen.liste.has(n.kennung) && sr.zombies.lebend === 1);
  // 20.12. Gregor: in Geretsried/Königsdorf bleiben sie dauerhaft liegen, in anderen Leveln verschwinden sie nach der Liegezeit
  const levelAlt = sr.einst.level; sr.einst.level = 'geretsried'; n.gebissen.t = sr.einst.leicheS + 1; takte(1); assert.ok(sr.menschen.liste.has(n.kennung), 'Geretsried: bleibt liegen');
  sr.einst.level = 'sonstwo'; takte(1); assert.ok(!sr.menschen.liste.has(n.kennung)); sr.einst.level = levelAlt; sr.einst.menschen.verwandlung = 60;
});

test('Wege (0.61.0): Menschen gehen zu Haus oder Ort, verschwinden dort; Neue treten abseits aus einer Haustür', { timeout: 60000 }, () => {
  buehne(); const ms = sr.menschen, netz = fussNetz(sr.welt), s = sr.welt.start[0], l = lauf(); l.x = s.x; l.z = s.z; ms.nachschub = [];
  assert.ok(netz.tueren.length > 500 && netz.orte.length > 20, `Türen ${netz.tueren.length}, Orte ${netz.orte.length}`);
  const m = ms.neuAusTuer(); assert.ok(m && m.weg.length > 5);
  const d = Math.hypot(m.x - s.x, m.z - s.z); assert.ok(d >= 40 && d <= 140, 'nicht direkt beim Spieler: ' + d.toFixed(0));
  const ende = m.weg.at(-1), weit = Math.hypot(ende[0] - m.x, ende[1] - m.z); assert.ok(weit >= 69 && weit <= 281, 'echtes Ziel: ' + weit.toFixed(0));
  let letzt, i = 0; for (; i < 12000 && ms.liste.has(m.kennung); i++) { letzt = [m.x, m.z]; l.x = m.x + 30; l.z = m.z; ms.schritt(0.05); }
  assert.ok(!ms.liste.has(m.kennung), 'angekommen und hineingegangen'); assert.ok(Math.hypot(letzt[0] - ende[0], letzt[1] - ende[1]) < 2, 'am Ziel');
  assert.equal(ms.nachschub.length, 1); l.x = s.x; l.z = s.z; for (let k = 0; k < 400 && !ms.liste.size; k++) ms.schritt(0.05);
  assert.equal(ms.liste.size, 1, 'jemand Neues kommt nach');
  ms.liste.clear(); l.x = -200; l.z = 200; const fern = ms.neu(platz.x, platz.z); fern.steht = 99; ms.weitT = 0; if (Math.hypot(fern.x + 200, fern.z - 200) > 260) { ms.schritt(0.05); assert.ok(!ms.liste.has(fern.kennung), 'weit weg von allen: macht Platz'); }
});

test('Verkehr (0.61.0): überwiegend Pkw, höchstens jedes achte Auto ein Transporter', () => {
  buehne(); sr.verkehr.aufstellen();
  for (const l of [civ().filter(f => !f.zivil.anker), civ().filter(f => f.zivil.anker)]) assert.ok(l.filter(f => f.art === 'sprinter').length <= Math.ceil(l.length / 8), l.map(f => f.art).join());
  assert.ok(civ().every(f => f.art !== 'opel'), 'der Wrack-artige Opel parkt nur');
  const alle = sr.fahr.liste.filter(f => FAHRZEUGE[f.art].zivil); assert.equal(new Set(gemischt(alle)).size, alle.length);
});

test('Verstecken (0.61.0): hinter Busch oder Baum in die Hocke, unsichtbar für ferne Zombies, entdeckt aus der Nähe, danach wieder heraus', () => {
  buehne(); const ms = sr.menschen, v = sr.welt.deckungen.find(q => !q.baum && ms.frei(q.x, q.z + 6) && ms.frei(q.x, q.z + q.r + 0.45) && ms.frei(q.x, q.z - 10));
  const m = ms.neu(v.x, v.z + 6); m.steht = 99; m.versteckLust = true;
  const z = sr.zombies.spawn(v.x, v.z - 10), halt = () => { z.x = v.x; z.z = v.z - 10; z.blick = 0; z.ziel = null; };
  sr.welt.kollision.sichtfrei = ((alt) => (sr.sichtAlt = alt, () => true))(sr.welt.kollision.sichtfrei);
  try { for (let i = 0; i < 200 && !m.versteckt; i++) { halt(); ms.schritt(0.05); } } finally { sr.welt.kollision.sichtfrei = sr.sichtAlt; }
  assert.ok(m.versteckt, 'hockt'); assert.equal(m.netzAnim, MA.ducken); assert.ok(!ms.beute().has(m.kennung), 'wird nicht gejagt');
  const t = m.versteck; assert.ok(Math.hypot(t.x - z.x, t.z - z.z) > Math.hypot(t.vx - z.x, t.vz - z.z), 'Busch zwischen ihm und dem Zombie');
  z.x = m.x + 2; z.z = m.z; ms.schritt(0.05); assert.ok(!m.versteckt && !m.versteck && ms.beute().has(m.kennung), 'entdeckt');
  sr.zombies.liste.clear(); m.versteck = { x: m.x, z: m.z, vx: m.x, vz: m.z - 1, t: 0, ruhe: 0, hockt: 1 }; m.versteckt = true; m.flucht = 0;
  for (let i = 0; i < 200; i++) ms.schritt(0.05); assert.ok(!m.versteck && !m.versteckt && m.netzAnim !== MA.ducken, 'ohne Gefahr wieder heraus');
});

test('Hilferufe (0.40.0): Fliehende rufen alle 4–6 s, hörbar nur für Clients im Umkreis von 70 m (Nachricht hr in cm)', () => {
  buehne();
  const m = sr.menschen.neu(platz.x, platz.z); m.steht = 99; m.versteckLust = false;
  // Umkreis: nur der nahe Client bekommt 'hr' (Laufdaten nur ergänzt, nicht ersetzt)
  const nah = [], fern = [], alt = sr.clients;
  sr.clients = [{ sessionId: 'nah', send: (t, d) => nah.push([t, d]) }, { sessionId: 'fern', send: (t, d) => fern.push([t, d]) }];
  sr.lauf.set('nah', { x: platz.x + 30, z: platz.z }); sr.lauf.set('fern', { x: platz.x + 200, z: platz.z });
  try {
    const art = w => MENSCH_ARTEN.findIndex(a => a.name.startsWith('frau') === w);
    m.typ = art(false); m.rufN = 0; sr.menschen.hilferuf(m);   // Männer: jeder zweite Ruf mit Stimme und Text ('sag')
    assert.equal(nah.length, 1); assert.equal(nah[0][0], 'sag'); assert.equal(SAETZE[nah[0][1][0]].art, 'hilfe'); assert.equal(STIMMEN[nah[0][1][1]], 'm', 'Stimme passt zur Figur');
    assert.deepEqual(nah[0][1].slice(2), [Math.round(m.x * 100), Math.round(m.z * 100)]); nah.length = 0;
    sr.menschen.hilferuf(m);
    assert.equal(nah.length, 1); assert.equal(nah[0][0], 'hr'); assert.deepEqual(nah[0][1], [Math.round(m.x * 100), Math.round(m.z * 100)], 'Format [x cm, z cm]'); nah.length = 0;
    m.typ = art(true); m.rufN = 0; sr.menschen.hilferuf(m); sr.menschen.hilferuf(m);   // 0.84.3: Frauen abwechselnd mit Stimme und der echten Aufnahme
    assert.deepEqual(nah.map(n => n[0]), ['sag', 'hr']); assert.equal(STIMMEN[nah[0][1][1]], 'w', 'Frauenstimme');
    assert.equal(fern.length, 0, 'zu weit weg: nichts gesendet (beide Rufe)');
  } finally { sr.clients = alt; sr.lauf.delete('nah'); sr.lauf.delete('fern'); }
  // Takt: während der Flucht höchstens alle 4–6 s
  let n = 0; const orig = sr.menschen.hilferuf; sr.menschen.hilferuf = () => { n++; };
  try {
    const z = sr.zombies.spawn(platz.x, platz.z - 9); z.blick = 0; z.reakT = 0;
    for (let i = 0; i < 400; i++) { z.x = m.x; z.z = m.z - 6; z.ziel = m.kennung; z.verloren = 0; sr.schritt(0.05); }   // 20 s
    assert.ok(n >= 2 && n <= 5, 'etwa alle 4–6 s: ' + n);
  } finally { sr.menschen.hilferuf = orig; }
});

test('Ein Spieler direkt daneben und ein Treffer lenken den Zombie vom Menschen ab', () => {
  buehne();
  const m = sr.menschen.neu(platz.x, platz.z + 6), z = sr.zombies.spawn(platz.x, platz.z); z.blick = 0; z.reakT = 0; z.ziel = m.kennung; z.zuletzt = { x: m.x, z: m.z, e: 0 };
  sr.zombies.treffer(z, 1, platz.x - 5, platz.z, sid); assert.equal(z.ziel, sid);
  z.ziel = m.kennung; z.taumelT = 0; z.liegt = null; const l = lauf(), x = z.x, y = z.z; l.x = x + 1; l.z = y + 2; takte(12, () => { z.x = x; z.z = y; z.blick = 0; }); assert.equal(z.ziel, sid);
});

test('Spieler und Bots verletzen keine Menschen: Schüsse und Schläge gehen vorbei, Fahrzeuge schieben sie beiseite, Bots schießen nicht hindurch', () => {
  buehne();
  const l = lauf(); l.x = platz.x; l.z = platz.z; l.ebene = 0;
  const m = sr.menschen.neu(platz.x, platz.z + 1.2); m.steht = 99;
  const o = [l.x, sr.welt.gelaende.hoeheAn(l.x, l.z, 0) + 1.5, l.z];
  const r = schiessen(sr, sid, [...o, 0, -0.1, 0.995, 1, 0]); assert.ok(!r.grund || r.grund !== 'ungueltig'); assert.equal(r.treffer?.length ?? 0, 0);
  sr.schlagen(sid, 0); assert.ok(sr.menschen.liste.has(m.kennung) && !m.gebissen);
  // Bot-Probe: Zombie hinter dem Menschen
  m.z = platz.z + 4; const z = sr.zombies.spawn(platz.x, platz.z + 8);
  l.w.aktiv = 1; assert.ok(l.w.plaetze[0], 'Pistole'); assert.equal(schussbahn(sr, sid, l, z), null, 'Mensch im Weg');
  m.x += 4; assert.ok(schussbahn(sr, sid, l, z), 'Bahn frei');
  // Fahrzeug eines Spielers
  sr.zombies.liste.clear();
  const pz = sr.fahr.liste.find(f => f.art === 'leopard'); Object.assign(pz, { x: platz.x - 6, z: platz.z, w: 0, v: 6 });
  sr.welt.kollision.hind.versetze(pz.k, pz.x, pz.z, 0); m.x = pz.x + FAHRZEUGE.leopard.b / 2 + 0.1; m.z = pz.z + 1; sr.fahr.wirkung(pz);
  assert.ok(sr.menschen.liste.has(m.kennung) && !m.gebissen && sr.fahr.abstand(pz, m.x, m.z) > 0.2, 'beiseite, unverletzt');
  pz.v = 0; Object.assign(pz, { x: sr.welt.autos[pz.k].x, z: sr.welt.autos[pz.k].z, w: sr.welt.autos[pz.k].w }); sr.welt.kollision.hind.versetze(pz.k, pz.x, pz.z, pz.w);
});

test('Zivilautos fahren, halten vor Spielern, überfahren Zombies; nicht zu übernehmen und nicht plattzuwalzen', { timeout: 60000 }, () => {
  buehne(); sr.verkehr.aufstellen(); assert.equal(sr.verkehr.autos.length, 4 + sr.verkehr.fernZahl());
  // fern aller Figuren fahren Zivilautos nur alle 0,5 s (≤ 5,5 m bei Fluchttempo, 0.45.0): Sprung = ab 6 m
  const wege = new Map(civ().map(f => [f.k, { x: f.x, z: f.z, m: 0 }])); let drin = 0, n = 0, versetzt = 0;
  const hin = sr.verkehr.hinstellen; sr.verkehr.hinstellen = (...a) => { const r = hin.apply(sr.verkehr, a); if (r) versetzt++; return r; };   // festgefahren: außer Sicht neu aufgestellt
  let spruenge = 0;
  takte(1200, i => { for (const f of civ()) { const w = wege.get(f.k), d = Math.hypot(f.x - w.x, f.z - w.z); if (d < 6) w.m += d; else spruenge++; w.x = f.x; w.z = f.z; if (i % 20 === 0) { n++; if (!fahrzeugFrei(sr.welt.kollision, f.art, f.k, f.x, f.z, f.w)) drin++; } } });
  sr.verkehr.hinstellen = hin; assert.ok(spruenge <= versetzt && versetzt <= 2, `Sprünge nur beim Neuaufstellen: ${spruenge}/${versetzt}`);
  for (const [k, w] of wege) assert.ok(w.m > 40, `Auto ${k} fährt: ${w.m.toFixed(0)} m in 60 s`);
  assert.ok(drin <= n * 0.08, `fast nie in einem Hindernis: ${drin}/${n}`);
  // ein fahrendes Auto, Spieler mitten auf der Bahn
  const f = civ()[0]; for (let i = 0; i < 1200 && !(f.v > 5 && f.zivil.bahn && f.zivil.bahn.lang - f.zivil.s > 30); i++) sr.schritt(0.05);
  assert.ok(f.v > 5, 'in Fahrt');
  const p = sr.verkehr.pose(f.zivil, f.zivil.s + 22, f.zivil.quer), l = lauf(); l.x = p.x; l.z = p.z; l.lp = 100; l.schutzT = 0;
  let nah = Infinity; takte(80, () => { l.x = p.x; l.z = p.z; nah = Math.min(nah, sr.fahr.abstand(f, l.x, l.z)); });
  assert.ok(nah > 0.3 && l.lp === 100, 'hält Abstand: ' + nah.toFixed(2));
  l.x = -200; l.z = 200;
  // Einsteigen, Kanone, Walzen
  const q = sr.fahr.platzNeben(f); l.x = q.x; l.z = q.z; l.schutzT = 1e9; f.v = 0; assert.equal(sr.fahr.einsteigen(sid, f.k), false); assert.equal(sr.fahr.plattmachen(f, 2), false); assert.equal(sr.welt.kollision.hind.liste[f.k].weich, false);
  if (sr.behaelter.liste.has('a' + f.k)) { l.x = f.x; l.z = f.z - 0.5; assert.equal(sr.behaelter.oeffnen(sid, 'a' + f.k), false, 'Kofferraum tabu'); }
  // Zombie vor dem rollenden Auto
  l.x = -200; l.z = 200; const z = sr.zombies.spawn(f.x + Math.sin(f.w) * 2.4, f.z + Math.cos(f.w) * 2.4), lp = z.lp; f.v = 8; sr.fahr.wirkung(f); assert.ok(z.lp < lp, 'überfahren');
  // Client: kein Einsteigen angeboten, Panzer-Vorhersage fährt nicht hindurch
  const netz = { id: 'ich', ereignis: {} }, kl = new FahrNetz(netz, sr.welt.kollision, sr.welt.gelaende, sr.welt.autos);
  assert.equal(C_ZIVIL, FZ_ZIVIL); sr.fahr.abgleich(); kl.zustand({ fahrzeuge: new Map([[String(f.k), f.schema]]) }, 1);
  assert.ok(kl.zivil(f.k) && kl.naechstes(f.x, f.z, 3)?.k !== f.k);
});

test('Stehendes Zivilauto: Zombies trommeln, brechen die Scheibe, der Fahrer wird herausgezogen und verwandelt sich; neues Spiel setzt alles zurück', { timeout: 60000 }, () => {
  buehne(); sr.verkehr.aufstellen();
  const f = civ()[0]; sr.verkehr.versetzen(f, platz.x, platz.z, 0); f.zivil.pause = 999;
  const zs = [0, 1, 2].map(i => { const w = Math.PI / 2 + i * 2.1, z = sr.zombies.spawn(f.x + Math.sin(w) * 5, f.z + Math.cos(w) * 5); z.blick = w + Math.PI; z.reakT = 0; return z; });
  for (const andere of civ().slice(1)) andere.zivil.pause = 999;
  let trommelt = false;
  for (let i = 0; i < 600 && f.zivil; i++) { f.zivil.pause = 999; f.zivil.schreck = 99; sr.schritt(0.05); trommelt ||= zs.some(z => z.trommelt); }   // der Fahrer ist starr vor Schreck
  assert.ok(trommelt, 'sie trommeln'); assert.equal(f.glas, 1); assert.equal(f.zivil, null, 'herausgezogen');
  const m = [...sr.menschen.liste.values()].find(q => q.gebissen); assert.ok(m && sr.fahr.abstand(f, m.x, m.z) < 6, 'liegt neben dem Auto'); assert.ok(MENSCH_ARTEN[m.typ] && m.farbe !== undefined);
  assert.equal(sr.welt.kollision.hind.liste[f.k].weich, true);
  // neues Spiel
  const k = f.k; sr.neuesSpiel(); sr.zombies.nachschubAn = false;
  assert.equal(sr.menschen.liste.size, 12 + sr.menschen.fernZahl()); assert.ok([...sr.menschen.liste.values()].every(q => !q.gebissen));
  assert.equal(sr.verkehr.autos.length, 4 + sr.verkehr.fernZahl()); assert.ok(civ().every(a => a.zivil && !a.platt && a.glas === 0)); assert.ok(sr.fahr.liste[k].glas === 0);
  sr.fahr.abgleich(); assert.ok(civ().every(a => a.schema.flags & FZ_ZIVIL && !(a.schema.flags & FZ_PLATT)));
});

test('Fliehende Fahrer geben Gas; Einstellungen 0 räumt Menschen und Autos ab (Autos zurück auf ihre Parkplätze)', () => {
  buehne(); sr.verkehr.aufstellen(); const f = civ()[0];
  f.zivil.pause = 999; f.angriffBis = sr.zombies.zeit + 999; takte(100); assert.ok(f.zivil.pause <= 0 || f.v !== 0, 'fährt los');
  f.angriffBis = 0;
  const benutzt = [...sr.verkehr.autos], vorher = structuredClone({ ...sr.einst.menschen });
  sr.menschen.aufstellen(12);
  sr.einst.menschen = { anzahl: 0, autos: 0, verwandlung: 60 }; sr.einstellungenGeaendert({ ...sr.einst, menschen: vorher });
  assert.equal(sr.menschen.liste.size, 0); assert.equal(sr.verkehr.autos.length, 0);
  for (const k of benutzt) { const g = sr.fahr.liste[k], a = sr.welt.autos[k]; assert.ok(!g.zivil && g.x === a.x && g.z === a.z); }
  sr.einst.menschen = vorher; sr.einstellungenGeaendert({ ...sr.einst, menschen: { anzahl: 0, autos: 0 } });
  assert.equal(sr.menschen.liste.size, 12 + sr.menschen.fernZahl()); assert.equal(sr.verkehr.autos.length, 4 + sr.verkehr.fernZahl());
});

test('Umschwenken (0.64.0): Geräusch, Horde oder Fahrer → naher Spieler zu Fuß, auch im Rücken; still erst aus der Nähe', () => {
  const frei = { sichtfrei: () => true }, sp = { x: 0, z: -8, anim: 'gehen' };
  const z = () => ({ x: 0, z: 0, blick: 0, punkt: { x: 0, z: 50 }, ziel: null });
  const ctx = (extra = {}, k = frei) => ({ spieler: new Map([['s1', sp], ...Object.entries(extra)]), kollision: k, zeit: 0 });
  let a = z(); assert.equal(umschwenken(a, ctx()), true); assert.equal(a.ziel, 's1'); assert.equal(a.punkt, null);
  assert.equal(umschwenken(z(), ctx({}, { sichtfrei: () => false })), false, 'Wand dazwischen');
  sp.anim = 'stehen'; assert.equal(umschwenken(z(), ctx()), false, 'steht still in 8 m'); sp.z = -3; assert.equal(umschwenken(z(), ctx()), true);
  sp.anim = 'rennen'; sp.z = -8; sp.versteckt = true; assert.equal(umschwenken(z(), ctx()), false); sp.versteckt = null;
  a = { ...z(), punkt: null, ziel: 'fahrer' }; assert.equal(umschwenken(a, ctx({ fahrer: { x: 0, z: 20, fz: 3 } })), true, 'lässt vom Auto ab'); assert.equal(a.ziel, 's1');
  a = { ...z(), punkt: null, ziel: 's2' }; assert.equal(umschwenken(a, ctx({ s2: { x: 0, z: 20 } })), false, 'bleibt beim Spieler zu Fuß');
  assert.equal(umschwenken({ ...z(), punkt: null }, ctx()), false, 'bloß wandernd: wie bisher nur Sehen');
});

test('0.66.0: Insassen verlassen das Auto und laufen weg, das leere Auto ist fahrbar, später kommt Ersatz', () => {
  buehne(); sr.verkehr.aufstellen(); const f = civ()[0];
  sr.verkehr.versetzen(f, platz.x, platz.z, 0); f.zivil.pause = 999;
  sr.einst.menschen.flucht = 100;
  try {
    sr.zombies.spawn(f.x, f.z + 6);
    for (let i = 0; i < 40 && f.zivil; i++) sr.verkehr.fahre(f, 0.1);
    assert.equal(f.zivil, null, 'verlassen');
    const leute = [...sr.menschen.liste.values()]; assert.ok(leute.length >= 1 && leute.length <= 3, 'Insassen: ' + leute.length);
    assert.ok(leute.every(m => m.flucht > 0 && m.zusatz && !m.gebissen && sr.fahr.abstand(f, m.x, m.z) < 6));
    const l = lauf(), q = sr.fahr.platzNeben(f); l.x = q.x; l.z = q.z; assert.notEqual(sr.fahr.einsteigen(sid, f.k), false, 'fahrbar');
    sr.fahr.aussteigen(sid, true); l.x = -200; l.z = 200;
    assert.equal(sr.verkehr.nachschub.length, 1); const vorher = civ().filter(a => a.zivil).length;
    sr.zombies.liste.clear(); sr.verkehr.nachschub[0].ab = 0; sr.verkehr.schritt();
    assert.equal(civ().filter(a => a.zivil).length, vorher + 1, 'Ersatz');
  } finally { sr.einst.menschen.flucht = 0; }
});

test('0.66.0: Angefahrene Zombies werden Kriecher; ein Kriecher übersteht kein zweites Mal, schnell Angefahrene sind tot', () => {
  buehne(); sr.verkehr.aufstellen(); const f = civ()[0]; sr.verkehr.versetzen(f, platz.x, platz.z, 0); f.zivil.pause = 999;
  const ki = sr.einst.ki, alt = ki.trefferfolgen, rnd = sr.zombies.rnd; ki.trefferfolgen = true; sr.zombies.rnd = () => 0.1;
  const typ = sr.zombies.arten().find(t => zombieTempoFaktor(t) >= 1);
  const vorn = () => sr.zombies.spawn(f.x, f.z + 2.4, typ);
  try {
    let z = vorn(); f.v = 11; sr.fahr.wirkung(f); assert.ok(!z.tot && z.kriecht && z.liegt && z.lp > 0, 'Kriecher');
    z.fzT = 0; z.x = f.x; z.z = f.z + 2.4; f.v = 4; sr.fahr.wirkung(f); assert.ok(z.tot, 'zweites Mal');
    sr.zombies.liste.clear(); z = vorn(); f.v = 20; sr.fahr.wirkung(f); assert.ok(z.tot, 'zu schnell');
  } finally { ki.trefferfolgen = alt; sr.zombies.rnd = rnd; sr.zombies.liste.clear(); f.v = 0; }
});

test('0.86.0 Gefecht: Zivilisten werfen sich hin, flüchten durch eine Haustür, ducken sich in Deckung; bei Lärm kommt niemand heraus', { timeout: 60000 }, async () => {
  const { KRIEG } = await import('../server/menschen.mjs');
  buehne(); const ms = sr.menschen, alt = sr.einst.spielart, rnd = ms.rnd; sr.einst.spielart = 'gefecht';
  try {
    const l = lauf(); l.x = platz.x + 60; l.z = platz.z;
    // 1) Einschlag 10 m daneben: hinwerfen (Bauchlage), nach einigen Sekunden aufstehen und weg
    const a = ms.neu(platz.x, platz.z); a.steht = 99; ms.knall(platz.x + 10, platz.z, 40);
    ms.schritt(0.05); assert.ok(a.liegt, 'wirft sich hin'); assert.equal(a.netzAnim, MA.deckung);
    const x0 = a.x; for (let i = 0; i < 20 * KRIEG.liegen[0] - 10; i++) ms.schritt(0.05); assert.ok(a.liegt && Math.abs(a.x - x0) < 0.01, 'bleibt liegen');
    for (let i = 0; i < 20 * (KRIEG.liegen[1] - KRIEG.liegen[0] + 1); i++) ms.schritt(0.05); assert.ok(!a.liegt, 'steht wieder auf');
    for (let i = 0; i < 60 && ms.liste.has(a.kennung); i++) ms.schritt(0.05);
    if (ms.liste.has(a.kennung)) assert.ok(a.x < x0 - 1 || a.zuflucht, 'läuft vom Einschlag weg: ' + (a.x - x0).toFixed(1));
    ms.liste.clear();
    // 2) Schüsse weiter weg: zur nächsten Haustür (weg vom Knall) und hinein
    ms.rnd = () => 0.9;   // niemand wirft sich zufällig hin
    const netz = fussNetz(sr.welt); let b = null, t = null;
    for (const q of netz.tueren) {
      for (let w = 0; w < 8 && !b; w++) { const x = q.x + Math.sin(w) * 14, z = q.z + Math.cos(w) * 14; if (ms.frei(x, z)) { b = ms.neu(x, z); t = q; } }
      if (b) { b.steht = 99; const dx = b.x - t.x, dz = b.z - t.z, d = Math.hypot(dx, dz); ms.knall(b.x + dx / d * 30, b.z + dz / d * 30, 60, false); if (b.zuflucht) break; ms.liste.clear(); b = null; }
    }
    assert.ok(b?.zuflucht, 'rennt zu einer Haustür');
    let rennt = false; for (let i = 0; i < 1200 && ms.liste.has(b.kennung); i++) { l.x = b.x + 60; l.z = b.z; ms.schritt(0.05); rennt ||= b.netzAnim === MA.rennen; }
    assert.ok(rennt, 'rennt'); assert.ok(!ms.liste.has(b.kennung), 'ist im Haus verschwunden');
    // 3) solange es kracht, kommt niemand neu heraus
    ms.nachschub = [ms.zeit]; const n = ms.liste.size; for (let i = 0; i < 40; i++) ms.schritt(0.05);
    assert.equal(ms.liste.size, n, 'niemand Neues während der Unruhe'); assert.equal(ms.nachschub.length, 1);
    // 4) keine Tür erreichbar: Deckung hinter Busch oder Baum, bleibt dort, solange es kracht
    const v = sr.welt.deckungen.find(q => ms.frei(q.x, q.z + 6) && ms.frei(q.x, q.z + q.r + 0.45));
    const c = ms.neu(v.x, v.z + 6); c.steht = 99; const tf = ms.tuerFlucht; ms.tuerFlucht = () => false;
    try { ms.knall(v.x, v.z - 25, 60, false); } finally { ms.tuerFlucht = tf; }
    assert.ok(c.versteck?.krieg, 'in Deckung');
    for (let i = 0; i < 20 * 20; i++) { if (i % 100 === 0) ms.knall(v.x, v.z - 40, 60, false); ms.schritt(0.05); }
    assert.ok(c.versteckt && c.netzAnim === MA.ducken, 'hockt in Deckung, solange geschossen wird');
  } finally { sr.einst.spielart = alt; ms.rnd = rnd; ms.unruheBis = 0; }
});

test('26.12. Kertsch: gedeckte Kleidung, mehr Zivilisten, eigene Werte bleiben', () => {
  const arten = zivilArten('kertsch'), da = [];
  for (let i = 0; i < 60; i++) da.push(gestaltWaehlen(da, Math.random, arten, 'kertsch'));
  for (const g of da) { assert.ok(g.farbe > MENSCH_ARTEN[g.typ].farben.length, 'nie Original oder bunt'); assert.ok(GEDECKT.includes(farbton(g.typ, g.farbe))); assert.deepEqual(gestaltAus(gestaltCode(g.typ, g.farbe)), g); }
  assert.equal(new Set(da.map(g => g.typ + ':' + g.farbe)).size, da.length, 'keine zwei gleich');
  assert.ok(gestaltCode(MENSCH_ARTEN.length - 1, MENSCH_ARTEN.at(-1).farben.length + GEDECKT.length) <= 255);
  assert.equal(gestaltWaehlen([], () => 0, zivilArten('geretsried'), 'geretsried').farbe, 0, 'andere Level unverändert'); assert.equal(farbton(0, 1), MENSCH_ARTEN[0].farben[0]); assert.equal(farbton(0, 0), undefined);
  const g = grundwerte(); assert.equal(g.zombies.level.kertsch.menschen, 19); assert.equal(g.zombies.level.geretsried.menschen, 12); assert.equal(g.zombies.level.koenigsdorf.menschen, 12);
  const alt = n => ({ zombies: { level: { kertsch: { menschen: n }, geretsried: { menschen: 12 } } } });
  assert.equal(menschenUmstellen(alt(12)).zombies.level.kertsch.menschen, 19, 'alte Vorgabe'); assert.equal(menschenUmstellen(alt(12)).zombies.level.geretsried.menschen, 12);
  assert.equal(menschenUmstellen(alt(7)).zombies.level.kertsch.menschen, 7, 'eigener Wert'); assert.equal(menschenUmstellen({ ...alt(12), menschenStand: 1 }).zombies.level.kertsch.menschen, 12, 'nur einmal');
  assert.equal(bereinige(alt(5), g).zombies.level.kertsch.menschen, 5);
});

test('26.12. Kertsch: fern bevorzugt hinter unserer Linie', () => {
  const system = level => {
    const raum = { einst: { level, spielart: 'gefecht' }, gegner: { front: { x: 0, z: 0, d: 100, k: null } } };
    return Object.assign(Object.create(MenschenSystem.prototype), { raum });
  };
  const punkte = [[-200, 0], [500, -500], [-500, 500]];
  assert.ok(system('kertsch').hinten(punkte).length < punkte.length && system('kertsch').hinten(punkte).length > 0);
  assert.equal(system('geretsried').hinten(punkte), punkte);
});
