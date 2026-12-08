// P3.1: Barrikaden am Safehouse – nur dort, von innen mit Brettern; sperren Körper, nicht Schüsse; Zombies brechen sie (Brecher schneller),
// Spieler und Bots klettern hinüber (nie unrettbar versperrt), Bots holen Bretter und reparieren.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { GRUPPEN, ausOptionen, bereinige, laufzeit } from '../server/einstellungen.mjs';
import { barrikadeTueren, naechsteBarrikade, barrSeite } from '../gemeinsam/barrikade.mjs';
import { ROLLE, ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { welt, freierPort, bis } from './hilfe.mjs';

const inn = welt.innen, k = welt.kollision, tueren = barrikadeTueren(inn), T = tueren[0];
const innen = (m = 1) => ({ x: T.x - T.nx * m, z: T.z - T.nz * m }), aussen = (m = 1) => ({ x: T.x + T.nx * m, z: T.z + T.nz * m });

test('Verwaltung: Vorgaben, abschaltbar; Tests ohne Bot-Bauen', () => {
  assert.ok(GRUPPEN.some(g => g.id === 'barrikaden'));
  assert.deepEqual(laufzeit(bereinige({})).barrikaden, { an: true, brett: 35, dauer: 3, schaden: 2, zugleich: 4, brecher: 4, bots: true, kiste: 24, scheibe: 12, fensterZugleich: 2, klettern: 2.2, andrang: 5 });
  assert.equal(ausOptionen({ zombies_grund: 0 }).barrikaden.bots, false);
});

test('Nur das Safehouse; Bretter sperren Körper, Wege und Bisse, lassen aber Blick und Schüsse durch', () => {
  assert.equal(T, inn.haeuser[T.hk].haustuer, 'die Haustür steht vorn'); assert.ok(tueren.every(t => inn.haeuser[t.hk].plan.lager));
  assert.equal(naechsteBarrikade(tueren, T.x + 5, T.z), null);
  const a = innen(), b = aussen();
  inn.setzeTuer(T.id, 1);
  try {
    assert.ok(!k.blockiert(T.x, T.z, 0.35)); assert.ok(k.sichtfreiBreit(a.x, a.z, b.x, b.z, 0.3));
    inn.setzeBarrikade(T.id, 35);
    assert.ok(k.blockiert(T.x, T.z, 0.35), 'Körper gesperrt'); assert.ok(k.sichtfrei(a.x, a.z, b.x, b.z), 'durch die Lücken sieht man');
    assert.ok(!k.sichtfreiBreit(a.x, a.z, b.x, b.z, 0.3)); assert.ok(k.barrikadeZwischen(a.x, a.z, b.x, b.z)); assert.ok(!k.barrikadeZwischen(a.x, a.z, innen(3).x, innen(3).z));
    assert.equal(inn.lenken(b.x, b.z, a.x, a.z)?.tuer, T.id, 'Zombies schlagen gegen die Bretter');
    let [x, z] = [b.x, b.z]; for (let i = 0; i < 60; i++) [x, z] = k.bewege(x, z, x - T.nx * 0.1, z - T.nz * 0.1, ZOMBIE_RADIUS);
    assert.equal(barrSeite(T, x, z), 1, 'niemand läuft hindurch');
  } finally { inn.setzeBarrikade(T.id, 0); inn.setzeTuer(T.id, 0); }
  assert.ok(!k.barrikadeZwischen(a.x, a.z, b.x, b.z));
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 0, afk_sekunden: 0, barrikaden: { dauer: 0.5, bots: false }, vorraete: true } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function beitreten(name) {
  const c = await new Client(url).joinOrCreate('zombi3d', { name });
  const stand = new Map(), meldungen = [];
  c.onMessage('bar', l => { for (const [id, w] of l) stand.set(id, w); }); c.onMessage('meldung', t => meldungen.push(t)); c.onMessage('*', () => {});
  await bis(() => [...SpielRaum.alle].some(r => r.lauf.has(c.sessionId)));
  const raum = [...SpielRaum.alle].find(r => r.lauf.has(c.sessionId));
  return { c, raum, l: raum.lauf.get(c.sessionId), stand, meldungen };
}
const setzen = (l, p) => { l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; };

test('Bauen, Klettern, Zombies brechen die Bretter, Brecher schneller', async () => {
  const s = await beitreten('Anna'), { raum, l, c } = s, S = raum.welt.innen.tueren.get(T.id);
  try {
    await bis(() => s.stand.has(T.id)); assert.equal(s.stand.get(T.id), 0);
    setzen(l, innen()); c.send('barrikade'); await bis(() => s.meldungen.some(t => /keine Bretter/.test(t)));
    l.inv.hinzu('bretter', 4);
    setzen(l, aussen()); c.send('barrikade'); await bis(() => s.meldungen.some(t => /nur von innen/.test(t)));
    setzen(l, innen()); c.send('barrikade'); await bis(() => S.barr === 35, 4000);
    assert.equal(S.barr, 35); assert.equal(l.inv.zaehle('bretter'), 3); assert.ok(S.offen, 'Tür offen, Bretter davor');
    await bis(() => s.stand.get(T.id) === 35);
    c.send('tuer', T.id); await bis(() => s.meldungen.some(t => /verbarrikadiert/.test(t))); assert.ok(S.offen);
    // hinüber und zurück
    c.send('klettern'); await bis(() => barrSeite(T, l.x, l.z) > 0, 3000); assert.equal(barrSeite(T, l.x, l.z), 1); assert.ok(!k.blockiert(l.x, l.z, 0.35));
    c.send('klettern'); await bis(() => l.aktion?.art === 'klettern'); raum.spielerGetroffen(c.sessionId, 5); assert.ok(l.aktion, 'ein Treffer hält das Klettern nicht auf');
    await bis(() => barrSeite(T, l.x, l.z) < 0, 3000); assert.equal(barrSeite(T, l.x, l.z), -1);
    // gleichzeitig begrenzt, Brecher schneller
    const B = raum.barrikaden, z = { ...aussen(0.7), rolle: ROLLE.normal, ebene: 0 };
    raum.einst.barrikaden.schaden = 2; B.setzen(S, 100); B.zahl.clear();
    for (let i = 0; i < 12; i++) B.schlag(S, 1, z);
    assert.equal(S.barr, 92, 'höchstens vier zugleich'); B.zahl.clear(); B.schlag(S, 1, { ...z, rolle: ROLLE.brecher }); assert.equal(S.barr, 84);
    B.schlag(S, 1, { ...z, ...aussen(6) }); assert.equal(S.barr, 84, 'von weitem keine Wirkung');
    // ein Zombie von draußen bricht durch und kommt herein, ohne durch die Bretter zu beißen
    raum.einst.barrikaden.schaden = 25; B.setzen(S, 40); l.suUnsterblich = false; l.lp = 100;
    setzen(l, innen(2.5));
    const zombie = raum.zombies.spawn(aussen(4).x, aussen(4).z, 0, 0, {}, ROLLE.normal); zombie.ziel = c.sessionId; zombie.blick = Math.atan2(-T.nx, -T.nz);
    await bis(() => S.barr < 40, 8000); assert.ok(S.barr < 40, 'Bretter nehmen Schaden'); assert.equal(l.lp, 100);
    await bis(() => !(S.barr > 0), 8000); assert.ok(!(S.barr > 0));
    await bis(() => l.lp < 100, 8000); assert.ok(l.lp < 100, 'danach kommt er herein');
    raum.zombies.liste.clear();
  } finally { await c.leave(); }
});

test('Bots: holen Bretter aus der Kiste, reparieren und klettern dem Menschen nach', async () => {
  await bis(() => SpielRaum.alle.size === 0, 5000);
  const s = await beitreten('Bernd'), { raum, l } = s, S = raum.welt.innen.tueren.get(T.id);
  try {
    raum.einst.barrikaden.bots = true; raum.einst.bots = { anzahl: 1, afk: 0, vertretung: 0 }; raum.bots.anpassen();
    const [, bl] = raum.bots.botListe()[0];
    setzen(l, innen(4));
    await bis(() => S.barr > 0, 30000);
    assert.ok(S.barr > 0, `Bot baut (Bretter ${bl.inv.zaehle('bretter')}, Auftrag ${bl.bot.plan.auftrag?.art})`);
    raum.einst.barrikaden.bots = false; bl.bot.plan.auftrag = null; raum.barrikaden.setzen(S, 100); bl.aktion = null;
    setzen(l, aussen(7)); setzen(bl, innen(2));
    await bis(() => barrSeite(T, bl.x, bl.z) > 0, 20000); assert.equal(barrSeite(T, bl.x, bl.z), 1, 'Bot klettert hinaus'); assert.ok(S.barr > 0);
    setzen(l, innen(5));
    await bis(() => barrSeite(T, bl.x, bl.z) < 0, 20000); assert.equal(barrSeite(T, bl.x, bl.z), -1, 'und wieder herein');
  } finally { await s.c.leave(); }
});
