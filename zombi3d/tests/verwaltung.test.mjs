// Etappe 3 (0.14.0): Einstellungen speichern/laden, Verwaltung nur über Ingress, Superuser, Zombie-Arten je Level, Werte ohne Neustart,
// „Alles nehmen“ mit Funkgeräten, Dauerfeuer ohne abgelehnte Schüsse.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { EinstellungsDatei, bereinige, grundwerte, laufzeit, vonOptionen, ausOptionen, artenIndizes, oeffentlich, ohneGeheimnisse, LEVEL_FELDER, GRUPPEN } from '../server/einstellungen.mjs';
import { hashe, pruefe, hashGueltig, anmelden, begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { verwaltungErlaubt, entferneFremdenIngress } from '../server/verwaltung.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { Lauf } from '../server/spieler.mjs';
import { schussErlaubt, schussAbziehen, waffenSchritt, FEUER_TOLERANZ } from '../server/waffen.mjs';
import { LEVEL_KATALOG, bereinigeFolge, aktiveFolge, naechsterEintrag } from '../gemeinsam/levelkatalog.mjs';
import { ZOMBIE_NORMAL as ZOMBIE_TYPEN, ZOMBIE_TYPEN_COMIC, ZOMBIE_TYPEN_ZIVIL, ZOMBIE_TYPEN_MILITAER, ZOMBIE_TYPEN_REAL, ZOMBIE_NAMEN, ZOMBIE_SPAWN, zombieTempoFaktor } from '../gemeinsam/regeln.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { SAFEKISTE } from '../server/fundtabellen.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-einst-'));
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });
const L = LEVEL_KATALOG[0].id, idx = n => ZOMBIE_TYPEN.indexOf(n);
const NACHR = ['inv', 'fund', 'meldung', 'waffen', 'su', 'leer', 'nachladen'];
async function eintreten(url, name, mehr = {}, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name, ...mehr }) : await c.create('zombi3d', { name, ...mehr });
  raum.nachr = Object.fromEntries(NACHR.map(k => [k, []]));
  for (const k of NACHR) raum.onMessage(k, m => raum.nachr[k].push(m));
  raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);
async function server(mehr = {}) {
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 }, ...mehr });
  return { s, url: `http://127.0.0.1:${port}`, zu: () => s.gracefullyShutdown(false).catch(() => {}) };   // je Test ein Server, am Ende geschlossen (nie zwei zugleich)
}
const api = async (url, teil, kopf = {}) => {
  const r = await fetch(url + '/verwaltung/api', teil ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...kopf }, body: JSON.stringify(teil) } : { headers: kopf });
  return { status: r.status, daten: await r.json().catch(() => null) };
};

