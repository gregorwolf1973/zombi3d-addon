// 0.98.8 Gregor: (a) „Die drei PzH2000 sollen gleichzeitig schießen. Schuss, Rohr etwas senken, Schuss, Rohr etwas senken, Schuss, Rohr ganz runter.“ (server/stuetzpunkt.mjs)
// (b) „Gefangene Soldaten sollen keine Waffen haben, sollen sich aber gleich welche nehmen, wenn sie befreit sind.“ (server/waffeholen.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { welt, freierPort, bis } from './hilfe.mjs';
import { FahrSystem } from '../server/fahren.mjs';
import { StuetzpunktSystem, STUETZ } from '../server/stuetzpunkt.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { AUFTRAEGE } from '../server/auftraege.mjs';
import { gefangenWachenEnde } from '../server/gefangenenwache.mjs';
import { WH } from '../server/waffeholen.mjs';
import { zombieMerkmal, MERKMAL_UNBEWAFFNET, MERKMAL_SITZT } from '../gemeinsam/regeln.mjs';

// ---------- (a) Salve der Batterie ----------
function bauen(seed = 5) {
  const raum = { welt, einst: { spielart: 'gefecht', truppen: { stuetzpunkt: true } }, lauf: new Map([['a', { x: 0, z: 0, seite: 'bw' }]]), clients: [], onMessage() {},
    state: { fahrzeuge: new Map() }, broadcast() {}, aufklaerung: { liste: [] }, gegner: { soldaten: () => [] }, kolonnen: { liste: [] } };
  raum.fahr = new FahrSystem(raum);
  const S = new StuetzpunktSystem(raum, mulberry32(seed)); raum.stuetzpunkt = S;
  return { raum, S };
}
function laufen(raum, S, sek, je) {
  const schuesse = []; let zeit = 0;
  raum.broadcast = (n, m) => { if (n === 'stzs') schuesse.push({ t: zeit, k: m[0], n: m[1], rohr: raum.fahr.liste[m[0]].rohr }); };
  for (let t = 0; t < sek; t += 0.05) { zeit = t; S.schritt(0.05); for (const m of S.fz) S.fahre(raum.fahr.liste[m.k]); je?.(t); }
  return schuesse;
}

test('Salve: alle drei PzH 2000 feuern zugleich, 3 Schuss mit sinkendem Rohr (sichtbar langsam), danach Rohr ganz runter', () => {
  const { raum, S } = bauen(7); S.aufbauen(); assert.equal(S.geschuetze.length, 3);
  const verlauf = new Map(S.geschuetze.map(m => [m.k, []]));
  const schuesse = laufen(raum, S, 300, t => { for (const m of S.geschuetze) verlauf.get(m.k).push({ t, rohr: raum.fahr.liste[m.k].rohr, st: S.batterie?.st }); });
  assert.ok(schuesse.length >= 18, 'mindestens zwei Salvenfolgen: ' + schuesse.length);
  // je Zeitpunkt genau drei Schuss (einer je Geschütz), gleiche Schussnummer
  const takte = new Map(); for (const e of schuesse) (takte.get(e.t) ?? takte.set(e.t, []).get(e.t)).push(e);
  for (const [t, l] of takte) { assert.equal(l.length, 3, 'drei Geschütze zugleich bei ' + t.toFixed(2)); assert.equal(new Set(l.map(e => e.k)).size, 3); assert.equal(new Set(l.map(e => e.n)).size, 1); }
  const zeiten = [...takte.keys()];
  for (let a = 0; a + 2 < zeiten.length; a += 3) {
    const drei = zeiten.slice(a, a + 3).map(t => takte.get(t));
    assert.deepEqual(drei.map(l => l[0].n), [1, 2, 3], 'Schuss 1, 2, 3');
    for (const k of S.geschuetze.map(m => m.k)) {
      const r = drei.map(l => l.find(e => e.k === k).rohr);
      assert.ok(Math.abs(r[0] - STUETZ.rohrAuf) < 0.03, 'erster Schuss auf Schusswinkel: ' + r[0].toFixed(2));
      assert.ok(r[0] - r[1] > 0.07 && r[0] - r[1] < 0.15 && r[1] - r[2] > 0.07 && r[1] - r[2] < 0.15, 'Rohr sinkt je Schuss ein paar Grad: ' + r.map(x => x.toFixed(2)));
      // das Senken nach dem ersten Schuss dauert sichtbar (≥ 1 s), ist aber vor dem zweiten Schuss fertig
      const v = verlauf.get(k), t0 = zeiten[a], halb = v.find(p => p.t >= t0 + 0.6);
      assert.ok(halb.rohr < r[0] - 0.01 && halb.rohr > r[1] + 0.01, 'nach 0,6 s noch beim Senken: ' + halb.rohr.toFixed(3));
    }
    assert.ok(zeiten[a + 2] - zeiten[a] < 10, 'Salvenfolge kurz: ' + (zeiten[a + 2] - zeiten[a]).toFixed(1) + ' s');
    // danach: Rohr ganz runter (Ruhelage) bis zur nächsten Salvenfolge
    const nach = zeiten[a + 2] + STUETZ.nachladen[1] + STUETZ.senken + 0.5, naechste = zeiten[a + 3] ?? Infinity;
    if (nach < naechste - 4) for (const k of S.geschuetze.map(m => m.k)) { const p = verlauf.get(k).find(q => q.t >= nach); if (p) { assert.ok(Math.abs(p.rohr) < 0.02, 'Ruhelage: Rohr unten ' + p.rohr.toFixed(3)); assert.equal(p.st, 'ruhe'); } }
    if (a + 3 < zeiten.length) { const pause = zeiten[a + 3] - zeiten[a + 2]; assert.ok(pause >= STUETZ.pause[0] && pause <= STUETZ.pause[1] + 15, 'Pause wie vorher je Geschütz: ' + pause.toFixed(0)); }
  }
});

