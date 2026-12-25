// 24.12. Ukrainische Soldaten helfen der Bundeswehr in Kertsch (gemeinsam/gegner.mjs, server/geplauder.mjs uaRuf, client/bwgesichter.mjs): Arten, Verteilung, Ruf, Dateien
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { GEGNER, UKRAINER, UA_WAFFEN, SEITEN_WAFFEN, waffenDerSeite, artenMit, istUkrainer } from '../gemeinsam/gegner.mjs';
import { GESICHTER } from '../gemeinsam/bwgesichter.mjs'; import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { UA_RUF, uaDatei } from '../gemeinsam/geplauder.mjs'; import { GeplauderSystem } from '../server/geplauder.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
const da = p => fs.existsSync(new URL('../client/' + p, import.meta.url)), UA = Object.keys(GEGNER).filter(a => GEGNER[a].land === 'ua');

test('drei ukrainische Arten auf der Seite der Bundeswehr, mit Uniform, erlaubtem Gesicht und Netz-Index', () => {
  assert.equal(UA.length, 3); const T = { g_s1: 'sm002', g_s3: 'sm004', g_s4: 'sm005' };
  for (const a of UA) { const G = GEGNER[a]; assert.equal(G.seite, 'bw'); assert.ok(ZOMBIE_TYPEN.indexOf(a) > 0 && ZOMBIE_TYPEN.length < 256); assert.ok(G.gesicht.every(v => v === 0 || (GESICHTER[G.figur][v - 1] && !GESICHTER[G.figur][v - 1].koerper)), 'nur Gesichter ohne eigene Körpertextur'); for (const t of ['body', 'helmet', 'equipment']) assert.ok(da(`modelle/figuren/ua/${T[G.figur]}_${t}.webp`)); }
  assert.deepEqual(artenMit('bw', 'gewehr').filter(a => GEGNER[a].land), []); assert.deepEqual(artenMit('n', 'ak').filter(a => GEGNER[a].land), []);
});
test('nur in Kertsch und nur bei der Bundeswehr, dort ein Teil der Trupps; für jede Rolle gibt es Soldaten', () => {
  const r = mulberry32(5), n = (seite, level) => Array.from({ length: 400 }, () => waffenDerSeite(seite, level, r)).filter(w => w === UA_WAFFEN).length;
  assert.equal(n('bw', 'geretsried') + n('bw', 'koenigsdorf') + n('n', 'kertsch'), 0); const k = n('bw', 'kertsch') / 400; assert.ok(Math.abs(k - UKRAINER.kertsch) < 0.08, String(k));
  assert.equal(waffenDerSeite('n', 'kertsch', r), SEITEN_WAFFEN.n); for (const w of Object.values(UA_WAFFEN)) assert.ok(artenMit('bw', w).length > 0, w);
});
test('„Slawa Ukrajini!“: nur mit Ukrainern in der Nähe, mit Pause dazwischen, ein zweiter antwortet; sie reden nicht deutsch mit', () => {
  const an = [], z = (id, soldat, x) => [id, { id, soldat, seite: 'bw', x, z: 0 }], raum = { einst: { spielart: 'gefecht' }, geplaudert: [], lauf: new Map([['a', { x: 0, z: 0 }], ['f', { x: 500, z: 0 }]]), clients: [{ sessionId: 'a', send: (n, m) => an.push([n, m]) }, { sessionId: 'f', send: () => an.push('fern') }], zombies: { liste: new Map([z(1, 'b_s1', 4)]) } }, g = new GeplauderSystem(raum, () => 0.1);
  assert.equal(g.uaRuf({ x: 0, z: 0 }, 1), false); raum.zombies.liste = new Map([z(1, 'b_s1', 4), z(2, 'u_s1', 6), z(3, 'u_s2', 9)]);
  assert.ok(istUkrainer(raum.zombies.liste.get(2)) && !istUkrainer(raum.zombies.liste.get(1))); assert.deepEqual(g.sprecher('bw').map(q => q.id), [1]);
  assert.equal(g.uaRuf({ x: 0, z: 0 }, 1), true); assert.deepEqual(an[0].slice(0, 1).concat(an[0][1][0]), ['ua', 0]); assert.equal(g.uaRuf({ x: 0, z: 0 }, 1), false, 'Pause');
  for (let t = 0; t < 3; t += 0.25) g.schritt(0.25); assert.equal(an.filter(a => a[0] === 'ua').length, 2); assert.equal(an.at(-1)[1][0], 1); assert.ok(!an.includes('fern'));
  UA_RUF.fassungen.forEach((n, art) => { for (let i = 0; i < n; i++) assert.ok(da('toene/' + uaDatei(art, i)), uaDatei(art, i)); });
});
