// Weitere durchsuchbare Einrichtung (Katalogfeld such): Truhe, Waschmaschine, Fernsehschrank, Mülleimer, Schreibtisch, Werkbank, Karton, offene Kiste.
// Zur Laufzeit aus den Hausplänen abgeleitet (innen.json bleibt unberührt), magere Funde, über den echten Serverweg durchsuchbar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { suchMoebel } from '../gemeinsam/innenwelt.mjs';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { lochPlanen, lochSetzen, loecherSchliessen } from '../gemeinsam/wandloch.mjs';
import { fuellen, mulberry32, hashText, FUNDTABELLEN } from '../server/fundtabellen.mjs';
import { welt, freierPort, bis } from './hilfe.mjs';

const ARTEN = ['truhe', 'waschmaschine', 'fernsehschrank', 'muelleimer', 'schreibtisch', 'werkbank', 'karton', 'kiste_offen'];
const inn = welt.innen, alle = inn.behaelter(), neu = alle.filter(b => ARTEN.includes(b.art));

// Stellen um den Behälter, an denen man stehen kann und ihn erreicht (Abstand, freie Sicht wie der Server)
function* stellen(b) {
  const r = BEHAELTER_ARTEN[b.art].reichweite;
  for (let d = 0.55; d <= r; d += 0.15) for (let i = 0; i < 24; i++) {
    const w = b.b + i / 24 * Math.PI * 2, x = b.x + Math.sin(w) * d, z = b.z + Math.cos(w) * d;
    if (inn.hausAn(x, z) === inn.nachNr.get(b.haus) && !inn.blockiert(x, z, 0.4, b.ebene) && welt.kollision.sichtfrei(x, z, b.x, b.z, b.ebene, b.ebene)) yield { x, z };
  }
}

test('Nur die gewünschten Möbel sind zusätzlich durchsuchbar; feste, eindeutige Ids; nichts Umgekipptes, nichts im Kirchenschiff', () => {
  assert.deepEqual(Object.entries(MOEBEL).filter(([, m]) => m.such).map(([k]) => k).sort(), [...ARTEN, 'gitterbox', 'werkzeugwagen', 'werkbank_stahl', 'spind_stahl', 'waffenschrank', 'munkisten'].sort());   // 0.99.49 Hallen
  for (const a of ['bett', 'einzelbett', 'versteckschrank', 'geheimregal']) assert.ok(!MOEBEL[a].such && !MOEBEL[a].behaelter, a + ' bleibt undurchsuchbar');
  assert.equal(new Set(alle.map(b => b.id)).size, alle.length, 'Ids eindeutig');
  for (const a of ARTEN) { assert.ok(neu.some(b => b.art === a), 'Art ' + a); assert.ok(FUNDTABELLEN[a] && BEHAELTER_ARTEN[a].innen, a + ': Fundtabelle und Dauer'); }
  assert.ok(neu.length > 2000 && neu.length < 20000, neu.length + ' zusätzliche Behälter');   // (500 m: 400–800)
  let og = 0;
  for (const h of inn.haeuser) for (const ebene of [0, 1]) {
    const liste = suchMoebel(h.plan, ebene), moebel = (ebene ? h.plan.og?.moebel : h.plan.moebel) ?? [];
    if (h.plan.halle === true) assert.equal(liste.length, 0, 'Kirche');
    for (const s of liste) { const m = moebel[s.mi]; assert.ok(!m.u && m.x === s.x && m.z === s.z && s.id === `h${h.nr}${ebene ? 'o' : ''}x${s.mi}`); og += ebene; }
  }
  assert.ok(og > 20, og + ' im Obergeschoss');
});

// Flutfüllung mit Körperradius vom Eingang des Geschosses (Schritt 0,1 m)
function begehbar(h, ebene) {
  const [x0, z0] = ebene ? h.plan.og.eingang : h.plan.eingang, st = 0.1, [bx0, bz0, bx1, bz1] = h.bbox, nx = Math.ceil((bx1 - bx0) / st) + 1, nz = Math.ceil((bz1 - bz0) / st) + 1, g = new Uint8Array(nx * nz);
  const frei = (i, j) => !inn.blockiert(bx0 + i * st, bz0 + j * st, 0.4, ebene);
  let si = Math.round((x0 - bx0) / st), sj = Math.round((z0 - bz0) / st);
  start: for (let r = 0; r <= 3; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (frei(si + a, sj + b)) { si += a; sj += b; break start; }
  const reihe = [[si, sj]]; g[si * nz + sj] = 1;
  for (let k = 0; k < reihe.length; k++) { const [i, j] = reihe[k]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || g[u * nz + v] || !frei(u, v)) continue; g[u * nz + v] = 1; reihe.push([u, v]); } }
  return reihe.map(([i, j]) => [bx0 + i * st, bz0 + j * st]);
}