test('Salve: ein zerstörtes Geschütz hält die anderen nicht auf', () => {
  const { raum, S } = bauen(4); S.aufbauen(); raum.fahr.liste[S.geschuetze[0].k].platt = true;
  const schuesse = laufen(raum, S, 200);
  assert.ok(schuesse.length >= 6 && schuesse.every(e => e.k !== S.geschuetze[0].k), 'die beiden anderen feuern');
  const takte = new Map(); for (const e of schuesse) takte.set(e.t, (takte.get(e.t) ?? 0) + 1);
  assert.ok([...takte.values()].every(n => n === 2), 'zu zweit zugleich');
});

// ---------- (b) Gefangene ohne Waffe ----------
test('Netz: Merkmal „unbewaffnet“ (Bit 128) neben den anderen Bits', () => {
  assert.equal(zombieMerkmal({ unbewaffnet: true }) & MERKMAL_UNBEWAFFNET, MERKMAL_UNBEWAFFNET);
  assert.equal(zombieMerkmal({ unbewaffnet: true, reiter: 1, rolle: 2 }), MERKMAL_UNBEWAFFNET | MERKMAL_SITZT | 2);
  assert.ok(zombieMerkmal({ unbewaffnet: true, reiter: 1, rolle: 7 }) <= 255, 'passt in uint8');
  assert.equal(zombieMerkmal({}) & MERKMAL_UNBEWAFFNET, 0);
});

async function aufbau() {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
  raum.takten = () => {}; raum.gegner.t = 1e9; raum.gegner.besatzT = 1e9;
  Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false, haeuserkampf: false, fahrzeugwache: false });
  l.suUnsterblich = true; l.suUnsichtbar = true; l.schutzT = 9999;
  return { s, a, raum, l };
}

