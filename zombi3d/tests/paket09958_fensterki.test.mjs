// 0.99.58 (Punkt 6b Stufe 2): Bots und Zombies steigen durch zerschossene Erdgeschossfenster gewöhnlicher Häuser. Die Clients melden kaputte Kletterfenster
// ('kfk', server/fensterklettern.mjs), der Server macht daraus Eingänge (Innen.fensterOeffnen): Zombies klettern wie am Safehouse (server/ki_klettern.mjs),
// Bots wie Spieler (server/botweg.mjs). Heile Fenster nutzt niemand.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { kletterFenster, fensterZiel, fensterSeite } from '../gemeinsam/kletterfenster.mjs';
import { KF_UMWEG } from '../gemeinsam/innenwelt.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { welt, freierPort, bis, warte } from './hilfe.mjs';

const I = welt.innen, K = welt.kollision;
// Testfenster: Landeplatz auf beiden Seiten, Haustür weit weg (> 12 m), davor 4 m freie Fläche außerhalb aller Häuser, dahinter ein Raum
function testFenster() {
  for (const l of kletterFenster(I).values()) for (const f of l) {
    const h = I.haeuser[f.hk]; if (!h.haustuer || Math.hypot(h.haustuer.x - f.x, h.haustuer.z - f.z) < 12) continue;
    const frei = (x, z, rein) => !K.blockiert(x, z, 0.45, 0) && I.hausAn(x, z) === (rein ? f.hk : -1);
    if (!fensterZiel(f, f.x - f.nx, f.z - f.nz, frei) || !fensterZiel(f, f.x + f.nx, f.z + f.nz, frei)) continue;
    let ok = true; for (let d = 0.8; d <= 4 && ok; d += 0.4) for (const q of [-0.5, 0, 0.5]) { const x = f.x - f.nx * d - f.nz * q, z = f.z - f.nz * d + f.nx * q; if (K.blockiert(x, z, 0.45, 0) || I.hausAn(x, z) >= 0) ok = false; }
    const ix = f.x + f.nx * 1.6, iz = f.z + f.nz * 1.6;
    if (!ok || K.blockiert(ix, iz, 0.45, 0) || I.hausAn(ix, iz) !== f.hk || !K.sichtfrei(f.x + f.nx * 0.8, f.z + f.nz * 0.8, ix, iz, 0)) continue;
    return { f, h, aussen: { x: f.x - f.nx * 3.5, z: f.z - f.nz * 3.5 }, innen: { x: ix, z: iz } };
  }
  return null;
}
const T = testFenster();

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0, afk_sekunden: 0, vertretung: 0 } }); });
after(async () => { I.fensterAlleZu(); for (const r of SpielRaum.alle) r.welt.innen.fensterAlleZu(); await server.gracefullyShutdown(false).catch(() => {}); });

async function beitreten() {
  await bis(() => SpielRaum.alle.size === 0, 5000);
  const c = await new Client(url).joinOrCreate('zombi3d', { name: 'Anna' }); c.onMessage('*', () => {});
  await bis(() => [...SpielRaum.alle].some(r => r.lauf.has(c.sessionId)));
  const raum = [...SpielRaum.alle].find(r => r.lauf.has(c.sessionId)), l = raum.lauf.get(c.sessionId);
  raum.takten = () => {}; raum.zombies.nachschubAn = false; l.suUnsterblich = true; l.schutzT = 1e9;
  raum.welt.innen.fensterAlleZu(); raum.fensterKlettern.offen.clear();
  return { c, raum, l, S: raum.welt.innen };
}
const setzen = (l, p) => { l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; l.blick = 0; };
const seite = (p) => fensterSeite(T.f, p.x, p.z);

test('Testfenster gefunden', () => { assert.ok(T, 'kein geeignetes Fenster in der Welt'); });