test('Einstellungen: Grundwerte, Grenzen, Teil-Änderungen; speichern und laden im Datenordner', () => {
  const g = grundwerte();
  assert.equal(g.level, L); assert.deepEqual(g.levelFolge, LEVEL_KATALOG.map(k => ({ karte: k.id, aktiv: true })));   // LVL2: alle Level des Katalogs, Geretsried zuerst und aktiv
  for (const f of LEVEL_FELDER) assert.equal(g.zombies.level[L][f.k], f.vor, f.k);
  for (const gr of GRUPPEN) for (const f of gr.felder) assert.equal(g[gr.id][f.k], f.vor, gr.id + '.' + f.k);
  assert.deepEqual(Object.keys(g.zombies.level[L].arten), ZOMBIE_TYPEN, 'alle Arten stehen in der Tabelle');
  assert.ok([...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER].every(n => g.zombies.level[L].arten[n]) && [...ZOMBIE_TYPEN_COMIC, ...ZOMBIE_TYPEN_REAL].every(n => !g.zombies.level[L].arten[n]), 'Vorgabe (0.37.0): die zwölf realistischen an, Comic und ältere aus');
  assert.ok(ZOMBIE_TYPEN.every(n => ZOMBIE_NAMEN[n]), 'jede Art hat einen Anzeigenamen');
  // Grenzen und Unsinn
  const b = bereinige({ zombies: { level: { [L]: { grund: 99999, lp: 'abc', tempo: -4, arten: { z_farmer: true, zr_mann_polo: 'ja', gibtsnicht: true } }, fremd: { grund: 1 } } }, kampf: { friendlyFire: 'true', waffenSchaden: '250' }, funde: { tragegrenze: 9.6 }, level: 'nirgendwo' }, g);
  assert.equal(b.zombies.level[L].grund, 200); assert.equal(b.zombies.level[L].lp, 100); assert.equal(b.zombies.level[L].tempo, 3);
  assert.equal(b.zombies.level[L].arten.z_farmer, true); assert.equal(b.zombies.level[L].arten.zr_mann_polo, true, 'ungültig → alter Wert'); assert.ok(!('gibtsnicht' in b.zombies.level[L].arten) && !('fremd' in b.zombies.level));
  assert.equal(b.kampf.friendlyFire, false); assert.equal(b.kampf.waffenSchaden, 250); assert.equal(b.funde.tragegrenze, 10); assert.equal(b.level, L);
  // Datei
  const pfad = path.join(tmp, 'a', 'einstellungen.json'), d = new EinstellungsDatei(pfad);
  assert.equal(fs.existsSync(pfad), false, 'ohne Änderung keine Datei');
  d.aendern({ zombies: { level: { [L]: { grund: 21, arten: { z_farmer: true, zc_dicker: false } } } }, sprache: { hoerweite: 55, an: false } });
  d.aendern({ netz: { sichtRadius: 150 } });   // Teil-Änderung lässt den Rest stehen
  const roh = JSON.parse(fs.readFileSync(pfad, 'utf8'));
  assert.equal(roh.zombies.level[L].grund, 21); assert.equal(roh.netz.sichtRadius, 150); assert.equal(fs.existsSync(pfad + '.neu'), false);
  const e = new EinstellungsDatei(pfad).werte;
  assert.deepEqual(e, d.werte, 'nach dem Laden dieselben Werte');
  assert.equal(e.zombies.level[L].arten.z_farmer, true); assert.equal(e.zombies.level[L].arten.zc_dicker, false); assert.equal(e.sprache.hoerweite, 55); assert.equal(e.sprache.an, false);
  // Laufzeitform des aktiven Levels
  const lz = laufzeit(e, { stun_server: 'stun:x:1' });
  assert.equal(lz.zombiesGrund, 21); assert.equal(lz.sichtRadius, 150); assert.equal(lz.sprache.hoerweite, 55); assert.equal(lz.sprache.stockwerk, 0.35); assert.deepEqual(lz.ice, [{ urls: 'stun:x:1' }]);
  assert.ok(lz.zombieArten.includes(idx('z_farmer')) && !lz.zombieArten.includes(idx('zc_dicker')));
  // kaputte Datei → Vorgaben, kein Absturz
  fs.writeFileSync(pfad, '{kaputt'); assert.deepEqual(new EinstellungsDatei(pfad).werte, grundwerte());
  // alte Optionsnamen (Tests/Werkzeuge)
  assert.equal(ausOptionen({ zombies_grund: 3, waffen_schaden: 200 }).zombiesGrund, 3); assert.equal(ausOptionen({ waffen_schaden: 200 }).waffenFaktor, 2); assert.equal(vonOptionen({}).zombies.level[L].grund, 8);
});

test('Levelkatalog: Reihenfolge bereinigen, mindestens ein Level aktiv, nächstes Level', () => {
  assert.ok(LEVEL_KATALOG.length >= 1 && LEVEL_KATALOG.every(k => k.id && k.name && k.welt && fs.existsSync(new URL(`../client/${k.welt}/meta.json`, import.meta.url))), 'jedes Level hat Weltdaten');
  assert.deepEqual(bereinigeFolge([{ karte: 'gibtsnicht', aktiv: true }, { karte: L, aktiv: false }, L]), [{ karte: L, aktiv: false }, ...LEVEL_KATALOG.slice(1).map(k => ({ karte: k.id, aktiv: true }))], 'unbekannt und doppelt fallen weg, fehlende Level kommen hinten dazu (aktiv)');
  assert.deepEqual(bereinigeFolge([{ karte: L, aktiv: false }], null).filter(x => x.aktiv).map(x => x.karte), LEVEL_KATALOG.slice(1).map(k => k.id), 'mindestens ein Level bleibt aktiv');
  assert.deepEqual(bereinigeFolge([{ karte: L, aktiv: false }, { karte: 'koenigsdorf', aktiv: true }, { karte: 'kertsch', aktiv: false }, { karte: 'wetrowsk', aktiv: false }]).filter(x => x.aktiv), [{ karte: 'koenigsdorf', aktiv: true }], 'Königsdorf allein wählbar');
  assert.deepEqual(aktiveFolge(null), LEVEL_KATALOG.map(k => k.id)); assert.equal(naechsterEintrag(null, L), LEVEL_KATALOG[1].id); assert.equal(naechsterEintrag(null, LEVEL_KATALOG.at(-1).id), L, 'am Ende wieder das erste'); assert.equal(naechsterEintrag(null, 'fremd'), L);
});

