// Safehouse-Zugänge (0.26.0): die Kirche hat neben der Haustür Seitentüren und Fenster. Alle lassen sich vernageln; Fenster sperren den Körper immer (Blick und
// Schüsse erst, wenn offen, zerbrochen oder vernagelt), man und Zombies steigen hindurch; Zombies verteilen sich auf die Zugänge; Bretter-Vorrat und Bots.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { bereinige, laufzeit } from '../server/einstellungen.mjs';
import { fuellen } from '../server/fundtabellen.mjs';
import { barrikadeTueren, barrSeite } from '../gemeinsam/barrikade.mjs';
import { zugangQuellen } from '../gemeinsam/nachtlicht.mjs';
import { ROLLE, KOERPER_RADIUS, ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { welt, freierPort, bis, warte } from './hilfe.mjs';

const inn = welt.innen, k = welt.kollision, alle = barrikadeTueren(inn), H = inn.haeuser[alle[0].hk];
const fenster = alle.filter(t => t.fenster), seitentueren = alle.filter(t => t.zugang && !t.fenster);
const vor = (t, m) => ({ x: t.x + t.nx * m, z: t.z + t.nz * m }), hinter = (t, m = 1) => vor(t, -m);

test('Daten: zwei Seitentüren und sechs Fenster, nur in der Kirche; Wände haben dort Öffnungen', () => {
  assert.equal(alle.length, 9); assert.equal(alle[0], H.haustuer); assert.equal(seitentueren.length, 2); assert.equal(fenster.length, 6);
  assert.deepEqual(inn.haeuser.filter(h => h.zugaenge || h.plan.zugaenge), [H]);
  assert.equal(H.plan.waende.flatMap(w => w.oe).filter(o => o[4] === 'zugang').length, 8);
  assert.equal(new Set(alle.map(t => `${t.nx.toFixed(1)}/${t.nz.toFixed(1)}`)).size, 3, 'an drei Seiten');
  for (const a of alle) for (const b of alle) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 3.9, 'Zugänge weit genug auseinander (je eigener Bauplatz)');
  assert.equal(zugangQuellen(inn).length, 6, 'nachts fällt aus jedem Fenster Licht');
});

test('Vor jedem Zugang ist innen und außen Platz, innen führt ein Weg vom Eingang hin', () => {
  const G = 0.2, [x0, z0, x1, z1] = H.plan.bbox, nx = Math.ceil((x1 - x0) / G) + 1, nz = Math.ceil((z1 - z0) / G) + 1, ix = x => Math.round((x - x0) / G), iz = z => Math.round((z - z0) / G);
  const da = new Uint8Array(nx * nz), start = [ix(H.plan.eingang[0]), iz(H.plan.eingang[1])], reihe = [start]; da[start[0] * nz + start[1]] = 1;
  for (let n = 0; n < reihe.length; n++) { const [i, j] = reihe[n]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || da[u * nz + v] || k.blockiert(x0 + u * G, z0 + v * G, KOERPER_RADIUS)) continue; da[u * nz + v] = 1; reihe.push([u, v]); } }
  for (const t of alle) {
    const p = hinter(t, 1), q = vor(t, 1.4);
    assert.ok(!k.blockiert(p.x, p.z, KOERPER_RADIUS + 0.1), t.id + ' innen frei'); assert.ok(da[ix(p.x) * nz + iz(p.z)], t.id + ' erreichbar');
    assert.ok(!k.blockiert(q.x, q.z, ZOMBIE_RADIUS + 0.1), t.id + ' außen frei');
  }
});