test('Wegsuche: heiles Fenster kein Eingang; gemeldet → Eingang mit Umweg, Klettern im Anlauf; Neustart schließt es wieder', () => {
  const { f, h, aussen, innen } = T, d0 = I.eingang(h, innen.x, innen.z, aussen.x, aussen.z);
  assert.equal(d0, h.haustuer, 'vorher nur die Haustür');
  const d = I.fensterOeffnen(f); assert.ok(d?.kfenster && d.r1 === -1 && d.r2 >= 0);
  assert.equal(I.eingang(h, innen.x, innen.z, aussen.x, aussen.z), d, 'jetzt das nahe Fenster');
  const neben = { x: h.haustuer.x + h.haustuer.nx * 2, z: h.haustuer.z + h.haustuer.nz * 2 }, ti = { x: h.haustuer.x - h.haustuer.nx * 1.5, z: h.haustuer.z - h.haustuer.nz * 1.5 };
  if (Math.hypot(ti.x - d.x, ti.z - d.z) > KF_UMWEG) assert.equal(I.eingang(h, ti.x, ti.z, neben.x, neben.z), h.haustuer, 'direkt an der Tür: die Tür');
  assert.equal(I.eingang(h, innen.x, innen.z, aussen.x, aussen.z, new Set([d.id])), h.haustuer, 'gemiedenes Fenster zählt nicht');
  const a = I.anlauf({ tuer: d, von: -1 }, f.x - f.nx * 0.6, f.z - f.nz * 0.6, 0); assert.equal(a.kletter, d.id, 'Zombie davor: klettern');
  assert.ok(I.route(f.hk, d.r2, -1)?.length, 'von drinnen nach draußen');
  I.fensterAlleZu(); assert.equal(I.eingang(h, innen.x, innen.z, aussen.x, aussen.z), h.haustuer); assert.ok(!h.eing.includes(d));
});

test('Server: Meldungen prüfen (unbekannte Ids, doppelt), Neustart vergisst', async () => {
  const { c, raum, S } = await beitreten();
  try {
    const FK = raum.fensterKlettern;
    assert.equal(FK.melden(['quatsch', 7, null]), 0);
    c.send('kfk', [T.f.id, T.f.id]); await bis(() => FK.offen.has(T.f.id));
    assert.ok(S.kfenster.has('K' + T.f.id)); assert.equal(FK.melden([T.f.id]), 0, 'doppelt: nichts Neues');
    FK.neuStart(); assert.equal(S.kfenster.size, 0); assert.equal(FK.offen.size, 0);
  } finally { raum.welt.innen.fensterAlleZu(); c.leave(); }
});

test('Zombie steigt durchs zerschossene Fenster zum Spieler; Treffer beim Steigen: fällt zurück', async () => {
  const { c, raum, l } = await beitreten();
  try {
    const typ = ZOMBIE_TYPEN.indexOf('zc_mann1'), Z = raum.zombies;
    const lauf = (z, s) => { for (let i = 0; i < s * 20 && !z.tot; i++) { raum.schritt(0.05); setzen(l, T.innen); z.lp = 100; if (z.kletter && !lauf.zu) return 'klettert'; } return null; };
    setzen(l, T.innen);
    // heil: kommt nicht durchs Fenster
    let z = Z.spawn(T.aussen.x, T.aussen.z, typ, 0); z.ziel = c.sessionId; lauf.zu = false;
    for (let i = 0; i < 6 * 20; i++) { raum.schritt(0.05); setzen(l, T.innen); z.lp = 100; assert.ok(!z.kletter?.id?.startsWith('K'), 'heiles Fenster: kein Klettern'); }
    Z.liste.delete(z.id);
    raum.fensterKlettern.melden([T.f.id]);
    z = Z.spawn(T.aussen.x, T.aussen.z, typ, 0); z.ziel = c.sessionId;
    assert.equal(lauf(z, 15), 'klettert', 'steigt ein: ' + seite(z).toFixed(2));
    for (let i = 0; i < 10 && z.kletter.t / z.kletter.dauer < 0.2; i++) raum.schritt(0.05);
    Z.treffer(z, 1, 0, 0); assert.ok(!z.kletter && seite(z) < 0, 'Treffer am Anfang: zurück nach draußen');
    let drin = false; for (let i = 0; i < 25 * 20 && !drin; i++) { raum.schritt(0.05); setzen(l, T.innen); z.lp = 100; drin = !z.kletter && raum.welt.innen.hausAn(z.x, z.z) === T.f.hk; }
    assert.ok(drin, 'danach drinnen beim Spieler');
  } finally { raum.welt.innen.fensterAlleZu(); c.leave(); }
});