test('Superuser: scrypt-Hash, falsches Passwort abgelehnt, Sperre nach 5 Fehlversuchen, kein Klartext in Datei und Verwaltung', () => {
  begrenzungZuruecksetzen();
  const h = hashe('geheim-123');
  assert.ok(hashGueltig(h) && !h.includes('geheim')); assert.notEqual(hashe('geheim-123'), h, 'eigenes Salz je Hash');
  assert.equal(pruefe('geheim-123', h), true); assert.equal(pruefe('geheim-124', h), false); assert.equal(pruefe('', h), false); assert.equal(pruefe('geheim-123', ''), false);
  assert.deepEqual(anmelden(h, undefined, ['ip:1']), { su: false }, 'ohne Passwort kein Versuch');
  assert.equal(anmelden('', 'geheim-123', ['ip:1']).su, false); assert.match(anmelden('', 'x', ['ip:1']).grund, /kein Superuser-Passwort/);
  assert.equal(anmelden(h, 'geheim-123 ', ['ip:1']).su, true, 'angehängtes Leerzeichen der Handy-Tastatur');
  for (let i = 0; i < 5; i++) assert.match(anmelden(h, 'falsch', ['ip:2']).grund, /Falsches Passwort/);
  assert.match(anmelden(h, 'geheim-123', ['ip:2']).grund, /Fehlversuche/, 'gesperrt, auch mit richtigem Passwort');
  assert.equal(anmelden(h, 'geheim-123', ['ip:3']).su, true, 'andere Adresse nicht gesperrt');
  begrenzungZuruecksetzen();
  // Einstellungen: Passwort → Hash, zu kurz → nichts, Hash nie über die Oberfläche, Löschen
  const pfad = path.join(tmp, 'su.json'), d = new EinstellungsDatei(pfad);
  d.aendern({ superuserPasswort: 'kurz' }); assert.equal(d.werte.superuserHash, '');
  d.aendern({ superuserPasswort: 'lang-genug-1' }); assert.ok(hashGueltig(d.werte.superuserHash) && pruefe('lang-genug-1', d.werte.superuserHash));
  const text = fs.readFileSync(pfad, 'utf8'); assert.ok(!text.includes('lang-genug-1') && !text.includes('superuserPasswort'));
  const alt = d.werte.superuserHash; d.aendern({ superuserHash: hashe('untergeschoben') }); assert.equal(d.werte.superuserHash, alt, 'Hash von außen wird verworfen');
  d.aendern({ kampf: { leiche: 20 } }); assert.equal(d.werte.superuserHash, alt, 'andere Änderungen lassen den Hash stehen');
  assert.deepEqual([oeffentlich(d.werte).superuserGesetzt, 'superuserHash' in oeffentlich(d.werte), 'superuserHash' in ohneGeheimnisse(d.werte)], [true, false, false]);
  d.aendern({ superuserLoeschen: true }); assert.equal(d.werte.superuserHash, ''); assert.ok(!('superuserLoeschen' in d.werte));
});

test('Verwaltung nur über Ingress: Kopf zählt nur vom Supervisor, lokal nur mit Schalter und ohne Proxy', async () => {
  const req = (ip, kopf = {}) => ({ socket: { remoteAddress: ip }, headers: { ...kopf } });
  const fremd = req('192.168.0.7', { 'x-ingress-path': '/api/hassio_ingress/abc' }); entferneFremdenIngress(fremd); assert.equal(verwaltungErlaubt(fremd), false, 'gefälschter Kopf entfernt');
  const sup = req('172.30.32.2', { 'x-ingress-path': '/api/hassio_ingress/abc' }); entferneFremdenIngress(sup); assert.equal(verwaltungErlaubt(sup), true);
  assert.equal(verwaltungErlaubt(req('127.0.0.1')), false); assert.equal(verwaltungErlaubt(req('127.0.0.1'), true), true);
  assert.equal(verwaltungErlaubt(req('127.0.0.1', { 'x-forwarded-for': '1.2.3.4' }), true), false, 'Tunnel auf demselben Rechner'); assert.equal(verwaltungErlaubt(req('192.168.0.7'), true), false);
  const { url, zu } = await server();   // ohne Schalter: alles gesperrt, auch mit gefälschtem Kopf
  for (const kopf of [{}, { 'X-Ingress-Path': '/api/hassio_ingress/abc' }]) {
    assert.equal((await api(url, null, kopf)).status, 403); assert.equal((await api(url, { kampf: { leiche: 99 } }, kopf)).status, 403);
    assert.equal((await fetch(url + '/verwaltung/export', { headers: kopf })).status, 403); assert.equal((await fetch(url + '/verwaltung.html', { headers: kopf })).status, 403);
    assert.match(await (await fetch(url + '/', { headers: kopf })).text(), /<canvas id="cv">/, 'die Spielseite bleibt die Startseite');
  }
  await zu();
});

