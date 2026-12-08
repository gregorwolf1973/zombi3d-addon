// E8 Offline-Speicher: Versionslogik des Service Workers (client/sw.js) mit nachgebautem Cache-Speicher und Server – ohne Browser.
// Geprüft: Cache je Stand, kein alter Code zu neuem Server, unveränderte Dateien nur bestätigt (304), alte Caches gelöscht, Ausnahmen (/info, Verwaltung …), Teilabrufe, ohne Netz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const [z3dLadeSchaetzung, z3dLadeText] = new Function(fs.readFileSync(path.join(hier, '../client/offline.js'), 'utf8') + '\nreturn [z3dLadeSchaetzung, z3dLadeText];')();
const z3dSw = new Function(fs.readFileSync(path.join(hier, '../client/sw.js'), 'utf8') + '\nreturn z3dSw;')();

class FalscherCache {
  constructor() { this.m = new Map(); }
  async match(u) { const a = this.m.get(typeof u === 'string' ? u : u.url); return a ? a.clone() : undefined; }
  async put(u, a) { this.m.set(typeof u === 'string' ? u : u.url, a); }
  async delete(u) { return this.m.delete(typeof u === 'string' ? u : u.url); }
  async keys() { return [...this.m.keys()].map(url => ({ url })); }
}
// Nachgebauter Server: dateien = { pfad: inhalt }; ETag = Inhalt; zählt Abrufe und übertragene Inhalte
function welt(scope = 'https://spiel.example/') {
  const w = { stand: '1.0+a', dateien: {}, abrufe: [], voll: [], netz: true, caches: new Map(), nachrichten: [] };
  const env = {
    registration: { scope },
    caches: { open: async n => { if (!w.caches.has(n)) w.caches.set(n, new FalscherCache()); return w.caches.get(n); }, keys: async () => [...w.caches.keys()], delete: async n => w.caches.delete(n) },
    clients: { matchAll: async () => [{ postMessage: m => w.nachrichten.push(m) }] },
    fetch: async (req, opt = {}) => {
      if (!w.netz) throw new TypeError('kein Netz');
      const url = new URL(typeof req === 'string' ? req : req.url), p = url.pathname.slice(new URL(scope).pathname.length);
      const kopf = new Headers(opt.headers ?? (typeof req === 'string' ? {} : req.headers));
      w.abrufe.push(p);
      if (p === 'info') return new Response(JSON.stringify({ version: w.stand.split('+')[0], stand: w.stand }), { status: 200, headers: { 'cache-control': 'no-store' } });
      const inhalt = w.dateien[p === '' ? 'index.html' : p];
      if (inhalt === undefined) return new Response('fehlt', { status: 404 });
      const etag = '"' + inhalt + '"';
      if (kopf.get('if-none-match') === etag) return new Response(null, { status: 304 });
      w.voll.push(p);
      return new Response(inhalt, { status: 200, headers: { etag, 'content-length': String(inhalt.length), ...(p.startsWith('verwaltung') ? { 'cache-control': 'no-store' } : {}) } });
    },
  };
  w.sw = () => z3dSw(env);   // neuer Worker (z. B. nach dem Beenden durch den Browser): Gedächtnis leer, Caches bleiben
  // Abruf wie vom Browser: gibt den Text zurück; null = der Worker greift nicht ein
  w.hole = async (sw, pfad, { seite = false, range = null, method = 'GET' } = {}) => {
    let antwortP = null; const wartend = [];
    const req = { url: scope + pfad, method, mode: seite ? 'navigate' : 'cors', headers: new Headers(range ? { range } : {}) };
    sw.beiFetch({ request: req, respondWith: p => { antwortP = Promise.resolve(p); }, waitUntil: p => wartend.push(p) });
    if (!antwortP) return null;
    const a = await antwortP; await Promise.all(wartend);
    return { status: a.status, text: await a.text(), kopf: a.headers };
  };
  w.bereit = async (sw, urls, stand = w.stand) => { const wartend = [], antworten = []; sw.beiNachricht({ data: { typ: 'bereit', stand, urls: urls.map(u => scope + u) }, waitUntil: p => wartend.push(p), source: { postMessage: m => antworten.push(m) } }); await Promise.all(wartend); return antworten.at(-1); };
  w.cacheNamen = () => [...w.caches.keys()].filter(n => n !== 'z3d-meta').sort();
  return w;
}

