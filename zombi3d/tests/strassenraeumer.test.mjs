// 23.12. Gregor: „ein Bergepanzer soll beim Vorrücken der BW Wracks beiseite ziehen/schieben, die im Weg stehen bzw. Straßen blockieren“ (server/strassenraeumer.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { bahnPunkt, bahnWinkel } from '../server/strassennetz.mjs';
import { abstandZurHuelle } from '../server/fahren.mjs';
import { FZ_BRAND } from '../server/fahrschema.mjs';
import { TEIL, anordnen } from '../gemeinsam/schleppen.mjs';
import { freierPort, bis } from './hilfe.mjs';

async function spiel(fn) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), an = await c.create('zombi3d', { name: 'Anna' }); an.onMessage('*', () => {}); await bis(() => an.state?.spieler?.has(an.sessionId));
    const raum = matchMaker.getLocalRoomById(an.roomId), l = raum.lauf.get(an.sessionId);
    raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, grund: 0, jeSpieler: 0, kolonne: 0, grossangriff: 0, vorruecken: false, stuetzpunkt: false });
    l.suUnsterblich = true; raum.kolonnen.feinde = () => [];
    for (const f of raum.fahr.liste) if (f.platt && f.x < 1e5 && f.wrack) raum.fahr.wrackStellen(f, 2e5, 2e5, 0);   // Wracks der Karte weg
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; if (bisDa?.()) return true; } return false; };
    takt(0.5); await fn({ raum, l, takt });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}
const wrack = (raum, art, x, z, w) => { const g = raum.fahr.liste.find(q => q.wrack && q.art === art && q.x > 1e5) ?? raum.fahr.liste.find(q => q.art === art && !q.schema && !q.nr); assert.ok(g, 'Platz für ' + art); raum.fahr.wrackStellen(g, x, z, w, FZ_BRAND); return g; };
const drin = (a, b) => { let n = 0; for (let l = -0.45; l <= 0.451; l += 0.15) for (const q of [-0.4, 0, 0.4]) { const L = l * (a.kl ?? a.l) + (a.kv ?? 0), Q = q * a.b; if (abstandZurHuelle(b, a.x + Math.sin(a.w) * L + Math.cos(a.w) * Q, a.z + Math.cos(a.w) * L - Math.sin(a.w) * Q) <= 0) n++; } return n; };

// nicht an jeder Stelle ist Platz zum Räumen (dann fährt der Panzer selbst vorbei): bis zu 6 Anläufe an verschiedenen Orten
async function raeumen(s, art, dreh) { let e; for (let n = 0; n < 6 && !e?.J.geraeumt; n++) { if (e) { s.raum.raeumer.neuStart(); s.raum.vorruecken.neuStart(); s.raum.kolonnen.liste.length = 0; s.raum.fahr.postenZurueck(() => true); s.raum.fahr.wrackStellen(e.g, 2e5, 2e5, 0); } e = await anlauf(s, art, dreh, n * 11); } return e; }
async function anlauf({ raum, l, takt }, art, dreh, saat) {
  let z = 7 + saat; raum.vorruecken.rnd = () => (z = (z * 16807) % 2147483647) / 2147483647;
  const v = raum.vorruecken.starten('bw', l); assert.ok(v, 'Vorstoß'); const K = v.K, lead = v.fz;
  assert.ok(takt(60, () => v.raeumer?.g), 'der Büffel fährt mit'); const J = v.raeumer, b = J.g;
  const sB = K.s + 70, [x, y] = bahnPunkt(K.bahn, sB), g = wrack(raum, art, x, y, bahnWinkel(K.bahn, sB) + dreh), x0 = g.x, z0 = g.z, phasen = new Set(), bahn = K.bahn; let ueber = 0, schild = false, stange = false, gehalten = false, leadUeber = 0;
  const durch = takt(150, () => { phasen.add(J.phase); ueber = Math.max(ueber, drin(b, g)); leadUeber = Math.max(leadUeber, drin(lead, g)); if (b.teile & TEIL.SCHILD && J.phase === 'druecken') schild = true; if (b.schlepp === g) stange = true; if (K.raeumt && !K.v) gehalten = true; return Math.hypot(lead.x - x0, lead.z - z0) < 6 && !K.raeumt || K.s > sB + 25; });
  const rest = Math.min(...Array.from({ length: 30 }, (_, i) => bahnPunkt(bahn, sB - 15 + i)).map(p => abstandZurHuelle(g, p[0], p[1])));
  console.log(`   ${art} ${dreh.toFixed(1)}: ${[...phasen].join('>')} geräumt ${J.geraeumt ?? 0}, weg ${Math.hypot(g.x - x0, g.z - z0).toFixed(1)} m, frei neben der Mitte ${rest.toFixed(1)} m, Überdeckung Büffel ${ueber} Panzer ${leadUeber}`);
  return { v, K, J, b, g, lead, durch, ueber, leadUeber, schild, stange, gehalten, rest, x0, z0 };
}

