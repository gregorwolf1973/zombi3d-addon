// Zufallsfunde: erstes Einsteigen, erstes Verstecken, erledigte Zombies – nur für Menschen, je Ort ein Versuch je Spiel, Schalldämpfer gedeckelt, voll → Boden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { ausOptionen, grundwerte, GRUPPEN } from '../server/einstellungen.mjs';
import { ZufallsFunde, ZUFALL_LISTEN } from '../server/zufallsfunde.mjs';
import { zufallStand, spielstandLoeschen } from '../server/spielstand.mjs';
import { Lauf } from '../server/spieler.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

const AN = { fahrzeug: 50, versteck: 30, zombie: 3, daempfer: 8, daempferPolizei: 25, daempferMax: 2 };
let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, fahr_schluessel: false, zufallsfunde: AN } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function eintreten(name) {
  const c = new Client(url), raum = await c.create('zombi3d', { name });
  raum.meldungen = []; raum.onMessage('meldung', m => raum.meldungen.push(m)); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  const s = matchMaker.getLocalRoomById(raum.roomId); s.zombies.nachschubAn = false; s.zombies.liste.clear();
  return { raum, s, sid: raum.sessionId, l: s.lauf.get(raum.sessionId) };
}
// fester Zufall: die genannten Werte der Reihe nach; ein weiterer Wurf wäre ein Fehler
const folge = (...w) => { const f = () => { assert.ok(w.length, 'unerwarteter Wurf'); return w.shift(); }; f.rest = () => w.length; return f; };
const nie = () => assert.fail('hier darf nicht gewürfelt werden');
const pkw = s => s.fahr.liste.filter(f => f.klasse === 'pkw' && s.fahr.fahrbar(f));
const davor = (s, l, f) => { const p = s.fahr.platzNeben(f); Object.assign(l, { x: p.x, z: p.z, ebene: 0, schutzT: 999 }); return p; };

test('Einstellungen: Vorgaben, Verwaltung, 0 = aus; Tests ohne Funde, solange sie nichts nennen', () => {
  assert.ok(GRUPPEN.some(g => g.id === 'zufallsfunde'));
  assert.deepEqual(grundwerte().zufallsfunde, AN);
  assert.deepEqual(ausOptionen({}).zufall, { fahrzeug: 0.5, versteck: 0.3, zombie: 0.03, daempfer: 0.08, daempferPolizei: 0.25, daempferMax: 2 });
  const aus = ausOptionen({ zombies_grund: 0 }).zufall; assert.equal(aus.fahrzeug + aus.versteck + aus.zombie, 0);
});

test('Ziehen: passende Munition, kein Medikit, kein zweites Funkgerät, Schalldämpfer selten und gedeckelt', () => {
  spielstandLoeschen();
  const l = new Lauf({ x: 0, z: 0, blick: 0 }, 0), z = new ZufallsFunde({ einst: { zufall: { daempferMax: 1e9 } } }, mulberry32(5)), N = 40000;
  for (const liste of Object.values(ZUFALL_LISTEN)) assert.ok(!('medikit' in liste));
  l.w.plaetze = [null, { art: 'gewehr', mag: 1 }]; l.inv.hinzu('funkgeraet', 1);
  const anteil = d => { const je = {}; for (let i = 0; i < N; i++) { const f = z.ziehe('fahrzeug', l, d); je[f.id] = (je[f.id] ?? 0) + 1; } return je; };
  const a = anteil(0.08), p = anteil(0.25);
  assert.deepEqual(Object.keys(a).sort(), ['benzin', 'mun_gewehr', 'schalldaempfer', 'taschenlampe', 'verband']);
  assert.ok(Math.abs(a.schalldaempfer / N - 0.08) < 0.01 && Math.abs(p.schalldaempfer / N - 0.25) < 0.01);
  spielstandLoeschen(); z.raum.einst.zufall.daempferMax = 2;
  assert.equal(anteil(0.25).schalldaempfer, 2, 'Deckel je Spiel'); spielstandLoeschen(); assert.equal(zufallStand.daempfer, 0);
  assert.equal(z.ziehe('versteck', new Lauf({ x: 0, z: 0, blick: 0 }, 0), 0, 0.5).id !== undefined, true);
});