test('Verwaltung über das Netz: ändern, sofort wirksam im laufenden Spiel (Zombiezahl, LP, Arten, Tragegrenze, Sicht), nach Neustart noch da', async () => {
  const pfad = path.join(tmp, 'b', 'einstellungen.json');
  const { s, url } = await server({ einstellungsDatei: pfad, verwaltungLokal: true });
  const seite = await fetch(url + '/verwaltung.html'); assert.equal(seite.status, 200); assert.match(await seite.text(), /Zombi3D – Verwaltung/);
  const l0 = (await api(url)).daten;
  assert.equal(l0.einstellungen.zombies.level[L].grund, 0, 'Startwerte des Tests'); assert.equal(l0.laufend, null); assert.equal(l0.gespeichert, true);
  assert.equal(l0.zombieArten.length, ZOMBIE_TYPEN.length); assert.ok(l0.zombieArten.every(a => a.name && fs.existsSync(new URL(`../client/modelle/vorschau/${a.id}.webp`, import.meta.url))), 'Name und Vorschaubild je Art');
  assert.ok(!JSON.stringify(l0).includes('scrypt'));
  const a = await eintreten(url, 'Anna'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId); l.schutzT = 999;
  await warte(300); assert.equal(raum.zombies.lebend, 0, 'Grundzahl 0: keine Zombies');
  // Zombiezahl, LP und Arten: nur Polizist (real) und Kriecher (Comic)
  const nur = ['z_farmer', 'zc_kriecher'], arten = Object.fromEntries(ZOMBIE_TYPEN.map(n => [n, nur.includes(n)]));
  const r1 = await api(url, { zombies: { level: { [L]: { grund: 14, lp: 250, arten } } } });
  assert.equal(r1.status, 200); assert.equal(r1.daten.einstellungen.zombies.level[L].grund, 14);
  assert.equal(raum.einst.zombiesGrund, 14, 'derselbe Raum rechnet sofort mit dem neuen Wert'); assert.equal(raum.zombies.soll(1), 14);
  assert.ok(await bis(() => raum.zombies.lebend >= 10, 8000), 'Zombies erscheinen ohne Neustart: ' + raum.zombies.lebend);
  const zs = [...raum.zombies.liste.values()];
  assert.ok(zs.every(z => nur.includes(ZOMBIE_TYPEN[z.typ])), 'nur angehakte Arten: ' + [...new Set(zs.map(z => ZOMBIE_TYPEN[z.typ]))]);
  assert.ok(zs.every(z => z.lpMax === 250), 'neue Lebenspunkte');
  assert.deepEqual((await (await fetch(url + '/info')).json()).zombieArten, nur.map(idx), '/info nennt dem Client die Arten zum Vorladen');
  // Arten wechseln: untätige Zombies der abgewählten Arten verschwinden, neue kommen nur noch aus der neuen Auswahl
  for (const z of zs) { z.ziel = null; z.horde = null; }
  await api(url, { zombies: { level: { [L]: { arten: Object.fromEntries(ZOMBIE_TYPEN.map(n => [n, n === 'zc_mann2'])) } } } });
  assert.ok([...raum.zombies.liste.values()].every(z => z.ziel || ZOMBIE_TYPEN[z.typ] === 'zc_mann2'), 'abgewählte Arten sind weg');
  assert.ok(await bis(() => [...raum.zombies.liste.values()].filter(z => ZOMBIE_TYPEN[z.typ] === 'zc_mann2').length >= 4, 9000), 'Nachschub in der neuen Art');
  // keine Art angehakt → realistische Arten (Vorgabe)
  const r2 = await api(url, { zombies: { level: { [L]: { arten: Object.fromEntries(ZOMBIE_TYPEN.map(n => [n, false])) } } } });
  assert.ok(Object.values(r2.daten.einstellungen.zombies.level[L].arten).every(v => v === false)); assert.deepEqual(raum.einst.zombieArten, ZOMBIE_SPAWN);
  // Tragegrenze, Sichtradius, Sprache: sofort
  const sp = []; a.onMessage('spracheEinst', m => sp.push(m));
  assert.equal(a.nachr.inv.at(-1).max, 8);
  await api(url, { funde: { tragegrenze: 12 }, netz: { sichtRadius: 77 }, sprache: { hoerweite: 25 }, kampf: { friendlyFire: true } });
  assert.ok(await bis(() => a.nachr.inv.at(-1).max === 12, 2000), 'Inventar meldet die neue Tragegrenze');
  assert.equal(raum.einst.sichtRadius, 77); assert.equal(raum.einst.friendlyFire, true);
  assert.ok(await bis(() => sp.at(-1)?.einst?.hoerweite === 25, 2000), 'Sprach-Einstellungen gehen an die Clients');
  const l1 = (await api(url)).daten; assert.equal(l1.laufend.spieler[0].name, 'Anna'); assert.equal(l1.laufend.soll, 14);
  // Export ohne Hash; Neustart mit derselben Datei
  await api(url, { superuserPasswort: 'ganz-geheim-9' });
  const exp = await (await fetch(url + '/verwaltung/export')).text(); assert.ok(!exp.includes('scrypt') && JSON.parse(exp).funde.tragegrenze === 12);
  await a.leave(); await s.gracefullyShutdown(false).catch(() => {});
  const zwei = await server({ einstellungsDatei: pfad, verwaltungLokal: true }), l2 = (await api(zwei.url)).daten.einstellungen;
  assert.equal(l2.zombies.level[L].grund, 14); assert.equal(l2.zombies.level[L].lp, 250); assert.equal(l2.funde.tragegrenze, 12); assert.equal(l2.netz.sichtRadius, 77); assert.equal(l2.superuserGesetzt, true);
  assert.equal(fs.statSync(pfad).mode & 0o077, 0, 'Datei nur für den Besitzer lesbar');
  await zwei.zu();
});

