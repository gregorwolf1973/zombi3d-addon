// 23.12. Gregor: „viel zu viele Geräusche zum Auswählen, die meisten passen gar nicht“ – je Geräusch wenige benannte Fassungen (gemeinsam/toene.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TON_KATALOG, TON_IDS, TON_VORGABE, TON_FASSUNGEN, TON_FEST, TON_MUSIK, DATEI_RE, MITGELIEFERT, fassungenVon, tonWahl, bereinigeToene, toeneZuordnen, eigeneDateien } from '../gemeinsam/toene.mjs';
import { ERSATZ } from '../client/ersatztoene.mjs';
import { SCHUSS_TON_IDS } from '../gemeinsam/waffenwerte.mjs';
import { fuerSpielart } from '../server/spielart.mjs';
import { beschreibung } from '../server/einstellungen.mjs';
import { tonhoeheZufall, EINZELSCHUSS_STREUUNG, andereAufnahme } from '../client/tonlogik.mjs';

const ALLE = [...new Set(TON_IDS.flatMap(id => fassungenVon(id).flatMap(f => [...f.dateien, ...(f.ego ?? []), ...(f.hall ?? [])])))];

test('Katalog: höchstens vier Fassungen je Geräusch, eindeutig benannt, „erzeugt“ nur mit Ersatzton', () => {
  assert.equal(new Set(TON_IDS).size, TON_IDS.length);
  for (const id of Object.keys(TON_FASSUNGEN)) assert.ok(TON_IDS.includes(id), id);
  for (const id of TON_IDS) {
    const f = fassungenVon(id); assert.ok(f.length >= 1 && f.length <= 4, id);
    assert.equal(new Set(f.map(x => x.id)).size, f.length, id); assert.equal(new Set(f.map(x => x.name)).size, f.length, id);
    for (const x of f) { for (const d of [...x.dateien, ...(x.ego ?? []), ...(x.hall ?? [])]) assert.match(d, DATEI_RE); if (x.id === 'erzeugt' && id !== 'startmusik') assert.ok(ERSATZ[id], `${id}: erzeugter Ton`); if (x.id !== 'erzeugt') assert.ok(x.dateien.length, `${id} ${x.id}`); }
  }
  const da = new Set(fs.readdirSync(new URL('../client/toene/', import.meta.url))); for (const d of MITGELIEFERT) assert.ok(da.has(d), d);
  assert.ok(TON_KATALOG.every(t => t.gruppe));
});

test('Schussgeräusch einer Waffe: nur Schüsse und Geschütze', () => {
  assert.deepEqual([...SCHUSS_TON_IDS].sort(), ['artillerie', 'bordkanone', 'kanone', 'schussAk', 'schussArmbrust', 'schussG22', 'schussG28', 'schussG95', 'schussMg3', 'schussMg5', 'schussPistole', 'schussPkm', 'schussSchrot'].sort());
});

test('Speichern: nur Abweichungen; Fassung und Lautstärke einzeln; Unbekanntes fällt auf die Vorgabe', () => {
  const a = bereinigeToene({ schussG95: { fassung: 'rein' } }, {}); assert.deepEqual(a, { schussG95: { fassung: 'rein', laut: TON_VORGABE.schussG95.laut } });
  const b = bereinigeToene({ schussG95: { laut: 55 } }, a); assert.deepEqual(b, { schussG95: { fassung: 'rein', laut: 55 } }, 'nur Lautstärke: Fassung bleibt');
  assert.deepEqual(bereinigeToene({ schussG95: { fassung: 'std' } }, b), { schussG95: { fassung: 'std', laut: 55 } }, 'nur Fassung: Lautstärke bleibt');
  assert.deepEqual(bereinigeToene({ schussG95: { fassung: 'std', laut: TON_VORGABE.schussG95.laut } }, b), {}, 'Vorgabe wird nicht gespeichert');
  assert.deepEqual(bereinigeToene({ schussG95: null }, b), {}); assert.deepEqual(bereinigeToene({}, b), b);
  assert.deepEqual(bereinigeToene({ schussG95: { fassung: 'gibtEsNicht' }, unsinn: { laut: 3 } }, {}), {});
  assert.deepEqual(bereinigeToene({ entdeckt: { fassung: 'eigen', dateien: ['../x.mp3', 'mein-schrei.mp3'] } }, {}), { entdeckt: { fassung: 'eigen', dateien: ['mein-schrei.mp3'], laut: TON_VORGABE.entdeckt.laut } });
  assert.deepEqual(bereinigeToene({ entdeckt: { fassung: 'eigen', dateien: ['../x.mp3'] } }, a), a, 'nur ungültige Namen ändern nichts');
  for (const id of TON_FEST) assert.deepEqual(bereinigeToene({ [id]: { fassung: 'eigen', dateien: ['a.mp3'], laut: 7 } }, {}), { [id]: { fassung: fassungenVon(id)[0].id, laut: 7 } }, 'feste Sätze: nur Lautstärke');
});