test('Offline-Speicher: zweiter Abruf kommt aus dem Cache, /info und Verwaltung nie', async () => {
  const w = welt(); w.dateien = { 'index.html': 'seite1', 'spiel.mjs': 'code1', 'welt/hoehe.bin': 'hoehe', 'verwaltung.html': 'geheim', 'verwaltung.mjs': 'vw' };
  const sw = w.sw();
  assert.equal((await w.hole(sw, '', { seite: true })).text, 'seite1');
  assert.equal((await w.hole(sw, 'spiel.mjs')).text, 'code1'); assert.equal((await w.hole(sw, 'welt/hoehe.bin')).text, 'hoehe');
  assert.deepEqual(w.cacheNamen(), ['z3d-1.0+a'], 'Cache trägt den Stand im Namen');
  w.abrufe.length = 0;
  assert.equal((await w.hole(sw, 'spiel.mjs')).text, 'code1'); assert.equal((await w.hole(sw, 'welt/hoehe.bin')).text, 'hoehe');
  assert.deepEqual(w.abrufe, [], 'kein Netzverkehr beim zweiten Mal');
  for (const p of ['info', 'ladeliste', 'credits', 'verwaltung.html', 'verwaltung/api', 'verwaltung.mjs', 'werkstatt.mjs', 'werkstatt/speichern', 'matchmake/joinOrCreate/zombi3d', 'sw.js']) assert.equal(await w.hole(sw, p), null, p + ': Worker greift nicht ein');
  assert.equal(await w.hole(sw, 'verwaltung.html', { seite: true }), null, 'Verwaltungsseite: Worker greift nicht ein');
  assert.equal(await w.hole(sw, 'spiel.mjs', { method: 'POST' }), null);
  assert.equal(sw.zaehler.cache, 2);
});

test('Offline-Speicher: neuer Stand → kein alter Code, Unverändertes wird nur bestätigt, alte Caches verschwinden', async () => {
  const w = welt(); w.dateien = { 'index.html': 'seite1', 'spiel.mjs': 'code1', 'welt/hoehe.bin': 'hoehe', 'modelle/selten.glb': 'selten', 'modelle/weg.glb': 'weg' };
  let sw = w.sw();
  await w.hole(sw, '', { seite: true }); for (const p of ['spiel.mjs', 'welt/hoehe.bin', 'modelle/selten.glb', 'modelle/weg.glb']) await w.hole(sw, p);
  // Add-on aktualisiert: neuer Stand, Code geändert, Welt gleich, eine Datei entfällt. Die offene Seite bekommt weiter den alten Stand (kein Seitenaufruf).
  w.stand = '1.1+b'; w.dateien['spiel.mjs'] = 'code2'; w.dateien['index.html'] = 'seite2'; delete w.dateien['modelle/weg.glb'];
  assert.equal((await w.hole(sw, 'spiel.mjs')).text, 'code1', 'ohne neuen Seitenaufruf bleibt die laufende Seite bei ihrem Stand');
  sw = w.sw(); w.voll.length = 0;   // Worker neu gestartet, dann lädt die Seite neu
  assert.equal((await w.hole(sw, '', { seite: true })).text, 'seite2', 'Seite immer aus dem Netz');
  assert.equal(sw.stand, '1.1+b');
  assert.equal((await w.hole(sw, 'spiel.mjs')).text, 'code2', 'neuer Stand → neuer Code, nie der alte aus dem Cache');
  assert.equal((await w.hole(sw, 'welt/hoehe.bin')).text, 'hoehe');
  assert.deepEqual(w.voll, ['', 'spiel.mjs'], 'die unveränderte Welt wird nur bestätigt (304), nicht neu übertragen');
  assert.deepEqual(w.cacheNamen(), ['z3d-1.0+a', 'z3d-1.1+b']);
  const r = await w.bereit(sw, ['spiel.mjs']);
  assert.equal(r.fertig, true); assert.equal(r.neu, false);
  assert.deepEqual(w.cacheNamen(), ['z3d-1.1+b'], 'alter Cache gelöscht');
  assert.deepEqual(w.voll, ['', 'spiel.mjs'], 'auch beim Aufräumen nichts Unverändertes neu geladen');
  w.abrufe.length = 0;
  assert.equal((await w.hole(sw, 'modelle/selten.glb')).text, 'selten', 'in dieser Sitzung nicht gebrauchte Datei wurde übernommen');
  assert.deepEqual(w.abrufe, []);
  assert.equal((await w.hole(sw, 'modelle/weg.glb')).status, 404, 'entfallene Datei nicht übernommen');
});