test('Zombie-Arten: Server erzeugt nur die angehakten, gleich verteilt; keine angehakt = die realistischen; Kriecher bleiben langsam', () => {
  assert.deepEqual(artenIndizes({}), ZOMBIE_SPAWN); assert.deepEqual(artenIndizes({ z_walker: true, zc_quat: true }), [idx('z_walker'), idx('zc_quat')]);
  const wahl = ['z_farmer', 'z_walker', 'zc_anzug', 'zc_kriecher'], einst = ausOptionen({ zombie_arten: Object.fromEntries(ZOMBIE_TYPEN.map(n => [n, wahl.includes(n)])) });
  const s = new ZombieSystem({ welt: null, einst, rnd: mulberry32(5) }), zaehler = new Map(); s.nachschubAn = false;
  for (let i = 0; i < 800; i++) { const z = s.spawn(i, 0); zaehler.set(z.typ, (zaehler.get(z.typ) ?? 0) + 1); }
  assert.deepEqual([...zaehler.keys()].sort((a, b) => a - b), wahl.map(idx).sort((a, b) => a - b), 'genau die vier Arten');
  assert.ok([...zaehler.values()].every(n => n > 150 && n < 250), 'ungefähr gleich verteilt: ' + [...zaehler.values()]);
  assert.ok(zombieTempoFaktor(idx('zc_kriecher')) < 0.6 && zombieTempoFaktor(idx('z_farmer')) === 1, 'Kriecher-Arten wie bisher');
  einst.zombieArten = artenIndizes({ zc_mann1: true });   // Änderung im laufenden System (dasselbe Objekt)
  assert.equal(s.spawn(0, 0).typ, idx('zc_mann1'));
  const jagt = s.spawn(0, 0, idx('z_farmer')); jagt.ziel = 'x';
  assert.equal(s.artenBereinigen(), 800, 'untätige abgewählte verschwinden'); assert.ok(s.liste.has(jagt.id), 'wer jagt, bleibt');
});