test('Gefangene ohne Waffe; befreit: holt sich die Waffe vom Boden (hinlaufen, bücken) bzw. bekommt sie nach ein paar Sekunden vom Kameraden', { timeout: 600000 }, async () => {
  const { s, a, raum, l } = await aufbau();
  try {
    const A = raum.aufgaben; A.soll = () => 9; A.platzMachen('gefangene'); const q = A.ziehen('gefangene'); assert.ok(q, 'Auftrag gezogen');
    const d = q.d, g = d.gef; assert.ok(g.length >= 2);
    for (const z of g) { assert.equal(z.unbewaffnet, true, 'Gefangener ohne Waffe'); assert.ok(zombieMerkmal(z) & MERKMAL_UNBEWAFFNET, 'im Netz ohne Waffe'); }
    // Wachen weg (ohne Leichen), damit niemand schießt und nichts zum Aufheben daliegt
    gefangenWachenEnde(d); for (const z of [...raum.zombies.liste.values()]) if (z.soldat && z.seite !== 'bw') raum.zombies.liste.delete(z.id);
    raum.boden.liste.clear();
    l.x = g[0].x + 1; l.z = g[0].z;
    // (1) Waffe am Boden 6–10 m entfernt (freier Platz, freie Linie)
    const k = raum.welt.kollision, z0 = g[0]; let p = null;
    for (let v = 0; v < 400 && !p; v++) { const w = v * 0.37, e = 6 + (v % 5), x = z0.x + Math.sin(w) * e, z = z0.z + Math.cos(w) * e; let ok = !k.blockiert(x, z, 0.6); for (let i = 1; ok && i < 20; i++) ok = !k.blockiert(z0.x + (x - z0.x) * i / 20, z0.z + (z - z0.z) * i / 20, 0.4); if (ok) p = { x, z }; }
    assert.ok(p, 'freier Platz für die Waffe');
    const b = raum.boden.legeHin({ id: 'gewehr', n: 1 }, p.x, p.z);
    assert.ok(AUFTRAEGE.gefangene.befreit(d, A, a.sessionId, z0.id), 'befreit');
    assert.equal(z0.gefangen, false); assert.equal(z0.unbewaffnet, true, 'gleich nach der Befreiung noch ohne Waffe'); assert.equal(z0.waffeHolen?.ziel?.b, b, 'Ziel: die Waffe am Boden');
    let lief = false, bueckt = false, schoss = false; const start = { x: z0.x, z: z0.z };
    const gs = raum.broadcast.bind(raum); raum.broadcast = (n, m) => { if (n === 'gs' && m.some?.(e => String(e[0]) === String(z0.id)) && z0.unbewaffnet) schoss = true; return gs(n, m); };
    for (let i = 0; i < 20 * 8 && z0.unbewaffnet; i++) { raum.schritt(0.05); l.lp = 100; if (z0.waffeHolen?.phase === 'hin' && Math.hypot(z0.x - start.x, z0.z - start.z) > 1) lief = true; if (z0.waffeHolen?.phase === 'buecken' && z0.geduckt) bueckt = true; }
    assert.ok(lief, 'läuft zur Waffe'); assert.ok(bueckt, 'bückt sich');
    assert.equal(z0.unbewaffnet, false, 'bewaffnet'); assert.ok(!z0.waffeHolen, 'Waffenholen erledigt'); assert.ok(!raum.boden.liste.has(b.id), 'Waffe vom Boden genommen');
    assert.ok(Math.hypot(z0.x - p.x, z0.z - p.z) < 1.5, 'stand bei der Waffe'); assert.ok(!schoss, 'ohne Waffe kein Schuss');
    assert.equal(zombieMerkmal(z0) & MERKMAL_UNBEWAFFNET, 0, 'im Netz wieder mit Waffe');
    // (2) nichts in der Nähe: vom Kameraden nach WH.kamerad s, ohne wegzulaufen
    const z1 = g[1]; z1.x = z0.x + 300; z1.z = z0.z;   // weit weg von der Leiche/Waffe aus (1)
    for (const t of [...raum.zombies.liste.values()]) if (t.tot) raum.zombies.liste.delete(t.id);
    const vor = { x: z1.x, z: z1.z };
    assert.ok(AUFTRAEGE.gefangene.befreit(d, A, a.sessionId, z1.id));
    assert.equal(z1.waffeHolen?.phase, 'warten', 'keine Waffe in Reichweite');
    for (let i = 0; i < 20 * (WH.kamerad - 0.5); i++) { raum.schritt(0.05); l.lp = 100; }
    assert.equal(z1.unbewaffnet, true, 'wartet noch'); assert.ok(Math.hypot(z1.x - vor.x, z1.z - vor.z) < 0.5, 'bleibt stehen');
    for (let i = 0; i < 20; i++) { raum.schritt(0.05); l.lp = 100; }
    assert.equal(z1.unbewaffnet, false, 'Waffe vom Kameraden'); assert.ok(!z1.waffeHolen && z1.soldat && !z1.gefangen, 'normale KI');
    // (3) Gefallener in der Nähe: dessen Waffe
    const z2 = g.find(z => z.gefangen); if (z2) {
      const leiche = [...raum.zombies.liste.values()].find(t => t.soldat && !t.tot && t !== z0 && t !== z1 && t !== z2) ?? z1;
      leiche.x = z2.x + 3; leiche.z = z2.z; leiche.tot = true; leiche.leicheT = 999; leiche.waffeWeg = false;
      if (!k.blockiert(leiche.x, leiche.z, 0.4)) {
        AUFTRAEGE.gefangene.befreit(d, A, a.sessionId, z2.id); assert.equal(z2.waffeHolen?.ziel?.l, leiche, 'Ziel: der Gefallene');
        for (let i = 0; i < 20 * 5 && z2.unbewaffnet; i++) { raum.schritt(0.05); l.lp = 100; }
        assert.equal(z2.unbewaffnet, false); assert.equal(leiche.waffeWeg, true, 'Waffe des Gefallenen genommen');
      }
    }
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});