test('Vom Eingang aus anwählbar: in Reichweite, keine Wand dazwischen, näher als andere Behälter; die bisherigen werden nicht verdeckt', () => {
  // Zusatzmöbel sind beim Planen keine Pflichtziele: einzelne stehen hinter anderen Möbeln und bleiben unerreichbar (höchstens 5 %)
  const boden = new Map(), zu = [];
  for (const b of alle) {
    const h = inn.haeuser[inn.nachNr.get(b.haus)], key = b.haus + ':' + b.ebene;
    if (!boden.has(key)) boden.set(key, begehbar(h, b.ebene));
    const da = boden.get(key), hier = alle.filter(c => c.haus === b.haus && c.ebene === b.ebene);
    const sieht = (x, z, c) => welt.kollision.sichtfrei(x, z, c.x, c.z, b.ebene, b.ebene);
    const waehlbar = liste => da.some(([x, z]) => { const d = Math.hypot(x - b.x, z - b.z); return d <= BEHAELTER_ARTEN[b.art].reichweite && sieht(x, z, b) && !liste.some(c => c !== b && Math.hypot(x - c.x, z - c.z) <= Math.min(d, BEHAELTER_ARTEN[c.art].reichweite) && sieht(x, z, c)); });
    if (waehlbar(hier)) continue;
    if (ARTEN.includes(b.art)) zu.push(b.id + ' ' + b.art);
    else assert.ok(!waehlbar(hier.filter(c => !ARTEN.includes(c.art))), b.id + ' (bisheriger Behälter) wird jetzt verdeckt');
  }
  console.log(`# zusätzliche Behälter nicht anwählbar: ${zu.length} von ${neu.length}`);
  assert.ok(zu.length <= neu.length * 0.05, `${zu.length} von ${neu.length}: ${zu.join(', ')}`);
});

test('Funde: mager (meist leer) und die Gesamtbeute steigt nur mäßig', () => {
  const v = { moebel: 0.3, wasser: 1, konserve: 1, riegel: 1, bretter: 1 };
  const menge = liste => { let n = 0, voll = 0; for (const b of liste) for (let k = 0; k < 20; k++) { const f = fuellen(b.art, mulberry32(hashText(b.id) ^ Math.imul(k + 1, 0x9e3779b1)), 1, 1, v); n += f.length; if (f.length) voll++; } return { n, voll: voll / (liste.length * 20) }; };
  const bisher = menge(welt.behaelter.filter(b => !ARTEN.includes(b.art))), dazu = menge(neu);
  assert.ok(dazu.voll > 0.1 && dazu.voll < 0.4, 'Anteil nicht leer ' + dazu.voll.toFixed(2));
  assert.ok(dazu.n / bisher.n > 0.04 && dazu.n / bisher.n < 0.14, 'Zuwachs der Funde ' + (dazu.n / bisher.n * 100).toFixed(1) + ' %');
});

test('Wandloch: zerstörte Möbel nehmen auch ihren zusätzlichen Behälter mit', () => {
  let geprueft = false;
  for (const b of neu.filter(q => q.ebene === 0)) {
    const loch0 = lochPlanen(inn, b.x, b.z, 2.5); if (!loch0 || loch0.tuer || loch0.hk !== inn.nachNr.get(b.haus)) continue;
    const loch = lochSetzen(inn, loch0.hk, loch0.wi, loch0.u0, loch0.u1), h = inn.haeuser[loch0.hk];
    const weg = suchMoebel(h.plan).filter(s => loch.moebel.includes(s.mi));
    for (const s of weg) assert.ok(loch.behaelter.includes(s.id), s.id);
    loecherSchliessen(inn); if (weg.length) { geprueft = true; break; }
  }
  assert.ok(geprueft, 'mindestens ein zusätzlicher Behälter lag an einer Wand');
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, quiz_chance: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

test('Netz: jede neue Art lässt sich über den echten Serverweg durchsuchen (E → oeffne → Fund), im EG und im OG', async () => {
  const c = new Client(url), a = await c.create('zombi3d', { name: 'Sucher' }), funde = [];
  a.onMessage('fund', f => funde.push(f)); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); raum.einst.quizChance = 0;
  // zuerst das Haus mit den meisten verschiedenen Arten, die übrigen Arten in weiteren Häusern; dazu ein Behälter im Obergeschoss
  const jeHaus = new Map(); for (const b of neu) if (!stellen(b).next().done) (jeHaus.get(b.haus) ?? jeHaus.set(b.haus, []).get(b.haus)).push(b);
  const wahl = new Map();
  for (const liste of [...jeHaus.values()].sort((p, q) => new Set(q.map(b => b.art)).size - new Set(p.map(b => b.art)).size)) for (const b of liste) if (!wahl.has(b.art)) wahl.set(b.art, b);
  const proben = [...wahl.values(), neu.find(b => b.ebene === 1 && !stellen(b).next().done)];
  assert.equal(wahl.size, ARTEN.length);
  for (const o of proben) {
    const b = raum.behaelter.liste.get(o.id); assert.ok(b, 'Server kennt ' + o.id);
    const p = stellen(o).next().value; l.x = p.x; l.z = p.z; l.ebene = o.ebene; l.schutzT = 99;
    const n = funde.length; a.send('oeffne', o.id);
    assert.ok(await bis(() => funde.length > n, 5000), `${o.art} ${o.id}: Fund kommt an`);
    assert.equal(funde.at(-1).id, o.id); assert.equal(funde.at(-1).name, BEHAELTER_ARTEN[o.art].name);
    assert.ok(b.inhalt !== null && !l.aktion, o.art + ' ist durchsucht');
  }
  await a.leave();
});