test('Offline-Speicher: Stand der Seite gilt – kennt der Worker einen anderen, meldet er „neu“ (Seite lädt neu)', async () => {
  const w = welt(); w.dateien = { 'index.html': 's', 'spiel.mjs': 'code1' };
  const sw = w.sw(); await w.hole(sw, '', { seite: true }); await w.hole(sw, 'spiel.mjs');
  w.stand = '1.1+b'; w.dateien['spiel.mjs'] = 'code2';   // Server während der Sitzung neu gestartet
  const r = await w.bereit(sw, ['spiel.mjs'], '1.1+b');
  assert.equal(r.neu, true); assert.equal(sw.stand, '1.1+b');
  assert.equal((await w.hole(sw, 'spiel.mjs')).text, 'code2');
  assert.equal((await w.bereit(sw, ['spiel.mjs'], '1.1+b')).neu, false, 'danach Ruhe (keine Neulade-Schleife)');
});

test('Offline-Speicher: nachtragen, Teilabrufe für Töne, ohne Netz weiter aus dem Speicher', async () => {
  const w = welt(); w.dateien = { 'index.html': 'seite', 'lib/three.module.js': 'three', 'assets/toene/musik.mp3': '0123456789', 'gemeinsam.mjs': 'x' };
  const sw = w.sw();
  await w.hole(sw, 'index.html', { seite: true });
  const r = await w.bereit(sw, ['lib/three.module.js', 'info', 'verwaltung.mjs']);   // vor der Übernahme durch den Worker geladen
  assert.equal(r.fertig, true); w.abrufe.length = 0;
  assert.equal((await w.hole(sw, 'lib/three.module.js')).text, 'three'); assert.deepEqual(w.abrufe, [], 'nachgetragene Datei kommt aus dem Cache');
  const a = await w.hole(sw, 'assets/toene/musik.mp3', { range: 'bytes=0-' });
  assert.equal(a.status, 206); assert.equal(a.text, '0123456789'); assert.equal(a.kopf.get('content-range'), 'bytes 0-9/10');
  w.abrufe.length = 0;
  const b = await w.hole(sw, 'assets/toene/musik.mp3', { range: 'bytes=4-6' });
  assert.equal(b.status, 206); assert.equal(b.text, '456'); assert.equal(b.kopf.get('content-range'), 'bytes 4-6/10'); assert.deepEqual(w.abrufe, []);
  assert.equal((await w.hole(sw, 'assets/toene/musik.mp3', { range: 'bytes=-3' })).text, '789');
  assert.equal((await w.hole(sw, 'assets/toene/musik.mp3', { range: 'bytes=50-' })).status, 416);
  // ohne Netz: neuer Worker kennt den Stand aus dem Speicher, Seite und Dateien kommen aus dem Cache
  w.netz = false; const sw2 = w.sw();
  assert.equal((await w.hole(sw2, 'index.html', { seite: true })).text, 'seite');
  assert.equal((await w.hole(sw2, 'lib/three.module.js')).text, 'three');
  await assert.rejects(w.hole(sw2, 'gemeinsam.mjs'), 'nie Geladenes gibt es ohne Netz nicht');
});

test('Offline-Speicher: Schlüssel relativ zum Scope (Vorpfad wechselt), Pfade außerhalb getrennt', () => {
  const a = z3dSw({ registration: { scope: 'https://h.example/x/AAA/' } }), b = z3dSw({ registration: { scope: 'https://h.example/x/BBB/' } });
  assert.equal(a.schluessel('https://h.example/x/AAA/welt/meta.json').url, b.schluessel('https://h.example/x/BBB/welt/meta.json').url);
  assert.notEqual(a.schluessel('https://h.example/gemeinsam/regeln.mjs').url, a.schluessel('https://h.example/x/AAA/gemeinsam/regeln.mjs').url);
  assert.equal(a.schluessel('https://fremd.example/x.js'), null);
  assert.equal(a.speicherbarerPfad(a.schluessel('https://h.example/gemeinsam/regeln.mjs')), true);
  assert.equal(a.speicherbarerPfad(a.schluessel('https://h.example/x/AAA/info')), false);
});