test('Superuser über das Netz: falsches Passwort → kein Testmenü, richtiges → Befehle wirken', async () => {
  begrenzungZuruecksetzen();
  const { s, url, zu } = await server();
  const ohne = await eintreten(url, 'Ohne', { testzugang: 'irgendwas-1' });
  assert.ok(await bis(() => ohne.nachr.meldung.some(m => /Testzugang abgelehnt.*kein Superuser-Passwort/.test(m)), 2000), 'ohne eingerichtetes Passwort abgelehnt');
  s.einstellungenAnwenden({ superuserPasswort: 'richtig-geheim' });
  const falsch = await eintreten(url, 'Falsch', { testzugang: 'falsch-geheim' }, ohne), raum = serverRaum(ohne), lf = raum.lauf.get(falsch.sessionId);
  assert.ok(await bis(() => falsch.nachr.meldung.some(m => /Testzugang abgelehnt: Falsches Passwort/.test(m)), 2000), 'Meldung an den Spieler');
  assert.equal(falsch.nachr.su.length, 0); assert.ok(!lf.su, 'kein Superuser');
  falsch.send('su', { befehl: 'unsterblich' }); await warte(250); assert.ok(!lf.suUnsterblich && falsch.nachr.su.length === 0, 'Befehl ohne Anmeldung wirkungslos');
  const su = await eintreten(url, 'Chef', { testzugang: 'richtig-geheim' }, ohne), ls = raum.lauf.get(su.sessionId);
  assert.ok(await bis(() => su.nachr.su.length === 1 && su.nachr.su[0].an === true, 2000), 'Testmenü freigeschaltet'); assert.equal(ls.su, true);
  assert.ok(ls.suUnsterblich === true && su.nachr.su[0].unsterblich === true, 'nach der Anmeldung gleich unverwundbar');
  su.send('su', { befehl: 'unsterblich' }); assert.ok(await bis(() => ls.suUnsterblich === false && su.nachr.su.at(-1).unsterblich === false, 2000), 'abschalten');
  su.send('su', { befehl: 'unsterblich' }); assert.ok(await bis(() => ls.suUnsterblich === true && su.nachr.su.at(-1).unsterblich === true, 2000));
  su.send('su', { befehl: 'unsterblich' }); assert.ok(await bis(() => ls.suUnsterblich === false, 2000));
  // 0.84.1 am Boden liegend Unverwundbar einschalten: steht wieder auf
  Object.assign(ls, { lp: 0, unten: true, untenSek: 5 });
  su.send('su', { befehl: 'unsterblich' }); assert.ok(await bis(() => ls.suUnsterblich === true && !ls.unten && ls.lp > 0, 2000), 'liegend eingeschaltet: wieder auf den Beinen');
  ls.schutzT = 0; raum.spielerGetroffen(su.sessionId, 40); assert.equal(ls.lp, 100, 'unverwundbar');
  ls.w.plaetze[0].mag = 2; ls.lp = 40; su.send('su', { befehl: 'auffuellen' }); assert.ok(await bis(() => ls.lp === 100 && ls.w.plaetze[0].mag === WAFFEN.pistole.magazin, 2000), 'auffüllen');
  su.send('su', { befehl: 'gibtsnicht' }); assert.ok(await bis(() => su.nachr.meldung.includes('Unbekannter Befehl'), 2000));
  raum.zombies.spawn(ls.x + 30, ls.z); su.send('su', { befehl: 'zombies_weg' }); assert.ok(await bis(() => raum.zombies.liste.size === 0, 2000));
  // 0.51.3: zur Bundeswehr springen (Nord = Posten 2)
  const pn = raum.welt.grenze.posten[2]; su.send('su', { befehl: 'bundeswehr', ziel: 2 });
  assert.ok(await bis(() => Math.hypot(ls.x - pn.x, ls.z - pn.z) < 32 && su.nachr.meldung.some(t => /Bundeswehrposten B 11 Nord/.test(t)), 2000), 'am Posten Nord');
  assert.equal(raum.welt.kollision.blockiert(ls.x, ls.z, 0.5), false, 'freier Platz');
  su.send('su', { befehl: 'bundeswehr', ziel: 9 }); assert.ok(await bis(() => su.nachr.meldung.includes('Diesen Posten gibt es nicht'), 2000));
  await Promise.all([ohne.leave(), falsch.leave(), su.leave()]); await zu();
});

test('Safehouse-Kiste „Alles nehmen“: Funkgerät und Rucksack zuerst (Rucksack wird angelegt), nichts geht verloren, ein Funkgerät bleibt für den Mitspieler', async () => {
  const { url, zu } = await server();
  const a = await eintreten(url, 'Erste'), raum = serverRaum(a), la = raum.lauf.get(a.sessionId); la.schutzT = 999;
  const kiste = raum.behaelter.liste.get('safe');
  la.x = kiste.x + 1.2; la.z = kiste.z; a.send('oeffne', 'safe'); assert.ok(await bis(() => a.nachr.fund.length === 1, 3000), 'Kiste offen');
  assert.equal(a.nachr.fund[0].inhalt.find(e => e[0] === 'funkgeraet')[1], 2); assert.ok(SAFEKISTE.length > la.inv.max, 'die Kiste hat mehr, als ohne Rucksack hineinpasst');
  a.send('nimmAlles', 'safe');
  assert.ok(await bis(() => kiste.inhalt.length === 1, 2000), 'alles bis auf ein Funkgerät genommen: ' + JSON.stringify(kiste.inhalt));
  assert.equal(la.inv.zaehle('funkgeraet'), 1, 'genau ein Funkgerät genommen'); assert.equal(kiste.inhalt[0].id, 'funkgeraet'); assert.equal(kiste.inhalt[0].n, 1, 'das zweite Funkgerät liegt noch in der Kiste');
  assert.equal(la.inv.rucksack, true, 'Rucksack gleich angelegt'); assert.equal(la.inv.zaehle('rucksack'), 0); assert.equal(la.inv.max, 16);
  for (const [id, n] of SAFEKISTE) if (id !== 'funkgeraet' && id !== 'rucksack' && id !== 'mun_pistole') assert.equal(la.inv.zaehle(id), n, id + ' vollständig im Inventar');
  assert.equal(la.inv.zaehle('mun_pistole'), 60, 'Startvorrat + Kiste');
  assert.ok(await bis(() => a.nachr.inv.at(-1).max === 16 && a.nachr.meldung.some(m => /Rucksack angelegt/.test(m)), 2000), 'der Client erfährt es');
  assert.equal(a.nachr.meldung.filter(m => /Kein Platz|Inventar voll/.test(m)).length, 0, 'keine Voll-Meldung: nur das Funkgerät für den Mitspieler blieb liegen');
  // zweiter Spieler mit vollem Inventar bis auf einen Platz: bekommt trotzdem das Funkgerät
  const b = await eintreten(url, 'Zweiter', {}, a), lb = raum.lauf.get(b.sessionId); lb.schutzT = 999;
  while (lb.inv.plaetze.length < lb.inv.max - 1) lb.inv.plaetze.push({ id: 'benzin', n: 2 });
  lb.x = kiste.x - 1.2; lb.z = kiste.z; b.send('oeffne', 'safe'); assert.ok(await bis(() => b.nachr.fund.length >= 1, 3000));
  b.send('nimmAlles', 'safe');
  assert.ok(await bis(() => lb.inv.zaehle('funkgeraet') === 1, 2000), 'Funkgerät vor allem anderen'); assert.ok(!kiste.inhalt.some(p => p.id === 'funkgeraet'), 'beide Funkgeräte verteilt');
  // wer schon eins trägt, nimmt kein zweites; volles Inventar: eine Meldung statt einer je Gegenstand
  kiste.inhalt.push({ id: 'funkgeraet', n: 1 }, { id: 'medikit', n: 1 }, { id: 'verband', n: 2 }); la.inv.plaetze = [{ id: 'funkgeraet', n: 1 }];
  while (la.inv.plaetze.length < la.inv.max) la.inv.plaetze.push({ id: 'benzin', n: 2 });
  a.send('nimmAlles', 'safe'); assert.ok(await bis(() => a.nachr.meldung.filter(m => /Inventar voll/.test(m)).length === 1, 2000), 'Meldung „Inventar voll“');
  await warte(200); assert.equal(la.inv.zaehle('funkgeraet'), 1); assert.equal(kiste.inhalt.length, 3, 'alles liegt noch da'); assert.equal(a.nachr.meldung.filter(m => /Kein Platz/.test(m)).length, 0);
  await Promise.all([a.leave(), b.leave()]); await zu();
});