test('Fenster sperren den Körper immer, Blick und Schüsse nur mit heiler Scheibe; Seitentüren wie die Haustür', () => {
  const f = fenster[0], a = hinter(f), b = vor(f, 1);
  try {
    assert.ok(k.blockiert(f.x, f.z, 0.3) && !k.sichtfrei(a.x, a.z, b.x, b.z), 'Scheibe heil');
    for (const z of [1, 2]) { inn.setzeTuer(f.id, z); assert.ok(k.sichtfrei(a.x, a.z, b.x, b.z), 'hindurchsehen'); assert.ok(k.blockiert(f.x, f.z, 0.3), 'Brüstung'); assert.ok(inn.fensterFrei(f)); }
    assert.ok(k.barrikadeZwischen(a.x, a.z, b.x, b.z), 'kein Biss durchs Fenster'); assert.ok(!k.sichtfreiBreit(a.x, a.z, b.x, b.z, 0.3));
    inn.setzeBarrikade(f.id, 60); assert.ok(!inn.fensterFrei(f)); assert.ok(k.sichtfrei(a.x, a.z, b.x, b.z), 'durch die Lücken');
    assert.ok(inn.fensterHub(f.x, f.z) > 0.5); assert.equal(inn.fensterHub(b.x, b.z), 0);
    const t = seitentueren[0], c = hinter(t), d = vor(t, 1);
    assert.ok(k.blockiert(t.x, t.z, 0.3) && !k.sichtfrei(c.x, c.z, d.x, d.z)); inn.setzeTuer(t.id, 1);
    assert.ok(!k.blockiert(t.x, t.z, 0.3) && k.sichtfreiBreit(c.x, c.z, d.x, d.z, 0.3));
    inn.setzeBarrikade(t.id, 35); assert.ok(k.blockiert(t.x, t.z, 0.3) && k.barrikadeZwischen(c.x, c.z, d.x, d.z)); assert.ok(k.sichtfrei(c.x, c.z, d.x, d.z));
  } finally { for (const t of alle) inn.setzeBarrikade(t.id, 0); inn.tuerenZurueck(); }
  assert.ok(fenster.every(t => !t.offen && !t.kaputt), 'neues Spiel: alles wieder zu');
});

test('Zombies wählen den nahen Zugang, bei Andrang einen anderen; Wegfeld führt zu allen; Bots und Spieler über die Haustür', () => {
  inn.setzeTuer(H.haustuer.id, 0);
  const p = { x: H.plan.lager.start[0].x, z: H.plan.lager.start[0].z };
  assert.equal(inn.feldZiele(p).length, 9); assert.ok(Math.hypot(inn.feldZiel(p).x - vor(H.haustuer, 1.4).x, inn.feldZiel(p).z - vor(H.haustuer, 1.4).z) < 0.01);
  for (const t of alle) {
    const z = {}, q = vor(t, 2), l = inn.lenken(q.x, q.z, p.x, p.z, 0, 0, z);
    assert.ok(l, t.id); assert.equal(z.zugang, t.id, 'vor ' + t.id);
  }
  const f = fenster[0], q = vor(f, 1.5), z = {};
  try {
    f.voll = true; inn.lenken(q.x, q.z, p.x, p.z, 0, 0, z); assert.notEqual(z.zugang, f.id, 'voll: woandershin');
    const z2 = { zugangAlt: f.id }; inn.lenken(q.x, q.z, p.x, p.z, 0, 0, z2); assert.equal(z2.zugang, f.id, 'wer schon dort ist, bleibt');
    f.voll = false;
    assert.equal(inn.lenken(vor(f, 0.5).x, vor(f, 0.5).z, p.x, p.z).tuer, f.id, 'heile Scheibe: dagegenschlagen');
    inn.setzeTuer(f.id, 2); assert.equal(inn.lenken(vor(f, 0.6).x, vor(f, 0.6).z, p.x, p.z).kletter, f.id, 'zerbrochen: hineinsteigen');
    inn.setzeBarrikade(f.id, 35); assert.equal(inn.lenken(vor(f, 0.6).x, vor(f, 0.6).z, p.x, p.z).tuer, f.id, 'vernagelt: erst die Bretter');
  } finally { f.voll = false; inn.setzeBarrikade(f.id, 0); inn.tuerenZurueck(); }
});

