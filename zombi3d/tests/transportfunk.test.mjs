// 25.12. Gesprochene Funksprüche (client/transportfunk.mjs): jeder Funktext aus A400M, Trupps und Frachter (LVL3 Kertsch) findet vorhandene Dateien.
// Die Texte kommen aus den echten Serverklassen mit Attrappen; neue funk(…)-Aufrufe fallen über die Zählung auf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { transportTeile } from '../client/transportfunk.mjs';
import { Transportflug } from '../server/transportflug.mjs';
import { Vorposten } from '../server/vorposten.mjs';
import { SchiffSystem, VERSENKEN } from '../server/schiff.mjs';
import { LANDEBAHN, mass } from '../gemeinsam/transportflug.mjs';
import { LADUNGEN } from '../gemeinsam/hafen.mjs';
import { VP } from '../gemeinsam/vorposten.mjs';
import { feldzugText } from '../gemeinsam/feldzug.mjs';

const wurzel = path.join(import.meta.dirname, '..'), toene = path.join(wurzel, 'client/toene');
const sammler = () => { const texte = []; return { texte, clients: [{ sessionId: 'a', send: (typ, m) => texte.push(typ === 'funk' ? m[0] : m) }], lauf: new Map(), broadcast() {}, onMessage() {} }; };
function pruefe(texte) {
  assert.ok(texte.length);
  for (const t of texte) {
    const teile = transportTeile(t); assert.ok(teile, `ohne Aufnahme: ${t}`);
    for (const d of teile) assert.ok(fs.existsSync(path.join(toene, d)), `${d} fehlt (${t})`);
  }
}