test('Ladeanzeige: Prozent, Restzeit gleitend aus der Laderate, Texte', () => {
  const MB = 1048576;
  assert.deepEqual(z3dLadeSchaetzung(5 * MB, null, [[0, 0], [1, 5 * MB]]), { prozent: null, rest: null }, 'Gesamtmenge unbekannt');
  const a = z3dLadeSchaetzung(10 * MB, 40 * MB, [[0, 0], [1, 2 * MB], [2, 4 * MB], [3, 6 * MB], [4, 8 * MB], [5, 10 * MB]]);
  assert.equal(a.prozent, 25); assert.ok(Math.abs(a.rest - 15) < 0.01, '2 MB/s → 30 MB in 15 s');
  // erst langsam, zuletzt schnell: es zählt die Rate der letzten 4 s
  const b = z3dLadeSchaetzung(22 * MB, 42 * MB, [[0, 0], [10, 2 * MB], [11, 7 * MB], [12, 12 * MB], [13, 17 * MB], [14, 22 * MB]]);
  assert.ok(Math.abs(b.rest - 4) < 0.01, 'gleitend: 5 MB/s → 4 s, nicht der Durchschnitt');
  const c = z3dLadeSchaetzung(10 * MB, 40 * MB, [[0, 0], [1, 10 * MB], [3, 10 * MB], [6, 10 * MB], [9, 10 * MB]]);
  assert.ok(Math.abs(c.rest - 27) < 0.01, 'Stillstand im Fenster: Durchschnitt seit Beginn');
  assert.equal(z3dLadeSchaetzung(40 * MB, 40 * MB, [[0, 0], [1, 40 * MB]]).prozent, 99, 'höchstens 99 %, bis die Phase wirklich endet');
  assert.equal(z3dLadeSchaetzung(1, 10, [[0, 1]]).rest, null);
  assert.equal(z3dLadeText(a, 10 * MB, 40 * MB, false), '25 % · 10,0 von 40,0 MB · noch ca. 15 s');
  assert.equal(z3dLadeText({ prozent: 50, rest: 23 }, 20 * MB, 40 * MB, false), '50 % · 20,0 von 40,0 MB · noch ca. 25 s');
  assert.equal(z3dLadeText({ prozent: 50, rest: 6.2 }, 20 * MB, 40 * MB, false), '50 % · 20,0 von 40,0 MB · noch ca. 7 s');
  assert.equal(z3dLadeText({ prozent: 80, rest: 0.4 }, 32 * MB, 40 * MB, true), '80 % · 32,0 von 40,0 MB · aus dem Speicher');
  assert.equal(z3dLadeText({ prozent: null, rest: null }, 3 * MB, null, false), '3,0 MB geladen');
});

test('Server: /info nennt den Stand (Version + Startzeit) und wird nicht gespeichert; sw.js und offline.js werden ausgeliefert', async () => {
  const port = await freierPort(), server = await starte({ port, leise: true });
  try {
    const r = await fetch(`http://127.0.0.1:${port}/info`), info = await r.json();
    assert.match(info.stand, new RegExp('^' + info.version.replace(/\./g, '\\.') + '\\+[0-9a-z]+$')); assert.equal(r.headers.get('cache-control'), 'no-store');
    for (const d of ['sw.js', 'offline.js']) { const a = await fetch(`http://127.0.0.1:${port}/${d}`); assert.equal(a.status, 200); assert.match(a.headers.get('content-type'), /javascript/); assert.match(a.headers.get('cache-control'), /no-cache/); await a.text(); }
    assert.match(await (await fetch(`http://127.0.0.1:${port}/index.html`)).text(), /<script src="offline\.js"><\/script>/);
    const l = await fetch(`http://127.0.0.1:${port}/ladeliste`), liste = await l.json();
    assert.equal(liste.stand, info.stand); assert.equal(l.headers.get('cache-control'), 'no-store');
    for (const d of ['spiel.mjs', 'lib/three.module.js', 'gemeinsam/regeln.mjs', 'welt/hoehe.bin', 'welt/meta.json']) assert.ok(liste.dateien[d] > 0, d + ' steht mit Größe in der Ladeliste');
    assert.equal(liste.dateien['spiel.mjs'], fs.statSync(path.join(hier, '../client/spiel.mjs')).size);
    for (const d of Object.keys(liste.dateien)) assert.ok(!/^(verwaltung|werkstatt|sw\.js)|\.html$/.test(d), d + ' gehört nicht in die Ladeliste');
  } finally { await server.gracefullyShutdown(false).catch(() => {}); }
});