test('Bot folgt dem Spieler durchs Fenster hinein und wieder hinaus', async () => {
  const { c, raum, l } = await beitreten();
  try {
    raum.einst.bots = { anzahl: 1, afk: 0, vertretung: 0 }; raum.bots.anpassen();
    const [, bl] = raum.bots.botListe()[0];
    raum.fensterKlettern.melden([T.f.id]);
    setzen(bl, T.aussen); setzen(l, T.innen);
    let geklettert = 0, drin = false;
    for (let i = 0; i < 40 * 20 && !drin; i++) { raum.schritt(0.05); setzen(l, T.innen); if (bl.aktion?.kf === T.f.id) geklettert = 1; drin = !bl.aktion && raum.welt.innen.hausAn(bl.x, bl.z) === T.f.hk; }
    assert.ok(drin && geklettert, `hinein (geklettert ${geklettert}, Bot ${bl.x.toFixed(1)},${bl.z.toFixed(1)}, Seite ${seite(bl).toFixed(2)})`);
    c.send('chat', { text: 'bots folgt mir' }); await warte(200);   // sonst durchsucht er nebenbei das Haus (Gelegenheit ≤ 14 m am Menschen)
    geklettert = 0; let draussen = false;
    for (let i = 0; i < 40 * 20 && !draussen; i++) { raum.schritt(0.05); setzen(l, T.aussen); if (process.env.SPUR && i % 20 === 0) { const b = bl.bot, S = raum.welt.innen, h = S.haeuser[T.f.hk], d = S.eingang(h, T.aussen.x, T.aussen.z, bl.x, bl.z); console.log(i / 20, 'seite', seite(bl).toFixed(2), 'tun', b.tun?.key, b.tun?.ziel ? [b.tun.ziel.x - bl.x, b.tun.ziel.z - bl.z].map(v => v.toFixed(1)) : '', 'erg', b.erg?.r, 'eing', d?.id, 'akt', bl.aktion?.art, 'eb', bl.ebene, 'haus', S.hausAn(bl.x, bl.z)); } if (bl.aktion?.kf === T.f.id) geklettert = 1; draussen = !bl.aktion && raum.welt.innen.hausAn(bl.x, bl.z) < 0 && Math.hypot(bl.x - T.aussen.x, bl.z - T.aussen.z) < 4; }
    assert.ok(draussen && geklettert, `hinaus (geklettert ${geklettert}, Seite ${seite(bl).toFixed(2)})`);
  } finally { raum.welt.innen.fensterAlleZu(); c.leave(); }
});

test('Client meldet zerschossene Kletterfenster im Umkreis einmal, nach dem Neustart wieder; heile nie', async () => {
  const { FensterKletternKlient } = await import('../client/fensterklettern.mjs');
  const f = T.f, glas = { x: f.x, y: f.yf + (f.y0 + f.y1) / 2, z: f.z };
  const scheiben = { kaputt: new Set(), runde: 0, haus: { fenster: [glas], kaputt: [0] }, *naehe() { yield 0; } };
  const gesendet = [], netz = { raum: { send: (n, l) => gesendet.push([n, l]) } };
  const K = new FensterKletternKlient({ innen: I, scheiben, netz }), nah = { x: f.x - f.nx * 5, z: f.z - f.nz * 5 };
  K.melden(nah, 1); assert.equal(gesendet.length, 0, 'heil: nichts');
  scheiben.kaputt.add(0); K.melden(nah, 0.5); assert.equal(gesendet.length, 0, 'erst im nächsten Takt (1 s)');
  K.melden(nah, 0.6); assert.deepEqual(gesendet.pop(), ['kfk', [f.id]]);
  K.melden(nah, 1.1); assert.equal(gesendet.length, 0, 'nur einmal');
  scheiben.runde++; K.melden({ x: f.x + 200, z: f.z }, 1.1); assert.equal(gesendet.length, 0, 'weit weg: nicht');
  K.melden(nah, 1.1); assert.deepEqual(gesendet.pop(), ['kfk', [f.id]], 'nach dem Neustart neu');
});