test('Alte Einstellungen { dateien, laut } werden umgedeutet und bleiben dann gleich', () => {
  const alt = {
    schrittGras: { dateien: ['schritt_gras.ogg'], laut: 20 },                                       // gelöschte Datei: vorher der erzeugte Ton
    schussPkm: { dateien: ['sz_mgx_01.ogg', 'sz_mgx_02.ogg'], laut: 80 },                           // alte MG-Aufnahmen
    bordkanone: { dateien: ['schuss_schrot.mp3'], laut: 100 }, tuerSchlag: { dateien: [], laut: 90 }, menschGebissen: { dateien: [], laut: 70 },
    schrittAsphalt: { dateien: TON_VORGABE.schrittAsphalt.dateien.slice(0, 3), laut: 20 }, horde: { dateien: ['zombie-horde-growls-and-snarls-7c0b158d.mp3'], laut: 30 }, tuerAuf: { dateien: ['mein-tor.mp3'], laut: 40 },
  };
  const n = bereinigeToene(alt, {});
  assert.deepEqual(n.schrittGras, { fassung: 'std', laut: 20 }); assert.equal(tonWahl('schussPkm', n.schussPkm).id, 'std'); assert.deepEqual(n.bordkanone, { fassung: 'eigen', dateien: ['schuss_schrot.mp3'], laut: 100 });
  assert.deepEqual(bereinigeToene({ bordkanone: { fassung: 'schrot', laut: 90 } }, {}).bordkanone ?? { fassung: 'std', laut: 90 }, { fassung: 'std', laut: 90 }, '25.12. Fassung „Schrotschuss“ gibt es nicht mehr: Maschinenkanone');
  assert.deepEqual(n.tuerSchlag, { fassung: 'erzeugt', laut: 90 }); assert.equal(n.menschGebissen.laut, 0, 'nichts angehakt und kein erzeugter Ton: stumm'); assert.deepEqual(n.schrittAsphalt, { fassung: 'std', laut: 20 });
  assert.deepEqual(n.horde, { fassung: 'lang', laut: 30 }); assert.deepEqual(n.tuerAuf, { fassung: 'eigen', dateien: ['mein-tor.mp3'], laut: 40 });
  assert.deepEqual(bereinigeToene({}, n), n, 'zweiter Lauf ändert nichts');
});

test('Zuordnung für den Client: gewählte Fassung, gelöschte eigene Datei → Vorgabe, ohne Dateien kein Eintrag', () => {
  const z = toeneZuordnen({ schussMg3: { fassung: 'xm8', laut: 50 }, tuerAuf: { fassung: 'eigen', dateien: ['weg.mp3'], laut: 40 } }, ALLE);
  assert.ok(z.schussMg3.dateien.every(d => d.startsWith('sz_xm8n_')) && z.schussMg3Hall.dateien.every(d => d.startsWith('sz_xm8n_h')) && z.schussMg3Hall.laut === 44);
  assert.ok(z.schussMg5.dateien.every(d => d.startsWith('sz_mgn_'))); assert.deepEqual(z.tuerAuf, { dateien: TON_VORGABE.tuerAuf.dateien, laut: 40 });
  assert.deepEqual(toeneZuordnen({ schussG95: { fassung: 'rein' } }, ALLE.filter(d => !d.startsWith('sz_g95a_'))).schussG95.dateien, TON_VORGABE.schussG95.dateien, 'Aufnahmen der gewählten Fassung fehlen: Vorgabe');
  assert.equal(toeneZuordnen({}, []).schussG95, undefined, 'ohne Aufnahmen nimmt der Client den Rückfall „Schuss Gewehr“'); assert.equal(toeneZuordnen({}, []).schussG95Hall, undefined);
});

test('Eigene Dateien: nur, was das Spiel nicht kennt', () => {
  assert.deepEqual(eigeneDateien([...ALLE, ...TON_MUSIK, 'sz_neu_01.ogg', 'eigen_hi1_m.mp3', 'schuss_gewehr.mp3', 'mein-schrei.mp3']), ['mein-schrei.mp3']);
  for (const d of ['Große Tür (2).wav', 'probe eins.ogg']) assert.match(d, DATEI_RE); for (const d of ['../x.mp3', 'a/b.ogg', 'a\\b.ogg', '<b>.mp3', 'x.mp3\n', 'x.exe']) assert.doesNotMatch(d, DATEI_RE);
  assert.deepEqual(bereinigeToene({ tuerAuf: { fassung: 'eigen', dateien: ['Große Tür (2).wav'] } }, {}).tuerAuf.dateien, ['Große Tür (2).wav']);
});

test('Im Gefecht stehen nur Geräusche zur Wahl, die dort vorkommen', () => {
  const k = fuerSpielart(beschreibung('gefecht'), 'gefecht').tonKatalog.map(t => t.id);
  for (const id of ['tuerSchlag', 'annageln', 'durchsage', 'entdeckt', 'horde']) assert.ok(!k.includes(id), id); for (const id of ['schussG95', 'kanone', 'schrittGras', 'artillerie']) assert.ok(k.includes(id), id);
});

test('Einzelschüsse schwanken in der Tonhöhe nur wenig', () => {
  assert.ok(Math.abs(tonhoeheZufall(0, EINZELSCHUSS_STREUUNG) - 0.98) < 1e-9 && Math.abs(tonhoeheZufall(1, EINZELSCHUSS_STREUUNG) - 1.02) < 1e-9);
});

test('Dauerfeuer: nie zweimal hintereinander dieselbe Aufnahme, alle kommen vor', () => {
  for (const n of [3, 12, 24]) {
    const namen = Array.from({ length: n }, (_, i) => 'f' + i), z = new Map(); let letzte;
    for (let k = 0; k < 4000; k++) { const x = namen[andereAufnahme(namen, letzte)]; assert.notEqual(x, letzte); z.set(x, (z.get(x) ?? 0) + 1); letzte = x; }
    assert.equal(z.size, n); assert.ok(Math.min(...z.values()) > 4000 / n / 2, 'gleichmäßig verteilt');
  }
  assert.equal(andereAufnahme(['a'], 'a'), 0);
});
