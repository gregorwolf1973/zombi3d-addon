// Bundeswehrposten 0.50.0 (server/militaer.mjs, gemeinsam/postenpanzer.mjs): Leopard je Posten zielt auf Gruppen ab 3 Zombies und feuert ('milp', dann 'kn' mit k < 0),
// nie nahe an Spielern, nicht auf Einzelne, abschaltbar je Level; kein Zombie-Nachschub im ruhigen Umkreis; Munition in Behältern nahe den Posten knapp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { Militaer, POSTEN_PANZER, POSTEN_ANGRIFF, POSTEN_MARDER } from '../server/militaer.mjs';
import { postenPanzer, amPosten, MARDER_NR } from '../gemeinsam/postenpanzer.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { BehaelterSystem, POSTEN_KNAPP } from '../server/behaelter.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function raum(opt = {}) {
  const einst = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, mil_panzer: true, ...opt });
  const r = { welt, einst, zombies: new ZombieSystem({ welt, einst, rnd: mulberry(5) }), lauf: new Map(), nachrichten: [] };
  r.zombies.nachschubAn = false;
  r.broadcast = (art, d) => r.nachrichten.push([art, d]); r.clientSenden = () => {};
  r.fahr = { laerm: (x, z, w) => r.nachrichten.push(['laerm', [x, z, w]]) };
  r.militaer = new Militaer(r, mulberry(9));
  return r;
}
const sim = (r, sek) => { for (let i = 0; i < Math.round(sek / 0.05); i++) { r.zombies.zeit = (r.zombies.zeit ?? 0) + 0.05; r.militaer.schritt(0.05); } };
// freier Punkt in d m Abstand vom Panzer, in Sicht, frei für eine Gruppe
function gruppenPlatz(f, d) {
  const k = welt.kollision;
  for (let a = 0; a < 64; a++) {
    const w = f.w + a / 64 * Math.PI * 2, x = f.x + Math.sin(w) * d, z = f.z + Math.cos(w) * d;
    if (k.blockiert(x, z, 3) || !k.sichtfrei(f.x, f.z, x, z, 0) || (welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
    return { x, z };
  }
  return null;
}
const nurLeo = r => { for (const g of r.militaer.marder) if (g) g.ab = 1e9; return r; };   // Leopard-Tests: Marder (0.51.8) schweigt
const gruppe = (r, p, n) => Array.from({ length: n }, (_, i) => r.zombies.spawn(p.x + (i % 2) * 1.2, p.z + Math.floor(i / 2) * 1.2));

test('Lage: ein Leopard je Posten, Modellmitte vor der Wanne (kv), Turm zeigt nach vorn', () => {
  const ps = postenPanzer(welt.grenze);
  assert.equal(ps.length, welt.grenze.posten.length); assert.ok(ps.every(Boolean), 'jeder Posten hat seinen Panzer');
  const kisten = welt.grenze.kisten.filter(k => k[5] === 'panzer');
  for (const f of ps) {
    const k = kisten.find(k => Math.abs(k[4] - f.w) < 1e-9); assert.ok(k);
    assert.ok(Math.abs(Math.hypot(f.x - k[0], f.z - k[1]) - Math.abs(FAHRZEUGE.leopard.kv)) < 1e-6);
    assert.equal(f.turm, f.w);
  }
});

test('Panzer zielt auf eine Gruppe, feuert danach und trifft; der Knall macht Lärm', () => {
  const r = nurLeo(raum()), p = 0, f = r.militaer.panzer[p], q = gruppenPlatz(f, 60); assert.ok(q, 'Platz für die Gruppe');
  r.lauf.set('a', { x: f.x + Math.sin(f.w + Math.PI) * 6, z: f.z + Math.cos(f.w + Math.PI) * 6 });   // Spieler hinter dem Panzer
  const zs = gruppe(r, q, 4); f.ab = 0;
  sim(r, 0.1);
  const milp = r.nachrichten.find(([a]) => a === 'milp'); assert.ok(milp, 'zielt');
  assert.equal(milp[1][0], p); assert.ok(Math.abs(Math.atan2(q.x - f.x, q.z - f.z) - milp[1][1] / 1000) < 0.1, 'Turm zur Gruppe');
  assert.ok(!r.nachrichten.some(([a]) => a === 'kn'), 'noch nicht gefeuert');
  sim(r, POSTEN_PANZER.zielen + 0.1);
  const kn = r.nachrichten.find(([a]) => a === 'kn'); assert.ok(kn, 'feuert');
  assert.equal(kn[1][0], -1 - p); assert.equal(kn[1].length, 11);
  assert.ok(zs.some(z => z.tot || !r.zombies.liste.has(z.id) || z.lp < 100), 'Gruppe getroffen');
  assert.ok(r.nachrichten.some(([a, d]) => a === 'laerm' && d[2] > 100), 'lauter Knall');
  r.nachrichten.length = 0; sim(r, POSTEN_PANZER.pause - 1);
  assert.ok(!r.nachrichten.some(([a]) => a === 'kn'), `Pause ${POSTEN_PANZER.pause} s`);
});

test('Nie nahe an Spielern, nie auf Einzelne, ohne Spieler in der Nähe nicht, abschaltbar', () => {
  // Spieler mitten in der Gruppe
  let r = nurLeo(raum()), f = r.militaer.panzer[0], q = gruppenPlatz(f, 60);
  gruppe(r, q, 5); r.lauf.set('a', { x: q.x + 3, z: q.z }); f.ab = 0; sim(r, 5);
  assert.ok(!r.nachrichten.some(([a]) => a === 'kn' || a === 'milp'), 'Spieler am Ziel');
  // Spieler in der Schussbahn
  r = nurLeo(raum()); f = r.militaer.panzer[0]; q = gruppenPlatz(f, 60);
  gruppe(r, q, 5); r.lauf.set('a', { x: (f.x + q.x) / 2, z: (f.z + q.z) / 2 }); f.ab = 0; sim(r, 5);
  assert.ok(!r.nachrichten.some(([a]) => a === 'kn'), 'Spieler in der Bahn');
  // Einzelne Zombies
  r = nurLeo(raum()); f = r.militaer.panzer[0]; q = gruppenPlatz(f, 60);
  gruppe(r, q, 2); r.lauf.set('a', { x: f.x, z: f.z - 8 }); f.ab = 0; sim(r, 5);
  assert.ok(!r.nachrichten.some(([a]) => a === 'kn'), 'nur zwei');
  // niemand in der Nähe
  r = nurLeo(raum()); f = r.militaer.panzer[0]; q = gruppenPlatz(f, 60);
  gruppe(r, q, 5); r.lauf.set('a', { x: f.x + 600, z: f.z + 600 }); f.ab = 0; sim(r, 5);
  assert.ok(!r.nachrichten.some(([a]) => a === 'kn'), 'kein Spieler nah');
  // abgeschaltet
  r = nurLeo(raum({ mil_panzer: false })); f = r.militaer.panzer[0]; q = gruppenPlatz(f, 60);
  gruppe(r, q, 5); r.lauf.set('a', { x: f.x, z: f.z - 8 }); f.ab = 0; sim(r, 5);
  assert.ok(!r.nachrichten.some(([a]) => a === 'kn'), 'Schalter aus');
});

test('Ruhiger Umkreis: kein Zombie-Nachschub nahe den Posten', () => {
  const r = raum({ mil_ruhe: 70 }), p = welt.grenze.posten[0], spieler = new Map([['a', { x: p.x, z: p.z }]]);
  let n = 0; for (let i = 0; i < 200; i++) { const q = r.zombies.spawnPunkt(spieler); if (q) { n++; assert.ok(!amPosten(welt.grenze, q.x, q.z, 70), `Spawn bei ${q.x.toFixed(0)}, ${q.z.toFixed(0)}`); } }
  assert.ok(n > 20, 'anderswo kommen weiter welche');
});

test('Knappe Munition: Behälter nahe den Posten ohne (0 %) bzw. mit (100 %) Munition', () => {
  const nah = welt.behaelter.filter(b => amPosten(welt.grenze, b.x, b.z, POSTEN_KNAPP));
  assert.ok(nah.length >= 3, `Behälter an den Posten: ${nah.length}`);
  const muni = anteil => {
    const r = raum({ mil_munition: anteil }); r.boden = { legeHin() {} }; r.aufgaben = { durchsucht() {} };
    const bs = new BehaelterSystem(r, nah); let n = 0;
    for (let runde = 0; runde < 6; runde++) for (const b0 of nah) { const b = bs.liste.get(b0.id); b.inhalt = null; b.rest = null; bs.fuelle(b); n += b.inhalt.filter(e => GEGENSTAENDE[e.id]?.typ === 'munition').length; }
    return n;
  };
  assert.equal(muni(0), 0); assert.ok(muni(100) > 0);
});

test('Posten fallen am Abend des eingestellten Tages: Warnung, Horde, Soldaten werden zu Flecktarn-Zombies, Beute; Neustart setzt zurück', async () => {
  const { POSTEN_FALL, BEUTE } = await import('../server/militaer.mjs');
  const { ZOMBIE_TYPEN, ZOMBIE_TYPEN_MILITAER } = await import('../gemeinsam/regeln.mjs');
  const r = raum({ mil_fall: 2 }), M = r.militaer, uhr = { d: 0, h: 12 }, beute = [];
  r.zeit = { dunkel: () => uhr.d, stunde: () => uhr.h, cfg: { nachtBeginn: 21.5 } };
  r.boden = { legeHin: (item, x, z) => { const b = { item, x, z, t: 180 }; beute.push(b); return b; } };
  const p0 = welt.grenze.posten[0]; r.lauf.set('a', { x: p0.x + 20, z: p0.z + 20 });
  const meld = () => r.nachrichten.filter(([a]) => a === 'meldung').map(([, t]) => t);
  // Tag 1: Nacht vergeht, nichts fällt
  uhr.h = 22; uhr.d = 1; sim(r, 1); assert.equal(M.fall.size, 0); assert.equal(M.tag, 1);
  uhr.h = 8; uhr.d = 0; sim(r, 1); assert.equal(M.tag, 2, 'Sonnenaufgang = neuer Tag');
  uhr.h = 12; sim(r, 1); assert.ok(!meld().some(t => /Funk der Bundeswehr/.test(t)), 'mittags noch keine Warnung');
  uhr.h = 20; sim(r, 1); assert.ok(meld().some(t => /Funk der Bundeswehr/.test(t)), 'Warnung eine Spielstunde vor der Dämmerung');
  const vorher = r.zombies.liste.size;
  uhr.h = 22; uhr.d = 0.8; sim(r, 0.5);
  assert.equal(M.fall.size, welt.grenze.posten.length, 'alle Posten werden angegriffen');
  const horde = [...r.zombies.liste.values()].filter(z => z.horde?.ziel && Math.hypot(z.horde.ziel.x - p0.x, z.horde.ziel.z - p0.z) < 1);
  assert.ok(horde.length >= POSTEN_FALL.horde / 2, `Horde am Posten mit Spieler (${horde.length})`);
  assert.equal([...r.zombies.liste.values()].filter(z => z.horde).length, horde.length, 'an Posten ohne Spieler keine Horde (sie fallen still)'); void vorher;
  // Soldaten fallen nach und nach und stehen als Flecktarn-Zombies auf
  const n0 = M.wachen.filter(w => w.posten === 0).length;
  sim(r, POSTEN_FALL.halten + POSTEN_FALL.abstand * (n0 + 1) + 1);
  assert.ok(M.wachen.every(w => w.tot), 'alle Wachen gefallen'); assert.equal(M.gefallen.size, welt.grenze.posten.length); assert.equal(M.fall.size, 0);
  const soldatTypen = new Set(ZOMBIE_TYPEN_MILITAER.map(n => ZOMBIE_TYPEN.indexOf(n)));
  for (const w of M.wachen.filter(w => w.posten === 0)) assert.ok([...r.zombies.liste.values()].some(z => soldatTypen.has(z.typ) && Math.hypot(z.x - w.x, z.z - w.z) < 1.5), 'Flecktarn-Zombie an der Wache');
  const milw = r.nachrichten.filter(([a]) => a === 'milw').at(-1)[1]; assert.equal(milw.length, M.wachen.length);
  assert.equal(beute.length, BEUTE.length * welt.grenze.posten.length); assert.ok(beute.every(b => b.t === Infinity), 'Beute verfällt nicht');
  assert.ok(meld().some(t => /Posten .* verloren!/.test(t)));
  assert.equal(amPosten(welt.grenze, p0.x, p0.z, 70, M.gefallen), false, 'gefallen: kein ruhiger Umkreis mehr');
  // Panzer schweigt
  r.nachrichten.length = 0; const f = M.panzer[0], q = gruppenPlatz(f, 60); gruppe(r, q, 5); r.lauf.set('a', { x: f.x, z: f.z - 8 }); f.ab = 0; sim(r, 5);
  assert.ok(!r.nachrichten.some(([a]) => a === 'kn' || a === 'milp'), 'Panzer eines gefallenen Postens schießt nicht');
  // Wachen schießen nicht mehr
  assert.ok(!r.nachrichten.some(([a]) => a === 'mil'));
  M.neuStart(); assert.equal(M.tag, 1); assert.equal(M.gefallen.size, 0); assert.ok(M.wachen.every(w => !w.tot)); assert.equal(r.zombies.postenGefallen, M.gefallen);
});

test('Posten fallen: 0 = nie', () => {
  const r = raum({ mil_fall: 0 }), uhr = { d: 0, h: 12 };
  r.zeit = { dunkel: () => uhr.d, stunde: () => uhr.h, cfg: { nachtBeginn: 21.5 } };
  for (let t = 0; t < 6; t++) { uhr.d = 1; sim(r, 0.5); uhr.d = 0; sim(r, 0.5); }
  assert.equal(r.militaer.tag, 7); assert.equal(r.militaer.fall.size, 0); assert.equal(r.militaer.gefallen.size, 0);
});

test('Großangriff (0.51.7): alle aktiven Spieler am Posten → Zombies in Wellen, einmal je Posten; Bots/Liegende zählen nicht; 0 = aus', () => {
  const r = raum({ mil_angriff: 60, mil_panzer: false }), p = welt.grenze.posten[1], A = POSTEN_ANGRIFF;
  r.lauf.set('a', { x: p.x + 3, z: p.z, ebene: 0 }); r.lauf.set('b', { x: p.x - 200, z: p.z, ebene: 0 });
  sim(r, A.halten + 2); assert.equal(r.zombies.liste.size, 0, 'nicht alle am Posten: kein Angriff');
  r.lauf.get('b').unten = true; r.lauf.set('bot', { x: p.x + 500, z: p.z, ebene: 0, bot: true });   // Liegende und Bots zählen nicht
  sim(r, A.halten - 1); assert.equal(r.zombies.liste.size, 0, 'erst nach der Haltezeit');
  sim(r, 2); assert.ok(r.nachrichten.some(([a, t]) => a === 'meldung' && /Großangriff! 60 Zombies/.test(t)), 'Meldung');
  const erste = r.zombies.liste.size; assert.ok(erste > 0 && erste <= A.welle, 'erste Welle: ' + erste);
  sim(r, A.takt * 4); const alle = [...r.zombies.liste.values()];
  assert.equal(alle.length, 60, 'alle Wellen da');
  assert.ok(alle.every(z => z.horde?.ziel && Math.hypot(z.horde.ziel.x - p.x, z.horde.ziel.z - p.z) < 1), 'alle laufen zum Posten');
  assert.ok(alle.every(z => { const d = Math.hypot(z.x - p.x, z.z - p.z); return d >= A.rMin - 1 && d <= A.rMax + 1; }), 'im Ring um den Posten');
  sim(r, 30); assert.equal(r.zombies.liste.size, 60, 'nur einmal je Posten');
  const aus = raum({ mil_angriff: 0 }); aus.lauf.set('a', { x: p.x, z: p.z, ebene: 0 }); sim(aus, A.halten + 3); assert.equal(aus.zombies.liste.size, 0, '0 = aus');
});

test('Marder am Posten (0.51.8): zielt auch auf Einzelne, Feuerstoß mit der Bordkanone, Kennung Posten + MARDER_NR', () => {
  const r = raum(), p = 1, f = r.militaer.marder[p]; assert.ok(f, 'Marder da');
  for (const l of [r.militaer.panzer, r.militaer.marder]) for (const g of l) if (g && g !== f) g.ab = 1e9;   // nur dieser Marder
  const q = gruppenPlatz(f, 40); assert.ok(q);
  r.lauf.set('a', { x: f.x + Math.sin(f.w + Math.PI) * 6, z: f.z + Math.cos(f.w + Math.PI) * 6 });
  const z = r.zombies.spawn(q.x, q.z); z.lp = z.lpMax = 1000; f.ab = 0;
  sim(r, 0.1);
  const milp = r.nachrichten.find(([a]) => a === 'milp'); assert.ok(milp, 'zielt auf den Einzelnen'); assert.equal(milp[1][0], p + MARDER_NR);
  sim(r, POSTEN_MARDER.zielen + POSTEN_MARDER.pause * POSTEN_MARDER.stoss + 0.2);
  const kn = r.nachrichten.filter(([a]) => a === 'kn');
  assert.equal(kn.length, POSTEN_MARDER.stoss, 'ein Feuerstoß');
  assert.ok(kn.every(([, d]) => d[0] === -1 - (p + MARDER_NR) && d[1] === 1), 'Bordkanone (waffe 1)');
  assert.ok(z.lp < 1000, 'getroffen');
  r.nachrichten.length = 0; sim(r, POSTEN_MARDER.stossPause - 0.3); assert.ok(!r.nachrichten.some(([a]) => a === 'kn'), 'Pause nach dem Stoß');
});

test('Marder: Lage je Posten neben dem Leopard', () => {
  const ms = postenPanzer(welt.grenze, 'marder'), ls = postenPanzer(welt.grenze);
  assert.ok(ms.every(Boolean)); ms.forEach((m, i) => { assert.equal(m.art, 'marder'); assert.ok(Math.hypot(m.x - ls[i].x, m.z - ls[i].z) < 25); });
});

test('Rufe (0.51.9): Wachen rufen beim Schießen ab und zu „Halt!“ & Co. (Satz der Art soldat), mit Pause je Wache', async () => {
  const { SAETZE } = await import('../gemeinsam/stimmen.mjs');
  const r = nurLeo(raum({ mil_panzer: false })); r.gesagt = [];
  const w = r.militaer.wachen[0], p = welt.grenze.posten[w.posten];
  r.lauf.set('a', { x: p.x, z: p.z });
  for (let i = 0; i < 6; i++) r.zombies.spawn(w.x + Math.sin(w.blick) * (12 + i), w.z + Math.cos(w.blick) * (12 + i)).lp = 1e6;
  sim(r, 40);
  assert.ok(r.gesagt.length >= 2, 'gerufen: ' + r.gesagt.length);
  assert.ok(r.gesagt.every(m => SAETZE[m[0]].art === 'soldat' && m[1] === 0), 'Soldatenstimme');
  const jeWache = new Map(); for (const m of r.gesagt) { const k = m[2] + ',' + m[3]; jeWache.set(k, (jeWache.get(k) ?? 0) + 1); }
  assert.ok([...jeWache.values()].every(n => n <= 40 / 6 + 1), 'höchstens alle 6 s je Wache');
});

test('0.53.0: Wachen sind Ziel der Zombies, halten etwa zehn Bisse aus; ist der Posten leer, ist er gefallen', () => {
  const r = raum({ mil_sterblich: true }), M = r.militaer, p = r.welt.grenze.posten[0], w = M.wachen[0];
  assert.equal(M.ziele().size, 0, 'ohne Spieler in der Nähe kein Ziel');
  r.lauf.set('a', { x: p.x, z: p.z, ebene: 0 });
  assert.ok(M.ziele().has('~w0'));
  assert.equal(M.treffer('~~1', 12), false, 'Menschen gehen weiter an die Menschen');
  for (let i = 0; i < 9; i++) assert.equal(M.treffer('~w0', 12), true);
  assert.equal(w.tot, false); M.treffer('~w0', 12); assert.equal(w.tot, true); assert.ok(!M.ziele().has('~w0'));
  M.zeit = 100; const q = M.wachen[1]; M.treffer('~w1', 100); M.zeit = 140; M.treffer('~w1', 100); assert.equal(q.tot, false, 'nach 30 s Ruhe erholt');
  for (const [i, x] of M.wachen.entries()) if (x.posten === 0 && !x.tot) M.treffer('~w' + i, 999);
  assert.ok(M.gefallen.has(0)); assert.ok(r.nachrichten.some(([a, d]) => a === 'meldung' && /gefallen/.test(d)));
});

test('0.53.0: Großangriff greift an – die Horde läuft nicht nur umher, sondern beißt Spieler bzw. Wachen, auch bei Tagruhe', () => {
  const r = raum({ mil_sterblich: true, mil_angriff: 40, tagruhe: true, mil_panzer: false }), M = r.militaer, p = r.welt.grenze.posten[0];
  r.zombies.tageszeit = { ruhe: () => true, sichtFaktor: () => 1, dunkel: () => 0, hordeFaktor: () => 1 };
  const l = { x: p.x, z: p.z, ebene: 0, anim: 'stehen', lp: 100 }; r.lauf.set('a', l);
  r.zombies.beute = () => M.ziele();
  M.wachenSchritt = () => {};   // die Wachen schweigen: es geht um die Zombies
  const bisse = { spieler: 0, wache: 0 };
  for (let i = 0; i < 20 * 150; i++) { M.schritt(0.05); r.zombies.schritt(0.05, new Map([['a', l]]), (id, menge) => { if (M.treffer(id, menge)) bisse.wache++; else bisse.spieler++; }); }
  assert.ok(bisse.spieler + bisse.wache > 20, `Bisse ${JSON.stringify(bisse)}`);
  assert.ok(M.wachen.some(w => w.tot), 'mindestens eine Wache gefallen');
});

test('0.56.0: liegen eigene Aufnahmen im Asset-Ordner, rufen die Wachen nur damit, passend zu Mann/Frau', async () => {
  const { sagen } = await import('../server/stimmen.mjs'), { stimmeDatei } = await import('../gemeinsam/stimmen.mjs');
  const r = { clients: [], lauf: new Map(), gesagt: [], eigeneToene: () => ['eigen_halt_m.mp3', 'eigen_gesindel_w.mp3', 'sonst.mp3'] };
  for (let i = 0; i < 5; i++) sagen(r, 'soldat', 'soldat', 0, 0, () => i / 5, 'w');
  assert.ok(r.gesagt.every(m => stimmeDatei(m[0], m[1]) === 'eigen_gesindel_w.mp3'));
  assert.equal(stimmeDatei(...(sagen(r, 'soldat', 'soldat', 0, 0, () => 0, 'm'), r.gesagt.at(-1))), 'eigen_halt_m.mp3');
  r.eigeneToene = () => []; sagen(r, 'soldat', 'soldat', 0, 0, () => 0.99, 'm'); assert.match(stimmeDatei(...r.gesagt.at(-1)), /^stimme_.*_soldat\.wav$/);
});

test('0.69.1 Verlorener Posten: Leopard und Marder stehen verlassen da und lassen sich fahren; Neustart holt sie zurück', async () => {
  const { FahrSystem } = await import('../server/fahren.mjs');
  const r = raum(); r.onMessage = () => {}; r.state = { fahrzeuge: new Map() }; r.boden = null;
  r.fahr = new FahrSystem(r); r.militaer = new Militaer(r, mulberry(9));
  const p = 0, leo = r.militaer.panzer[p], mrd = r.militaer.marder[p], von = nr => r.fahr.liste.find(f => f.nr === nr);
  const l = { x: leo.x + Math.cos(leo.w) * 2.8, z: leo.z - Math.sin(leo.w) * 2.8, ebene: 0, queue: [], inv: { zaehle: () => 0 }, schutzT: 0 }; r.lauf.set('s', l);
  assert.ok(von(p) && von(p + MARDER_NR), 'beide stehen in der Fahrzeugliste');
  assert.equal(r.fahr.einsteigen('s', von(p).k), false, 'vor dem Fall nicht besteigbar'); assert.equal(r.fahr.fahrbar(von(p)), false);
  for (const w of r.militaer.wachen) if (w.posten === p) r.militaer.treffer('~w' + r.militaer.wachen.indexOf(w), 1e9);
  assert.ok(r.militaer.gefallen.has(p));
  const f = von(p);
  assert.ok(r.fahr.fahrbar(f)); assert.ok(r.fahr.fahrbar(von(p + MARDER_NR))); assert.equal(r.state.fahrzeuge.size, 2);
  assert.ok(Math.hypot(f.x - leo.x, f.z - leo.z) < 0.01, 'an der Stelle des Standpanzers'); assert.equal(welt.grenze.kasten[leo.kiste].aus, true);
  assert.ok(welt.kollision.blockiert(f.x, f.z, 0.4), 'das Fahrzeug ist ein Hindernis');
  assert.ok(r.nachrichten.some(([a, t]) => a === 'meldung' && /steigt ein/.test(t)));
  assert.equal(r.fahr.einsteigen('s', f.k), true); assert.equal(l.fz, f.k);
  r.militaer.neuStart();
  assert.equal(l.fz, null); assert.equal(r.fahr.fahrbar(f), false); assert.equal(r.state.fahrzeuge.size, 0); assert.ok(!welt.grenze.kasten[mrd.kiste].aus && !welt.grenze.kasten[leo.kiste].aus);
});