test('Zahl der Funkaufrufe: neue Sprüche auch vertonen', () => {
  const n = f => fs.readFileSync(path.join(wurzel, 'server', f), 'utf8').match(/funk\(this|this\.aus\(v, [`$]/g).length;
  assert.deepEqual([n('transportflug.mjs'), n('vorposten.mjs'), n('schiff.mjs'), n('landebahn.mjs')], [8, 12, 3, 4]);
});

test('A400M Atlas 5-4: beide Gebiete mit Landebahn', () => {
  for (const level of Object.keys(LANDEBAHN)) {
    const raum = Object.assign(sammler(), { einst: { spielart: 'gefecht', level }, welt: { gelaende: { terrainAn: () => 5 }, meta: { groesse: 1800 } } });
    const T = new Transportflug(raum, () => 0.1);
    for (const einflug of LANDEBAHN[level].einflug ? [true, false] : [false]) { T.f = null; assert.ok(T.starten(einflug)); }
    T.f.ereignis.add('laden'); T.f.fk = [true, false]; T.verstaerkung = () => {}; T.nachschub = () => {}; raum.gegner = null;
    T.fliegerfaust = () => { T.f.trefferMeldung = T.f.t + 1; }; 
    for (let t = 0; T.f && t < 900; t += 0.5) T.schritt(0.5);
    assert.ok(raum.texte.some(t => t.includes(`${mass(LANDEBAHN[level]).soldaten} Mann`)));
    assert.ok(raum.texte.some(t => t.includes('Treffer am Triebwerk')));
    pruefe(raum.texte);
  }
  const s = sammler(); Transportflug.prototype.fliegerfaust.call({ raum: Object.assign(s, { gegner: { front: null } }) }, 0);   // ohne Front kein Spruch
  pruefe(['📻 Funk: Atlas 5-4: Raketenstart! Täuschkörper raus!']);
});

test('Trupps Adler, Biber, Dachs, Falke: alle Meldungen', () => {
  for (const art of VP.arten) {
    const raum = sammler(), V = Object.create(Vorposten.prototype);
    Object.assign(V, { raum, rnd: () => 0.5, liste: [], pkt: () => 'Pkt 0719', senden() {}, kollision() {}, bautrupp() {}, leute: () => [] });
    const name = { haus: 'Adler', stuetzpunkt: 'Biber', verband: 'Dachs', rampe: 'Falke' }[art];
    const neu = o => ({ art, name, x: 0, z: 0, seit: 0, bau: 0, leerT: 0, versuche: 0, trupps: [1, 2, 3, 4].map(() => ({})), phase: 'anmarsch', ...o });
    V.gelandet(neu());
    V.kommen(neu(), 1);   // meldet sich nicht mehr
    const haus = art === 'haus';
    if (haus) {
      const h = { k: 1, nr: 1 }, m = [{ x: 0, z: 0, trupp: null }, { x: 0, z: 0 }];
      raum.haeuserkampf = { liste: [], insassen: () => [], starten: () => null };
      raum.welt = { innen: { hausAn: () => -1 } }; raum.gegner = { besetzt: new Set(), soldaten: () => [] };
      V.stuermen(neu({ h, sturm: {}, versuche: VP.versuche }), m);   // Sturm gescheitert
      V.stuermen(neu({ h, versuche: VP.versuche }), m);              // kein Durchkommen
      V.stuermen(neu({ h, seit: VP.frist + 1 }), []);                // vielleicht schon „da“ bei leerem Trupp
      V.stuermen(neu({ h: { ...h }, seit: VP.frist + 1 }), [{ x: 999, z: 999 }, { x: 999, z: 999 }]);   // kommen nicht durch
      V.besetzen(neu({ h }), []);
      V.sammeln = () => {}; V.halten(neu({ h }), VP.verlust.s + 1);
    } else {
      raum.lauf = new Map(); const da = [{ x: 0, z: 0, baut: {} }, { x: 0, z: 0, baut: {} }];
      V.leute = () => da; V.kommen(neu(), 1);                        // sind da, bauen auf
      V.leute = () => []; V.kommen(neu({ seit: VP.frist + 1, trupps: [{}] }), 1);
      V.leute = () => [{ x: 999, z: 999 }, { x: 999, z: 999 }]; V.kommen(neu({ seit: VP.frist + 1 }), 1);
      raum.nachschub = { kiste: () => ({}), senden() {} }; V.leute = () => []; V.fertig(neu({ w: 0 }));
      raum.gegner = { soldaten: () => Array.from({ length: VP.verlust.mann }, () => ({ x: 0, z: 0 })) }; V.sammeln = () => {}; V.halten(neu({ phase: 'steht' }), VP.verlust.s + 1);
    }
    for (const wort of haus ? ['gelandet', 'meldet sich', 'Sturm', 'Durchkommen', 'Brechen ab', 'unserer Hand', 'verloren'] : ['gelandet', 'meldet sich', 'wir bauen auf', 'Brechen ab', art === 'rampe' ? 'einsatzbereit' : 'steht', 'überrannt'])
      assert.ok(raum.texte.some(t => t.includes(wort)), `${art}: „${wort}“ nicht ausgelöst`);
    pruefe(raum.texte);
  }
});

test('Landebahn: Feindpanzer, Trupp Luchs, Wrack, Durchstarten, Sprengung (server/landebahn.mjs)', () => {
  pruefe(['Hier Atlas 5-4. Feindpanzer an der Landebahn beim Pkt 0109, wir warten in der Luft. Räumt ihn weg. Ende.', 'Trupp Luchs, Panzerabwehr: Feindpanzer beim Pkt 0109 erkannt, wir greifen an. Ende.', 'Trupp Luchs: Der Feindpanzer ist zerstört, die Landebahn ist frei. Ende.',
    'Achtung, wir sprengen das Wrack auf der Landebahn! Abstand halten. Ende.', 'Hier Atlas 5-4. Auf der Landebahn liegt ein Wrack, wir landen daneben. Ende.', 'Atlas 5-4: Die Bahn ist nicht frei, wir starten durch und kommen noch einmal. Ende.'].map(t => '📻 Funk: ' + t));
});

test('Frachter: Leinen, Ladungen, scharf, Rumpf, Ende', () => {
  const raum = sammler(), S = Object.create(SchiffSystem.prototype);
  Object.assign(S, { raum, senden() {}, verstaerkung() {}, phase: 'kampf', gewarnt: 0, wellen: 1e9, sendT: 1e9, rest: 0, ladungen: LADUNGEN.map(() => 0) });
  Object.defineProperty(S, 'zeitGesamt', { value: VERSENKEN.minuten * 60 });
  for (const w of VERSENKEN.warnen) { S.rest = w + 0.1; S.schritt(0.2); }
  assert.equal(raum.texte.length, VERSENKEN.warnen.length);
  for (const erste of [0, 1, 2]) {   // jede Ladung einmal als erste und als zweite
    S.phase = 'kampf'; S.ladungen = LADUNGEN.map(() => 0);
    for (let j = 0; j < 3; j++) S.ladungFertig('a', (erste + j) % 3);
  }
  S.phase = 'kampf'; S.scharf(4, 'Der Rumpf ist aufgerissen, der Frachter sinkt! Weg vom Kai! Ende.');
  const ende = [`Sieg! ${feldzugText('kertsch').sieg.zerschlagen} Gut gemacht. Ende.`, 'Das Schiff ist ausgelaufen, der Feind ist über See entkommen. Rückzug! Ende.'];
  pruefe([...raum.texte, ...ende.map(t => '📻 Funk: ' + t)]);
});

test('Anderes bleibt ohne Bausteine', () => { for (const t of ['📻 Funk: Alle Aufträge erfüllt. Ende.', 'Trupp Adler', undefined]) assert.equal(transportTeile(t), null); });