test('Fahrzeug: ein Versuch je Fahrzeug und Spiel; Bots zählen nicht; voll → Boden; Polizei; neues Spiel setzt zurück', async () => {
  spielstandLoeschen();
  const { raum, s, sid, l } = await eintreten('Finder'), [a, b, c, d] = pkw(s), zf = s.zufallsfunde, ein = f => s.fahr.einsteigen(sid, f.k);
  assert.ok(d, 'vier fahrbare Autos');
  // Bot und AFK-Vertretung: kein Wurf, der Versuch bleibt
  zf.rnd = nie;
  for (const k of ['bot', 'afkBot']) { l[k] = {}; davor(s, l, a); assert.ok(ein(a)); s.fahr.aussteigen(sid); l[k] = null; }
  assert.equal(zufallStand.fahrzeuge.size, 0);
  // Fund: Chance, kein Dämpfer, Munition, Waffenart
  zf.rnd = folge(0.49, 0.99, 0, 0); davor(s, l, a); const vor = l.inv.zaehle('mun_pistole'); assert.ok(ein(a));
  assert.equal(l.inv.zaehle('mun_pistole'), vor + 12); assert.equal(zf.rnd.rest(), 0);
  assert.ok(await bis(() => raum.meldungen.some(m => m.startsWith('Im Handschuhfach gefunden: Pistolenmunition × 12'))), raum.meldungen.join(' | '));
  // wieder ein- und aussteigen, auch nach Neustart: nie wieder
  zf.rnd = nie; s.fahr.aussteigen(sid); davor(s, l, a); assert.ok(ein(a)); s.fahr.aussteigen(sid);
  s.neustart(sid, l); davor(s, l, a); assert.ok(ein(a)); s.fahr.aussteigen(sid);
  // Fehlwurf verbraucht den Versuch
  zf.rnd = folge(0.5); davor(s, l, b); assert.ok(ein(b)); s.fahr.aussteigen(sid); zf.rnd = nie; davor(s, l, b); assert.ok(ein(b)); s.fahr.aussteigen(sid);
  // volles Inventar: liegt neben dem Fahrzeug, wo man stand
  while (l.inv.hinzu('messer', 1)) { /* füllen */ }
  zf.rnd = folge(0, 0.99, 0.99); const p = davor(s, l, c); assert.ok(ein(c));   // letzter Eintrag der Liste: Benzin
  const liegt = [...s.boden.liste.values()]; assert.equal(liegt.length, 1); assert.equal(liegt[0].item.id, 'benzin'); assert.ok(Math.hypot(liegt[0].x - p.x, liegt[0].z - p.z) < 0.01);
  assert.ok(await bis(() => raum.meldungen.some(m => m.includes('Inventar voll, liegt neben dem Fahrzeug'))));
  s.fahr.aussteigen(sid);
  // Polizeiwagen: 20 % Wurf trifft den Dämpfer nur dort (25 % statt 8 %)
  d.art = 'polizei'; d.klasse = 'polizei'; l.inv.plaetze.length = 0; zf.rnd = folge(0, 0.2); davor(s, l, d); assert.ok(ein(d)); assert.equal(l.inv.zaehle('schalldaempfer'), 1); s.fahr.aussteigen(sid);
  // neues Spiel: wieder ein Versuch; Chance 0 = aus (und nichts wird verbraucht)
  s.neuesSpiel(); assert.equal(zufallStand.fahrzeuge.size, 0);
  s.einst.zufall.fahrzeug = 0; zf.rnd = nie; davor(s, l, a); assert.ok(ein(a)); assert.equal(zufallStand.fahrzeuge.size, 0); s.fahr.aussteigen(sid);
  s.einst.zufall.fahrzeug = 0.5; zf.rnd = folge(0.9); davor(s, l, a); assert.ok(ein(a)); assert.equal(zf.rnd.rest(), 0);
  await raum.leave();
});