test('Feuerpause: Zeit seit dem Takt zählt mit, kleine Toleranz, aber keine höhere Feuerrate', () => {
  const l = new Lauf({ x: 0, z: 0, blick: 0 }, 20), P = WAFFEN.pistole.pause, DT = 0.05;
  assert.equal(schussErlaubt(l), 'ok'); schussAbziehen(l); assert.equal(schussErlaubt(l), 'pause');
  for (let i = 0; i < 8; i++) waffenSchritt(l, DT);   // 0,40 s vergangen, Rest 0,05
  assert.equal(schussErlaubt(l, 0), 'ok', 'Rest unter der Toleranz'); assert.equal(schussErlaubt(l, 0.049), 'ok');
  l.w.feuerT = FEUER_TOLERANZ + 0.03; assert.equal(schussErlaubt(l, 0), 'pause'); assert.equal(schussErlaubt(l, 0.04), 'ok', 'die Zeit seit dem Takt zählt');
  // Dauerfeuer genau im Takt der Waffe, aber gegen den Servertakt verschoben: nie abgelehnt
  for (const versatz of [0, 0.013, 0.027, 0.049]) {
    const q = new Lauf({ x: 0, z: 0, blick: 0 }, 20); let t = 0, naechster = versatz, ok = 0, nein = 0;
    for (let schritt = 0; schritt < 120; schritt++) {   // 6 s
      while (naechster < t + DT) { const seit = naechster - t; if (schussErlaubt(q, seit) === 'ok') { schussAbziehen(q, seit); ok++; } else nein++; naechster += P; if (q.w.plaetze[0].mag === 0) q.w.plaetze[0].mag = 15; }
      waffenSchritt(q, DT); t += DT;
    }
    assert.equal(nein, 0, `Versatz ${versatz}: ${nein} abgelehnt`); assert.equal(ok, Math.ceil((6 - versatz) / P));
  }
  // Schummler feuert alle 0,36 s: im Mittel bleibt es bei der Feuerrate der Waffe
  const c = new Lauf({ x: 0, z: 0, blick: 0 }, 20); let t = 0, naechster = 0, ok = 0;
  for (let schritt = 0; schritt < 400; schritt++) {   // 20 s
    while (naechster < t + DT) { const seit = naechster - t; if (schussErlaubt(c, seit) === 'ok') { schussAbziehen(c, seit); ok++; c.w.plaetze[0].mag = 15; } naechster += 0.36; }
    waffenSchritt(c, DT); t += DT;
  }
  assert.ok(ok <= Math.ceil(20 / P) + 1, `höchstens die Feuerrate: ${ok} Schüsse in 20 s`);
});

