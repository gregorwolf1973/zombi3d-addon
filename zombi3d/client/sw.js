// Offline-Speicher (E8): Service Worker für Client-Code, Welt, Modelle, Texturen und Töne. Klassisches Skript (kein Modul), Scope = Ordner dieser Datei.
// Ziel: schneller Start mit kaum Datenverkehr, aber nie alter Client-Code zu neuem Server.
//  - „Stand“ = /info.stand (Add-on-Version + Startzeit des Servers, sonst /info.version). Je Stand ein Cache `z3d-<stand>`.
//  - Seitenaufruf (Navigation): immer aus dem Netz (Cache nur ohne Netz) und dabei /info neu fragen → der Stand ist bei jedem Laden geprüft.
//  - Alles andere Speicherbare: aus dem Cache des aktuellen Stands; fehlt es dort, aus dem Netz. Liegt die Datei in einem älteren Cache, fragt der Worker
//    mit If-None-Match – unveränderte Dateien (304) wandern ohne erneutes Herunterladen in den neuen Cache.
//  - Nach dem Laden (Nachricht `bereit` der Seite): schon geladene Dateien nachtragen, Rest der alten Caches prüfen/übernehmen, alte Caches löschen.
//  - Nie gespeichert: /info, /ladeliste, /credits, Verwaltung, Werkstatt, Beitritt (matchmake), alles außer GET, Antworten mit no-store. WebSockets sieht der Worker ohnehin nicht.
// Die Logik steckt in z3dSw(env), damit sie ohne Browser prüfbar ist (tests/offline.test.mjs).
'use strict';