test('Panzerwrack quer auf der Straße: der Büffel zieht es an der Stange weg (oder schiebt), der Vorstoß läuft weiter', async () => { await spiel(async s => {
  const e = await raeumen(s, 't80', 1.2);
  assert.ok(e.durch, 'der Vorstoß kommt durch'); assert.ok(e.J.geraeumt >= 1); assert.ok(e.gehalten, 'der Panzer hat gewartet'); assert.ok(e.stange || e.schild);
  assert.ok(e.rest >= 2, 'die Bahn ist frei'); assert.equal(e.ueber, 0); assert.equal(e.leadUeber, 0); assert.equal(e.b.schlepp ?? null, null); assert.ok(e.g.platt && !e.g.gezogenVon);
}); });
test('ausgebrannter Lkw: mit dem Schild an den Rand, danach fährt der Büffel wieder hinterher und verschwindet am Ende', async () => { await spiel(async s => {
  const e = await raeumen(s, 'kamaz', 0.4);
  assert.ok(e.durch); assert.ok(e.J.geraeumt >= 1); assert.ok(e.rest >= 2); assert.equal(e.ueber, 0); assert.equal(e.leadUeber, 0);
  assert.ok(s.takt(60, () => e.J.phase === 'folgt'), 'wieder hinter dem Panzer: ' + e.J.phase);
  s.raum.fahr.plattmachen?.(e.lead, 2, true); for (const z of [...s.raum.zombies.liste.values()]) if (z.trupp?.vorrueck === e.v) s.raum.zombies.liste.delete(String(z.id ?? z.nr)); s.l.x = e.b.x + 400; s.l.z = e.b.z + 400;
  s.takt(12); assert.ok(e.b.x > 1e5 || Math.hypot(s.l.x - e.b.x, s.l.z - e.b.z) < 220, 'Büffel zurück im Vorrat'); assert.ok(!e.K.raeumt);
}); });
test('Büffel zerstört, während er räumt: der Panzer wird nicht ewig aufgehalten', async () => { await spiel(async s => {
  const { raum, l, takt } = s, v = raum.vorruecken.starten('bw', l); assert.ok(takt(60, () => v.raeumer?.g)); const J = v.raeumer, K = v.K, sB = K.s + 60, [x, z] = bahnPunkt(K.bahn, sB); wrack(raum, 't80', x, z, bahnWinkel(K.bahn, sB) + 1.2);
  assert.ok(takt(90, () => J.o), 'fängt an zu räumen'); const g = J.g; raum.fahr.plattmachen(g, 2, true); takt(1); assert.ok(g.platt || g.x > 1e5, "Wrack oder (niemand sieht hin) schon abgeräumt"); assert.ok(!v.fz.kolonne.K.raeumt); assert.equal(J.phase, 'abgegeben');
}); });
test('Spieler im Büffel: schiebt ein Wrack mit dem Schild vor sich her und hängt ein Panzerwrack an', async () => { await spiel(async ({ raum, l, takt }) => {
  const f = raum.fahr.liste.find(q => q.art === 'bueffel' && q.nr !== undefined), v = raum.vorruecken.starten('bw', l), K = v.K; raum.raeumer.neuStart(); raum.vorruecken.liste.length = 0; raum.kolonnen.liste.length = 0;
  let s = 20; for (; s < K.bahn.lang - 60; s += 5) if (Math.abs(bahnWinkel(K.bahn, s) - bahnWinkel(K.bahn, s + 30)) < 0.03) break;
  const w = bahnWinkel(K.bahn, s), [x, z] = bahnPunkt(K.bahn, s), b = raum.fahr.hinstellen(f, x, z, w), g = wrack(raum, 'kamaz', x + Math.sin(w) * 13, z + Math.cos(w) * 13, w + 0.3), x0 = g.x, z0 = g.z;
  b.insassen = [l.sid ?? [...raum.lauf.keys()][0]]; l.fz = b.k; let n = 0, ueber = 0;
  for (let i = 0; i < 20 * 12; i++) { b.letzte = performance.now(); b.queue.push({ n: ++n, d: 0.05, g: 1, l: 0, b: 0, st: 2 }); takt(0.05); ueber = Math.max(ueber, drin(b, g)); }
  console.log(`   geschoben ${Math.hypot(g.x - x0, g.z - z0).toFixed(1)} m, Überdeckung ${ueber}, Schild ${!!(b.teile & TEIL.SCHILD)}`);
  assert.ok(Math.hypot(g.x - x0, g.z - z0) > 3); assert.equal(ueber, 0); assert.ok(b.teile & TEIL.SCHILD);
  // rückwärts an ein Panzerwrack: hängt sich an und kommt mit
  raum.fahr.wrackStellen(g, 2e5, 2e5, 0); Object.assign(b, { x, z, w, v: 0 }); raum.welt.kollision.hind.versetze(b.k, x, z, w);
  const p = anordnen({ art: 'bueffel', x, z, w }, 't80', w), t = wrack(raum, 't80', p.x - Math.sin(w) * 1.5, p.z - Math.cos(w) * 1.5, w), tx = t.x, tz = t.z, fahr = (sek, gas) => { for (let i = 0; i < sek * 20 && !(gas < 0 && b.schlepp); i++) { b.letzte = performance.now(); b.queue.push({ n: ++n, d: 0.05, g: gas, l: 0, b: 0, st: 1 }); takt(0.05); } };
  fahr(8, -1); assert.equal(b.schlepp, t, 'angehängt'); fahr(8, 1); assert.ok(Math.hypot(t.x - tx, t.z - tz) > 4, 'das Wrack kommt mit'); assert.ok(t.platt);
}); });
