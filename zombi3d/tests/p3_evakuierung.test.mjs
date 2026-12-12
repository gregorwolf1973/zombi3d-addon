// P3.2: Evakuierung – erst Aufgaben, dann Funkruf (Safehouse oder Funkgerät), Treffpunkt auf einer Straße, Wellen, der Bus fährt heran, alle steigen ein
// (Bots kommen mit) → Sieg und neues Spiel; liegen alle am Boden oder steigt niemand ein → gescheitert, später neuer Funkruf.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { GRUPPEN, ausOptionen, bereinige, laufzeit } from '../server/einstellungen.mjs';
import { evakOrte, busFrei, wegLaenge, wegOrt } from '../server/evakweg.mjs';
import { welt, freierPort, bis, warte } from './hilfe.mjs';

test('Verwaltung: Vorgaben; Tests ohne Evakuierung, solange sie keine nennen', () => {
  assert.ok(GRUPPEN.some(g => g.id === 'evakuierung'));
  assert.deepEqual(laufzeit(bereinige({})).evak, { an: true, aufgaben: 3, wartezeit: 180, einsteigezeit: 180, welle: 45, staerke: 100, neuNach: 30, pause: 90, niederlageNeu: false });
  assert.equal(ausOptionen({ zombies_grund: 0 }).evak.an, false);
});

test('Treffpunkte: auf Straßen 60–200 m vom Safehouse, Bus steht frei, Anfahrt lang und ohne Hindernis', () => {
  const von = { x: welt.kiste[0], z: welt.kiste[1] }, orte = evakOrte(welt, von), o = orte[0];
  assert.ok(orte.length > 20);
  const d = Math.hypot(o.x - von.x, o.z - von.z); assert.ok(d >= 60 && d <= 200, d);
  assert.ok(busFrei(welt.kollision, o.x, o.z, o.w)); assert.equal(o.stoert, 0); assert.ok(wegLaenge(o.anfahrt) >= 100);
  const ende = wegOrt(o.anfahrt, wegLaenge(o.anfahrt)); assert.ok(Math.hypot(ende.x - o.x, ende.z - o.z) < 0.1);
});

let server, url;
before(async () => {
  const port = await freierPort(); url = `http://127.0.0.1:${port}`;
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 1, afk_sekunden: 0, aufgaben: 2,
    evakuierung: { aufgaben: 2, wartezeit: 10, einsteigezeit: 40, welle: 3, neuNach: 5, pause: 5 } } });
});
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function beitreten(name) {
  const c = await new Client(url).joinOrCreate('zombi3d', { name });
  const s = { c, evak: null, meldungen: [], abschluss: null, neu: 0 };
  c.onMessage('evak', m => { s.evak = m; }); c.onMessage('meldung', t => s.meldungen.push(t)); c.onMessage('abschluss', m => { s.abschluss = m; }); c.onMessage('neu', () => s.neu++); c.onMessage('*', () => {});
  await bis(() => [...SpielRaum.alle].some(r => r.lauf.has(c.sessionId)));
  s.raum = [...SpielRaum.alle].find(r => r.lauf.has(c.sessionId)); s.l = s.raum.lauf.get(c.sessionId);
  return s;
}
const setzen = (l, x, z) => { l.x = x; l.z = z; l.ebene = 0; l.queue.length = 0; };