function z3dSw(env) {
  const PRAEFIX = 'z3d-', META = 'z3d-meta';
  const NICHT = /^(info|konto|ladeliste|bestenliste|credits|sw\.js|matchmake|verwaltung|werkstatt)([/._?]|$)/i;
  const ENDUNG = /\.(mjs|js|css|json|bin|glb|gltf|jpe?g|png|webp|avif|svg|ico|mp3|ogg|wav|m4a|wasm|ktx2|woff2?)$/i;
  const scope = new URL(env.registration.scope);
  const standUrl = scope.href + '__z3d_stand';
  let stand = null, pruefung = null, zaehler = { cache: 0, netz: 0, bytes: 0, geprueft: 0 }, meldeT = null;
  const zuletzt = [];   // die letzten aus dem Netz geladenen Dateien (Diagnose: window.__z3dOffline.zuletzt)

  // Schlüssel im Cache: Pfad relativ zum Scope (gleicher Inhalt unter wechselnden Vorpfaden), sonst der absolute Pfad
  function schluessel(url) {
    const u = new URL(url, scope);
    if (u.origin !== scope.origin) return null;
    const rel = u.pathname.startsWith(scope.pathname) ? u.pathname.slice(scope.pathname.length) : null;
    return { rel: rel ?? '/' + u.pathname.replace(/^\/+/, ''), innen: rel !== null, url: scope.origin + '/__z3d/' + (rel ?? 'abs' + u.pathname) + u.search };
  }
  function speicherbarerPfad(k) {
    if (!k) return false;
    const p = k.innen ? k.rel : k.rel.replace(/^\/+/, '');
    return !NICHT.test(p) && ENDUNG.test(p);
  }
  const istSeite = req => req.mode === 'navigate';
  const speicherbareAntwort = a => !!a && a.status === 200 && (a.type === 'basic' || a.type === 'default' || a.type === undefined) && !/no-store/i.test(a.headers.get('cache-control') ?? '');
  const mitZeit = (p, ms) => new Promise((ok, fehl) => { const t = setTimeout(() => fehl(new Error('Zeit')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); fehl(e); }); });

  async function standMerken(s) { stand = s; try { await (await env.caches.open(META)).put(standUrl, new Response(s)); } catch { /* kein Platz */ } }
  async function standGemerkt() { try { const m = await (await env.caches.open(META)).match(standUrl); return m ? await m.text() : null; } catch { return null; } }
  // Stand beim Server erfragen (bei jedem Seitenaufruf); ohne Netz gilt der zuletzt bekannte
  function standPruefen() {
    return (pruefung ??= (async () => {
      let s = null;
      try { const r = await mitZeit(env.fetch(scope.href + 'info', { cache: 'no-store' }), 6000); if (r.ok) { const j = await r.json(); s = String(j.stand ?? j.version ?? '') || null; } } catch { /* offline */ }
      if (s) { if (s !== stand) await standMerken(s); } else stand ??= await standGemerkt();
      return stand;
    })().finally(() => { pruefung = null; }));
  }
  // bekannter Stand: laufende Prüfung abwarten, sonst Gedächtnis, gemerkter Wert, zuletzt den Server fragen
  async function standKennen() {
    if (pruefung) return pruefung;
    if (stand) return stand;
    return (stand = await standGemerkt()) ?? standPruefen();
  }
  const cacheVon = s => env.caches.open(PRAEFIX + s);
  async function alteCaches(s) { return (await env.caches.keys()).filter(n => n.startsWith(PRAEFIX) && n !== META && n !== PRAEFIX + s); }
  async function altSuchen(k, s) {
    for (const n of await alteCaches(s)) { const t = await (await env.caches.open(n)).match(k.url); if (t) return t; }
    return null;
  }
  async function ablegen(cache, k, antwort) { try { await cache.put(k.url, antwort); } catch { /* Speicher voll: läuft ohne weiter */ } }

  // Datei aus dem Netz in den Cache des Stands s; eine ältere Fassung wird nur bestätigt (304), nicht neu geladen. Ohne Netz: die ältere Fassung.
  async function holen(url, k, s, warte) {
    const cache = await cacheVon(s), alt = await altSuchen(k, s), kopf = {};
    const etag = alt?.headers.get('etag'), datum = alt?.headers.get('last-modified');
    if (etag) kopf['If-None-Match'] = etag; else if (datum) kopf['If-Modified-Since'] = datum;
    const bedingt = !!(etag || datum);
    if (bedingt) kopf['Cache-Control'] = 'max-age=0';   // sonst hängt der Browser bei bedingten Abrufen „no-cache“ an, und express.static antwortet dann nie mit 304
    let antwort;
    try { antwort = await env.fetch(url, bedingt ? { headers: kopf, cache: 'no-store' } : {}); } catch (e) { if (alt) return alt; throw e; }
    if (antwort.status === 304 && alt) { zaehler.geprueft++; melden(); await ablegen(cache, k, alt.clone()); return alt; }
    if (speicherbareAntwort(antwort)) {
      zaehler.netz++; zaehler.bytes += Number(antwort.headers.get('content-length')) || 0; zuletzt.push(k.url.split('/__z3d/')[1]); if (zuletzt.length > 12) zuletzt.shift(); melden();
      const p = ablegen(cache, k, antwort.clone()); if (warte) warte(p); else await p;
    }
    return antwort;
  }
  // Teilabruf (Range, z. B. <audio>): aus der gespeicherten ganzen Datei schneiden
  async function bereich(req, voll) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
    if (!m) return voll;
    const blob = await voll.blob(), n = blob.size;
    let a = m[1] === '' ? Math.max(0, n - Number(m[2])) : Number(m[1]), b = m[1] === '' || m[2] === '' ? n - 1 : Math.min(n - 1, Number(m[2]));
    if (a >= n || a > b) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
    const kopf = new Headers(voll.headers); kopf.set('Content-Range', `bytes ${a}-${b}/${n}`); kopf.set('Content-Length', String(b - a + 1)); kopf.set('Accept-Ranges', 'bytes');
    return new Response(blob.slice(a, b + 1), { status: 206, statusText: 'Partial Content', headers: kopf });
  }
  async function datei(req, k, warte) {
    const s = await standKennen();
    if (!s) return env.fetch(req);
    const treffer = await (await cacheVon(s)).match(k.url);
    const range = req.headers.get('range');
    if (treffer) { zaehler.cache++; melden(); return range ? bereich(req, treffer) : treffer; }
    if (range && !/^bytes=0-$/.test(range)) return env.fetch(req);   // mitten aus einer noch nicht gespeicherten Datei: durchreichen
    const antwort = await holen(req.url, k, s, range ? null : warte);
    return range && antwort.status === 200 ? bereich(req, antwort) : antwort;
  }
  // Seitenaufruf: Netz zuerst (und dabei den Stand prüfen); ohne Netz die gespeicherte Seite
  async function seite(req, k, warte) {
    const sP = standPruefen();
    try {
      const antwort = await env.fetch(req);
      if (k && speicherbareAntwort(antwort)) { const kopie = antwort.clone(); warte(sP.then(async s => { if (s) await ablegen(await cacheVon(s), k, kopie); })); }
      return antwort;
    } catch (e) {
      const s = await sP;
      const t = k && ((s && await (await cacheVon(s)).match(k.url)) || await altSuchen(k, s));
      if (t) return t;
      throw e;
    }
  }
  // Seite ist fertig geladen: ihren Stand übernehmen, geladene Dateien nachtragen, alte Caches prüfen/übernehmen und löschen
  async function bereit(m) {
    const neu = !!m.stand && m.stand !== (await standKennen());
    if (neu) await standMerken(String(m.stand));   // die Seite hat /info frisch gefragt: ihr Stand gilt (der Worker hatte z. B. keinen Kontakt)
    const s = stand; if (!s) return { neu };
    if (neu) return { neu };   // die Seite lädt neu; aufgeräumt wird beim nächsten `bereit`
    const cache = await cacheVon(s);
    for (const url of m.urls ?? []) {
      const k = schluessel(url);
      if (!speicherbarerPfad(k) || await cache.match(k.url)) continue;
      try { await holen(new URL(url, scope).href, k, s); } catch { /* egal */ }
      if (stand !== s) return { neu: false };
    }
    for (const n of await alteCaches(s)) {
      const alt = await env.caches.open(n);
      for (const anfrage of await alt.keys()) {
        if (stand !== s) return { neu: false };
        if (await cache.match(anfrage.url)) continue;
        const pfad = anfrage.url.slice((scope.origin + '/__z3d/').length), echt = pfad.startsWith('abs/') ? scope.origin + pfad.slice(3) : scope.href + pfad;
        try { const a = await holen(echt, { url: anfrage.url }, s); if (a.status === 404 || a.status === 410) await alt.delete(anfrage); } catch { return { neu: false, offen: true }; }   // ohne Netz: alte Caches behalten
      }
      await env.caches.delete(n);
    }
    return { neu: false, fertig: true };
  }
  function melden(sofort) {
    if (meldeT && !sofort) return;
    const senden = async () => { meldeT = null; try { for (const c of await env.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ typ: 'z3d-sw', stand, ...zaehler, zuletzt }); } catch { /* egal */ } };
    if (sofort) return senden();
    meldeT = setTimeout(senden, 300);
  }

  function beiFetch(ev) {
    const req = ev.request;
    if (req.method !== 'GET') return;
    const k = schluessel(req.url);
    if (!k) return;
    const warte = p => ev.waitUntil(p);
    if (istSeite(req)) { k.url = k.url.split('?')[0];   // Seite: ein Eintrag, gleich mit welchen Parametern
      if (k.innen && !NICHT.test(k.rel)) ev.respondWith(seite(req, /^(index\.html)?$/.test(k.rel) || /\.html$/i.test(k.rel) ? k : null, warte)); return; }
    if (!speicherbarerPfad(k)) return;
    ev.respondWith(datei(req, k, warte).catch(() => env.fetch(req)));
  }
  function beiNachricht(ev) {
    const m = ev.data ?? {};
    if (m.typ === 'bereit') ev.waitUntil(bereit(m).then(r => { ev.source?.postMessage({ typ: 'z3d-sw', stand, ...zaehler, zuletzt, ...r }); }));
    else if (m.typ === 'stand') ev.waitUntil(standKennen().then(() => melden(true)));
    else if (m.typ === 'leeren') ev.waitUntil((async () => { for (const n of await env.caches.keys()) if (n.startsWith(PRAEFIX)) await env.caches.delete(n); stand = null; })());
  }
  function anmelden() {
    env.addEventListener('install', ev => ev.waitUntil(env.skipWaiting()));
    env.addEventListener('activate', ev => ev.waitUntil(env.clients.claim()));
    env.addEventListener('fetch', beiFetch);
    env.addEventListener('message', beiNachricht);
  }
  return { anmelden, beiFetch, beiNachricht, bereit, schluessel, speicherbarerPfad, standPruefen, standKennen, get stand() { return stand; }, get zaehler() { return zaehler; } };
}

if (typeof self !== 'undefined' && self.registration && typeof self.skipWaiting === 'function') z3dSw(self).anmelden();
