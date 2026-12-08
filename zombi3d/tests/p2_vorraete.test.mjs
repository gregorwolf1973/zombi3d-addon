// P2.4 Vorräte: Wasser, Konserven, Riegel, Bretter in Häusern und Behältern in den Mengen des 2D-Spiels, in der Verwaltung einstellbar; finden, nehmen, aus dem Inventar verzehren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { fuellen, vorraete, mulberry32, VORRAT_2D, VORRAT_QUELLEN, VORRAT_ARTEN, SAFEKISTE, SAFE_VORRAT } from '../server/fundtabellen.mjs';
import { grundwerte, laufzeit, vonOptionen } from '../server/einstellungen.mjs';
import { BEHAELTER_ARTEN, GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';

const EINS = { moebel: 0.3, wasser: 1, konserve: 1, riegel: 1, bretter: 1 };
const mittel = (art, v, n = 40000) => { const r = mulberry32(11), s = {}; for (let i = 0; i < n; i++) for (const f of vorraete(art, r, v)) s[f.id] = (s[f.id] ?? 0) + f.n / n; return s; };

test('Mengen wie im 2D-Spiel (Erwartungswert je Behälter), einstellbar, ohne Einfluss auf die Ausrüstung', () => {
  for (const [art, quellen] of Object.entries(VORRAT_QUELLEN)) { assert.ok(BEHAELTER_ARTEN[art], art); for (const q of quellen) assert.ok(VORRAT_2D[q], q); }
  for (const id of VORRAT_ARTEN) assert.ok(GEGENSTAENDE[id], id);
  const k = mittel('kuehlschrank', EINS); assert.ok(Math.abs(k.wasser - 0.3 * 1.45 * 2 / 5) < 0.012, 'Wasser ' + k.wasser); assert.ok(Math.abs(k.konserve - 0.3 * 1.45 * 3 / 5) < 0.012); assert.equal(k.bretter, undefined);
  const a = mittel('auto', EINS); assert.ok(Math.abs(a.wasser - 1.45 / 10) < 0.01, 'Kofferraum immer ' + a.wasser);
  const haus = mittel('haus', EINS); assert.ok(haus.wasser > 0.5 && haus.wasser < 0.75 && haus.konserve > 0.3 && haus.bretter > 0.03, JSON.stringify(haus));
  const doppelt = mittel('kuehlschrank', { ...EINS, wasser: 2, konserve: 0 }); assert.ok(Math.abs(doppelt.wasser - 2 * k.wasser) < 0.03); assert.equal(doppelt.konserve, undefined);
  for (const art of Object.keys(VORRAT_QUELLEN)) for (let i = 0; i < 300; i++) {
    const ohne = fuellen(art, mulberry32(i)), mit = fuellen(art, mulberry32(i), 1, 1, EINS);
    assert.deepEqual(mit.filter(f => !VORRAT_ARTEN.includes(f.id)), ohne);
  }
  assert.equal(fuellen('safekiste', Math.random).length, SAFEKISTE.length); assert.equal(fuellen('safekiste', Math.random, 1, 1, EINS).length, SAFEKISTE.length + SAFE_VORRAT.length);
});

test('Einstellungen: Vorgabe 30 % Möbel und 100 %; alles 0 = keine Vorräte; Tests ohne Angabe ohne Vorräte', () => {
  assert.deepEqual(laufzeit(grundwerte()).vorrat, EINS);
  assert.equal(laufzeit(vonOptionen({ zombies_grund: 0 })).vorrat, null); assert.deepEqual(laufzeit(vonOptionen({ zombies_grund: 0, vorraete: true })).vorrat, EINS);
});

test('Im Spiel: Kühlschrank durchsuchen, Wasser nehmen, aus dem Inventar trinken; Bretter nur tragen', async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, vorraete: true, versorgung: true, vorrat_moebel: 100 } });
  try {
    const c = await new Client(`http://127.0.0.1:${port}`).create('zombi3d', { name: 'V' }), funde = [], meld = [];
    c.onMessage('fund', m => funde.push(m)); c.onMessage('meldung', m => meld.push(m)); c.onMessage('*', () => {});
    assert.ok(await bis(() => c.state?.spieler?.has(c.sessionId)));
    const r = matchMaker.getLocalRoomById(c.roomId), l = r.lauf.get(c.sessionId); r.zombies.nachschubAn = false; r.zombies.liste.clear();
    // ein Kühlschrank mit Wasser
    const k = [...r.behaelter.liste.values()].filter(b => b.art === 'kuehlschrank').find(b => { r.behaelter.fuelle(b); return b.inhalt.some(p => p.id === 'wasser'); });
    assert.ok(k, 'Kühlschrank mit Wasser');
    const i = k.inhalt.findIndex(p => p.id === 'wasser'); Object.assign(l, { x: k.x, z: k.z, ebene: k.ebene ?? 0, schutzT: 99 });
    c.send('nimm', [k.id, i, 'wasser']); assert.ok(await bis(() => l.inv.zaehle('wasser') > 0), 'genommen');
    const n = l.inv.zaehle('wasser'); l.durst = 30; c.send('benutze', l.inv.plaetze.findIndex(p => p.id === 'wasser'));
    assert.ok(await bis(() => l.durst > 70 && l.inv.zaehle('wasser') === n - 1), 'getrunken ' + l.durst);
    l.inv.hinzu('bretter', 3); c.send('benutze', l.inv.plaetze.findIndex(p => p.id === 'bretter')); await warte(200);
    assert.equal(l.inv.zaehle('bretter'), 3); assert.ok(meld.some(m => /Barrikaden/.test(m)));
    await c.leave();
  } finally { await server.gracefullyShutdown(false).catch(() => {}); }
});