test('Ablauf bis zum Sieg und neues Spiel; Bots kommen mit', async () => {
  const s = await beitreten('Vera'), { raum, l, c } = s, E = raum.evak;
  try {
    await bis(() => s.evak?.phase === 'aufgaben'); assert.equal(s.evak.noetig, 2);
    c.send('funkruf'); await warte(200); assert.equal(E.phase, 'aufgaben');
    for (let i = 0; i < 2; i++) { const a = raum.aufgaben.offene()[0] ?? raum.aufgaben.ziehen('zombies'); raum.aufgaben.fertig(a); }
    await bis(() => E.phase === 'bereit'); assert.equal(E.phase, 'bereit');
    l.inv.entferne('funkgeraet', 9); setzen(l, 0, 0); c.send('funkruf'); await bis(() => s.meldungen.some(t => /Safehouse/.test(t))); assert.equal(E.phase, 'bereit');
    l.suUnsterblich = true; for (const [, b] of raum.bots.botListe()) b.suUnsterblich = true;
    l.inv.hinzu('funkgeraet', 1); c.send('funkruf');
    await bis(() => E.phase === 'warten', 8000); assert.equal(E.phase, 'warten', 'mit Funkgerät von überall');
    await bis(() => s.evak?.treff); const [tx, tz] = s.evak.treff;
    await bis(() => raum.zombies.lebend > 0, 8000); assert.ok(raum.zombies.lebend > 0, 'Angriffswelle');
    await bis(() => E.phase === 'anfahrt', 12000); await bis(() => s.evak?.bus);
    const erst = s.evak.bus; await warte(1200); assert.ok(Math.hypot(s.evak.bus[0] - erst[0], s.evak.bus[1] - erst[1]) > 2, 'der Bus fährt sichtbar');
    c.send('bus'); await warte(150); assert.ok(!l.anBord, 'erst wenn er steht');
    await bis(() => E.phase === 'einsteigen', 14000); assert.equal(E.phase, 'einsteigen');
    assert.ok(Math.hypot(E.fahrt.x - tx, E.fahrt.z - tz) < 0.5); assert.ok(raum.welt.kollision.blockiert(tx, tz, 0.3), 'der stehende Bus sperrt');
    raum.einst.evak.welle = 0; raum.zombies.liste.clear();
    const w = E.fahrt.w, nx = tx + Math.cos(w) * 2.5, nz = tz - Math.sin(w) * 2.5;
    setzen(l, nx + 30, nz); c.send('bus'); await warte(150); assert.ok(!l.anBord, 'zu weit weg');
    setzen(l, nx, nz); c.send('bus'); await bis(() => l.anBord); assert.ok(l.anBord);
    const alt = { x: l.x, z: l.z }; c.send('e', [1, 1, 0, 1, 0.1, 0]); raum.spielerGetroffen(c.sessionId, 50); await warte(300); assert.equal(l.lp, 100); assert.ok(Math.hypot(l.x - alt.x, l.z - alt.z) < 0.01, 'an Bord: sicher und still');
    c.send('bus'); await bis(() => !l.anBord); assert.ok(!raum.welt.kollision.blockiert(l.x, l.z, 0.3), 'ausgestiegen, frei'); c.send('bus'); await bis(() => l.anBord);
    await bis(() => E.phase === 'sieg', 35000); assert.equal(E.phase, 'sieg');
    assert.ok([...raum.lauf.values()].every(q => q.anBord), 'Bot ist dabei');
    await bis(() => s.abschluss); assert.ok(s.abschluss.sieg); assert.ok(s.abschluss.gerettet.includes('Vera'));
    l.inv.hinzu('bretter', 5); raum.barrikaden.setzen(raum.barrikaden.tueren[0], 60);
    await bis(() => s.neu === 1, 9000); assert.equal(s.neu, 1, 'neues Spiel');
    assert.equal(E.phase, 'aufgaben'); assert.equal(E.erledigt, 0); assert.ok(!l.anBord); assert.equal(l.inv.zaehle('bretter'), 0); assert.equal(raum.barrikaden.tueren[0].barr, 60, 'Barrikaden bleiben über Runden stehen');
    assert.ok(!raum.welt.kollision.sperre); assert.ok([...raum.behaelter.liste.values()].every(b => b.inhalt === null));
    const st = raum.welt.start[0]; assert.ok(Math.hypot(l.x - st.x, l.z - st.z) < 12, 'wieder am Safehouse');
  } finally { await c.leave(); }
});

test('Gescheitert: alle am Boden bzw. niemand eingestiegen; danach neuer Funkruf', async () => {
  await bis(() => SpielRaum.alle.size === 0, 5000);
  const s = await beitreten('Kai'), { raum, l } = s, E = raum.evak;
  try {
    raum.einst.evak.aufgaben = 0; await bis(() => E.phase === 'bereit');
    assert.ok(E.starten(s.c.sessionId));
    l.suUnsterblich = false; l.unten = true; for (const [, b] of raum.bots.botListe()) b.unten = true;
    await bis(() => E.phase === 'gescheitert'); assert.equal(E.phase, 'gescheitert');
    await bis(() => E.phase === 'bereit', 9000); assert.equal(E.phase, 'bereit');
    raum.einst.evak.wartezeit = 2; raum.einst.evak.einsteigezeit = 2; raum.einst.evak.welle = 0;
    assert.ok(E.starten(s.c.sessionId)); l.unten = false; setzen(l, 0, 0);
    for (const [, b] of raum.bots.botListe()) { b.unten = false; setzen(b, 1, 0); }
    await bis(() => E.phase === 'gescheitert', 9000); assert.equal(E.phase, 'gescheitert');
    await bis(() => s.meldungen.some(t => /Niemand ist eingestiegen/.test(t)), 5000);   // die Meldung kommt über das Netz erst kurz nach dem Phasenwechsel
    assert.ok(s.meldungen.some(t => /Niemand ist eingestiegen/.test(t)));
  } finally { await s.c.leave(); }
});