test('Dauerfeuer über das Netz: zwölf Schüsse im Takt der Pistole, keiner abgelehnt, Magazin stimmt', async () => {
  const { url, zu } = await server();
  const a = await eintreten(url, 'Dauer'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId); l.schutzT = 999;
  await bis(() => a.nachr.waffen.length > 0, 2000);
  const nr0 = l.w.schussNr, P = WAFFEN.pistole.pause * 1000, N = 12, ey = [l.x, raum.welt.gelaende.hoeheAn(l.x, l.z) + 1.5, l.z], start = performance.now();
  for (let i = 0; i < N; i++) {
    const ziel = start + i * P; while (performance.now() < ziel) await new Promise(r => setTimeout(r, Math.max(0, Math.min(5, ziel - performance.now() - 1))));
    a.send('schuss', [...ey, 0, 1, 0.01, 0, 0]);   // in die Luft
  }
  assert.ok(await bis(() => l.w.schussNr - nr0 === N, 1500), `alle ${N} Schüsse angenommen: ${l.w.schussNr - nr0}`);
  assert.equal(l.w.plaetze[0].mag, WAFFEN.pistole.magazin - N);
  assert.ok(await bis(() => a.nachr.waffen.at(-1).p[0][1] === WAFFEN.pistole.magazin - N, 1000), 'der Client bekommt denselben Magazinstand');
  // viel zu früh: abgelehnt, und der Client bekommt den wahren Stand zum Abgleich
  await warte(600); const vor = a.nachr.waffen.length;
  a.send('schuss', [...ey, 0, 1, 0.01, 0, 0]); a.send('schuss', [...ey, 0, 1, 0.01, 0, 0]);
  assert.ok(await bis(() => l.w.schussNr - nr0 === N + 1 && a.nachr.waffen.length > vor, 1500)); await warte(200);
  assert.equal(l.w.schussNr - nr0, N + 1, 'der zweite Schuss direkt danach zählt nicht'); assert.equal(a.nachr.waffen.at(-1).p[0][1], WAFFEN.pistole.magazin - N - 1);
  await a.leave(); await zu();
});

// 14.12. Anfangsmusik: Gruppe in der Verwaltung, Vorgabe wie bisher (Podcast ab 52 s), Adresse wird geprüft, /anfangsmusik.js liefert die Werte vor dem Laden
test('Anfangsmusik: Vorgabe, Bereinigung und /anfangsmusik.js', async () => {
  const g = grundwerte().anfangsmusik; assert.ok(g.an && g.quelle === 'lied' && g.adresse.startsWith('https://anchor.fm/') && g.ab === 52, JSON.stringify(g));
  // Gespeicherte Werte ohne „quelle“ (vor 0.99.270): das Lied gilt, die eingetragene Adresse bleibt
  const alt = bereinige({ anfangsmusik: { an: true, adresse: 'https://x.example/b.mp3', ab: 3 } }).anfangsmusik; assert.equal(alt.quelle, 'lied'); assert.equal(alt.adresse, 'https://x.example/b.mp3');
  assert.equal(bereinige({ anfangsmusik: { quelle: 'stream' } }).anfangsmusik.quelle, 'stream');
  assert.equal(bereinige({ anfangsmusik: { adresse: 'javascript:alert(1)' } }).anfangsmusik.adresse, '', 'nur http/https');
  assert.equal(bereinige({ anfangsmusik: { ab: 99999 } }).anfangsmusik.ab, 36000);
  assert.ok(GRUPPEN.some(x => x.id === 'anfangsmusik' && x.titel === 'Anfangsmusik'));
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: {} });
  try {
    const hole = async () => { const t = await (await fetch(`http://127.0.0.1:${port}/anfangsmusik.js`)).text(); const w = {}; new Function('window', t)(w); return w.__anfangsmusik; };
    let m = await hole(); assert.deepEqual(m, { an: true, adresse: 'toene/geretsried.mp3', ab: 0, lied: true });
    const lied = await fetch(`http://127.0.0.1:${port}/${m.adresse}`); assert.equal(lied.status, 200); assert.match(lied.headers.get('content-type'), /audio/); await lied.arrayBuffer();
    const { SpielRaum } = await import('../server/raum.mjs');
    SpielRaum.einstellungen.anfangsmusik = { an: true, quelle: 'stream', adresse: 'https://x.example/a.mp3?</script>', ab: 7 };
    m = await hole(); assert.equal(m.adresse, 'https://x.example/a.mp3?</script>'); assert.equal(m.ab, 7); assert.equal(m.lied, false);
    assert.ok(!(await (await fetch(`http://127.0.0.1:${port}/anfangsmusik.js`)).text()).includes('</script>'), 'kein </script> im Skript');
    SpielRaum.einstellungen.anfangsmusik = { an: false, quelle: 'stream', adresse: 'https://x.example/a.mp3', ab: 7 }; m = await hole(); assert.equal(m.an, false);
    SpielRaum.einstellungen.anfangsmusik = { an: false, quelle: 'lied' }; m = await hole(); assert.equal(m.an, false);
  } finally { await s.gracefullyShutdown?.(false).catch(() => {}); }
});