test('Einstellungen: alte gespeicherte Werte bleiben, neue bekommen Vorgaben; Bretter in der Kiste in Stapeln', () => {
  const alt = bereinige({ barrikaden: { an: true, brett: 50, dauer: 2, schaden: 3, zugleich: 6, brecher: 2, bots: false } });
  assert.deepEqual(laufzeit(alt).barrikaden, { an: true, brett: 50, dauer: 2, schaden: 3, zugleich: 6, brecher: 2, bots: false, kiste: 24, scheibe: 12, fensterZugleich: 2, klettern: 2.2, andrang: 5 });
  const V = { moebel: 0.3, wasser: 1, konserve: 1, riegel: 1, bretter: 1 }, bretter = a => a.filter(e => e.id === 'bretter').map(e => e.n);
  assert.deepEqual(bretter(fuellen('safekiste', Math.random, 1, 1, V, 24)), [10, 10, 4]); assert.deepEqual(bretter(fuellen('safekiste', Math.random, 1, 1, V, 0)), []);
  assert.deepEqual(bretter(fuellen('safekiste', Math.random, 1, 1, null, 24)), [], 'Vorräte aus: keine Bretter');
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 0, afk_sekunden: 0, barrikaden: { dauer: 0.5, bots: false }, vorraete: true } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function beitreten(name) {
  await bis(() => SpielRaum.alle.size === 0, 5000);
  const c = await new Client(url).joinOrCreate('zombi3d', { name });
  const stand = new Map(), tueren = new Map(), meldungen = [];
  c.onMessage('bar', l => { for (const [id, w] of l) stand.set(id, w); }); c.onMessage('td', l => { for (const [id, z] of l) tueren.set(id, z); }); c.onMessage('meldung', t => meldungen.push(t)); c.onMessage('*', () => {});
  await bis(() => [...SpielRaum.alle].some(r => r.lauf.has(c.sessionId)));
  const raum = [...SpielRaum.alle].find(r => r.lauf.has(c.sessionId));
  const S = raum.welt.innen, K = raum.welt.kollision, Zg = barrikadeTueren(S);   // die Welt des Servers (eigene Objekte)
  return { c, raum, S, K, Zg, F: Zg.filter(t => t.fenster), T: Zg.filter(t => t.zugang && !t.fenster), haus: S.haeuser[Zg[0].hk], l: raum.lauf.get(c.sessionId), stand, tueren, meldungen };
}
const setzen = (l, p) => { l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; };

test('Spieler: Fenster nur von innen öffnen, vernageln, durch offene Fenster klettern', async () => {
  const s = await beitreten('Anna'), { raum, l, c, K } = s, F = s.F[1];
  try {
    await bis(() => s.stand.size === 9);
    setzen(l, vor(F, 1)); c.send('tuer', F.id); await bis(() => s.meldungen.some(t => /nur von innen/.test(t))); assert.ok(!F.offen);
    c.send('klettern'); await warte(250); assert.ok(!l.aktion, 'geschlossenes Fenster: kein Klettern');
    setzen(l, hinter(F)); c.send('tuer', F.id); await bis(() => F.offen); await bis(() => s.tueren.get(F.id) === 1);
    c.send('klettern'); await bis(() => barrSeite(F, l.x, l.z) > 0, 3000); assert.equal(barrSeite(F, l.x, l.z), 1); assert.ok(!K.blockiert(l.x, l.z, 0.3));
    c.send('klettern'); await bis(() => barrSeite(F, l.x, l.z) < 0, 3000); assert.equal(barrSeite(F, l.x, l.z), -1);
    c.send('tuer', F.id); await bis(() => !F.offen);
    l.inv.hinzu('bretter', 2); setzen(l, hinter(F)); c.send('barrikade'); await bis(() => F.barr === 35, 4000);
    assert.equal(F.barr, 35); assert.ok(F.offen); await bis(() => s.stand.get(F.id) === 35);
    c.send('tuer', F.id); await bis(() => s.meldungen.some(t => /Fenster ist verbarrikadiert/.test(t)));
    const t = s.T[1]; setzen(l, hinter(t)); c.send('barrikade'); await bis(() => t.barr === 35, 4000); assert.equal(t.barr, 35, 'Seitentür vernagelt');
    // seit 0.99.149 bleiben Bretter über ein neues Spiel hinweg (bleibende Schäden; erst „Welt neu beginnen“ räumt sie), Fenster gehen zu
    raum.neuesSpiel(); assert.equal(F.barr, 35); assert.equal(t.barr, 35); assert.ok(s.F.every(q => !q.offen && !q.kaputt));
  } finally { await c.leave(); }
});

test('Zombie: Scheibe einschlagen, einsteigen (einer nach dem anderen), Treffer wirft zurück, vernagelt erst die Bretter', async () => {
  const s = await beitreten('Cleo'), { raum, l, c, S, K, haus } = s, F = s.F[3], Z = raum.zombies;
  try {
    Object.assign(raum.einst.barrikaden, { scheibe: 1, klettern: 1.2, schaden: 25 });
    l.suUnsterblich = true; setzen(l, hinter(F, 3));
    const neu = (m, quer = 0) => { const q = vor(F, m), z = Z.spawn(q.x - F.nz * quer, q.z + F.nx * quer, 0, 0, {}, ROLLE.normal); z.ziel = c.sessionId; z.blick = Math.atan2(-F.nx, -F.nz); z.lp = z.lpMax = 1e5; return z; };
    const a = neu(2.5), b = neu(3, 0.5);
    await bis(() => F.kaputt, 10000); assert.ok(F.kaputt, 'Scheibe zerbrochen');
    await bis(() => a.kletter || b.kletter, 8000); assert.ok(a.kletter || b.kletter);
    let zugleich = 0; const drin = z => S.hausAn(z.x, z.z) === haus.k && barrSeite(F, z.x, z.z) < 0 && !z.kletter;
    await bis(() => { zugleich = Math.max(zugleich, (a.kletter ? 1 : 0) + (b.kletter ? 1 : 0)); return drin(a) && drin(b); }, 15000);
    assert.equal(zugleich, 1, 'immer nur einer im Fenster'); assert.ok(drin(a) && drin(b), 'beide drin');
    // Treffer während des Einsteigens: zurück nach draußen
    Z.liste.clear(); const d = neu(0.7); await bis(() => d.kletter, 5000); assert.ok(d.kletter);
    Z.treffer(d, 1, d.x - F.nx, d.z - F.nz, null); assert.ok(!d.kletter); assert.equal(barrSeite(F, d.x, d.z), 1, 'fällt zurück'); assert.ok(!K.blockiert(d.x, d.z, ZOMBIE_RADIUS - 0.02));
    // vernagelt: erst die Bretter, nie hindurchbeißen
    Z.liste.clear(); raum.barrikaden.setzen(F, 60); l.suUnsterblich = false; l.lp = 100; setzen(l, hinter(F, 0.7));
    const e = neu(0.8);
    await bis(() => F.barr < 60, 5000); assert.ok(F.barr < 60 && F.barr > 0, 'schlägt gegen die Bretter, auch wenn der Mensch dicht dahinter steht'); assert.equal(l.lp, 100);
    await bis(() => !(F.barr > 0), 8000); await bis(() => l.lp < 100, 10000); assert.ok(l.lp < 100, 'danach kommt er herein'); assert.equal(S.hausAn(e.x, e.z), haus.k);
    // je Fenster richten weniger zugleich Schaden an als an der Tür
    const B = raum.barrikaden, q = { ...vor(F, 0.6), rolle: ROLLE.normal }; raum.einst.barrikaden.schaden = 2; B.setzen(F, 100); B.zahl.clear();
    for (let i = 0; i < 9; i++) B.schlag(F, 1, q);
    assert.equal(F.barr, 96, 'höchstens zwei zugleich');
    // Zombie drinnen, Mensch draußen: er steigt wieder hinaus
    Z.liste.clear(); B.setzen(F, 0); l.suUnsterblich = true; setzen(l, vor(F, 3));
    const g = neu(-1.2); await bis(() => barrSeite(F, g.x, g.z) > 0 && !g.kletter, 10000); assert.equal(barrSeite(F, g.x, g.z), 1, 'hinaus durchs Fenster');
    Z.liste.clear();
  } finally { await c.leave(); }
});

test('Bots: reparieren zerbrochene Fenster, auf Zuruf alle Zugänge', async () => {   // lange Frist: bleibt ein Bot auf dem Weg hängen, versucht er es erst nach 30 s wieder
  const s = await beitreten('Dora'), { raum, l, c, S, haus } = s, F = s.F[0];
  try {
    raum.einst.barrikaden.bots = true; raum.einst.bots = { anzahl: 1, afk: 0, vertretung: 0 }; raum.bots.anpassen();
    const [, bl] = raum.bots.botListe()[0];
    raum.barrikaden.setzen(haus.haustuer, 100); S.setzeTuer(F.id, 2); setzen(l, hinter(F, 5)); setzen(bl, hinter(F, 4));
    await bis(() => F.barr > 0, 75000); assert.ok(F.barr > 0, `Bot vernagelt das zerbrochene Fenster (Auftrag ${bl.bot.plan.auftrag?.art}, Bretter ${bl.inv.zaehle('bretter')})`);
    bl.inv.hinzu('bretter', 10); bl.aktion = null; c.send('chat', { text: 'bots verbarrikadieren' });
    const anzahl = () => s.Zg.filter(t => t.barr > 0).length;
    await bis(() => anzahl() >= 3, 60000); assert.ok(anzahl() >= 3, `mehrere Zugänge vernagelt: ${anzahl()}`);
  } finally { await c.leave(); }
});