test('Verstecken: ein Versuch je Versteck, Bots nicht, Meldung nennt den Ort', async () => {
  spielstandLoeschen();
  const { raum, s, sid, l } = await eintreten('Verstecker'), [v, w] = [...s.verstecke.v.liste.values()], zf = s.zufallsfunde;
  const rein = o => { Object.assign(l, { x: o.x, z: o.z, ebene: o.ebene ?? 0, schutzT: 999 }); assert.ok(s.verstecke.betreten(sid, o.id), o.id); s.verstecke.verlassen(sid); };
  zf.rnd = nie; l.bot = {}; rein(v); l.bot = null;
  const vor = l.inv.zaehle('verband'); zf.rnd = folge(0.29, 0.99, 0.5); rein(v);   // 0,5 → Verband
  assert.equal(l.inv.zaehle('verband'), vor + 1);
  assert.ok(await bis(() => raum.meldungen.some(m => /^(Im Schrank|Unter dem Bett) gefunden: Verband$/.test(m))), raum.meldungen.join(' | '));
  zf.rnd = nie; rein(v);
  zf.rnd = folge(0.3); rein(w); zf.rnd = nie; rein(w);
  await raum.leave();
  // auch wenn alle gehen und neu kommen: kein neuer Versuch im selben Spiel
  const n = await eintreten('Verstecker'); n.s.zufallsfunde.rnd = nie; Object.assign(n.l, { x: v.x, z: v.z, ebene: v.ebene ?? 0 }); assert.ok(n.s.verstecke.betreten(n.sid, v.id));
  await n.raum.leave();
});

test('Zombies: selten liegt etwas beim Körper – nur wenn ein Mensch ihn erledigt', async () => {
  spielstandLoeschen();
  const { raum, s, sid, l } = await eintreten('Jaeger'), o = offenerPlatz(10), zf = s.zufallsfunde;
  Object.assign(l, { x: o.x + 5, z: o.z, schutzT: 999 }); s.boden.liste.clear();
  const toeten = wer => { const z = s.zombies.spawn(o.x, o.z, 0); s.zombies.treffer(z, 1e6, l.x, l.z, wer); return z; };
  zf.rnd = nie; toeten(null); l.bot = {}; toeten(sid); l.bot = null; assert.equal(s.boden.liste.size, 0);
  zf.rnd = folge(0.03); toeten(sid); assert.equal(s.boden.liste.size, 0, '3 %: knapp daneben');
  zf.rnd = folge(0.029, 0.99, 0.99); const z = toeten(sid);   // kein Dämpfer, Verband
  const [b] = [...s.boden.liste.values()]; assert.equal(b.item.id, 'verband'); assert.ok(Math.abs(Math.hypot(b.x - z.x, b.z - z.z) - 0.6) < 0.01 && b.x > z.x, 'neben dem Körper, zum Schützen hin');
  assert.ok(await bis(() => raum.meldungen.includes('Beim Zombie liegt etwas: Verband')));
  zf.rnd = folge(0, 0.019); toeten(sid); assert.equal([...s.boden.liste.values()].at(-1).item.id, 'schalldaempfer', 'ganz selten: 2 %');
  s.zombies.treffer(z, 1e6, l.x, l.z, sid);   // Leiche noch einmal getroffen: kein Wurf
  await raum.leave();
});

test('26.12. nur Waffen ohne Munitionspäckchen (MG5, G28, Panzerfaust): Pistolenmunition statt Serverfehler', () => {
  const Z = Object.assign(Object.create(ZufallsFunde.prototype), { rnd: () => 0, raum: { einst: { zufall: { daempferMax: 0 } } } }), l = { w: { plaetze: [{ art: 'mg5' }, { art: 'g28' }, { art: 'panzerfaust' }, null] }, inv: { zaehle: () => 0 } };
  const liste = Object.entries(ZUFALL_LISTEN.fahrzeug), summe = liste.reduce((s, [, g]) => s + g, 0); let bis = 0; for (const [id, g] of liste) { if (id === 'mun') break; bis += g; }
  let n = 0; Z.rnd = () => (n++ === 1 ? (bis + 0.01) / summe : 0.5); const f = Z.ziehe('fahrzeug', l, 0); assert.equal(f.id, 'mun_pistole'); assert.ok(f.n > 0);
});
