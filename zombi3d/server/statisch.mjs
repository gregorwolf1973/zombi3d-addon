// Dateiauslieferung: Text, Binärdaten (.bin) und Modelle (.glb) komprimiert (br/gzip, gemerkt), alles andere per express.static.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import express from 'express';

// Auch Modelle (.glb, Zweig startwahl): Meshopt packt nur die Geometrie, Brotli holt noch rund ein Drittel (gemessen: Fahrzeuge 15,7 → 10,5 MB, Figuren 34 → 22,7 MB) –
// das zählt beim ersten Besuch und nach Updates über den Heim-Upload. Stufe 5 bleibt: Stufe 11 bringt bei Modellen 3 % und kostet das Hundertfache an Zeit.
const KOMPRIMIERT = new Set(['.mjs', '.js', '.json', '.html', '.css', '.bin', '.svg', '.glb']);
const TYP = { '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
const cache = new Map();   // Datei|Kodierung → { sig, fertig: Promise<{ daten, etag }> }

// Packen im Hintergrund (zlib-Threadpool) statt im Hauptfaden: eine 5-MB-Kachel hielt sonst alle Spieler kurz an. Gleichzeitige Anfragen teilen sich einen Lauf.
function komprimiert(datei, st, enc) {
  const schl = datei + '|' + enc, sig = `${st.size}:${Math.floor(st.mtimeMs)}`, c = cache.get(schl);
  if (c?.sig === sig) return c.fertig;
  const fertig = fs.promises.readFile(datei).then(roh => new Promise((ok, fehler) => {
    const cb = (err, daten) => (err ? fehler(err) : ok({ daten, etag: `"${crypto.createHash('sha1').update(daten).digest('base64url').slice(0, 20)}-${enc}"` }));
    if (enc === 'br') zlib.brotliCompress(roh, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: roh.length } }, cb); else zlib.gzip(roh, { level: 6 }, cb);
  }));
  cache.set(schl, { sig, fertig });
  fertig.catch(() => { if (cache.get(schl)?.fertig === fertig) cache.delete(schl); });
  return fertig;
}

// 0.99.16 Prüfsumme nach dem Inhalt statt nach Größe + Datum: `git archive` setzt beim Einspielen jedes Datum neu, dann lud der Browser nach jedem Update alle Modelle,
// Bilder und Töne neu (Gregor über Cloudflare: Dutzende MB durch den Heim-Upload, mitten im Spiel – die Spieldaten steckten dahinter fest, Stocken bis 20 s).
// Ohne Last-Modified, sonst gilt eine Datei mit neuem Datum trotz gleicher Prüfsumme als geändert.
const inhalte = new Map();   // Pfad → { sig, etag }
export function inhaltsEtag(datei, st) {
  const sig = `${st.size}:${Math.floor(st.mtimeMs)}`, c = inhalte.get(datei); if (c?.sig === sig) return c.etag;
  const etag = `"${crypto.createHash('sha1').update(fs.readFileSync(datei)).digest('base64url').slice(0, 22)}"`; inhalte.set(datei, { sig, etag }); return etag;
}
export const STATISCH = Object.freeze({ maxAge: 0, dotfiles: 'ignore', lastModified: false, etag: true, setHeaders: (res, datei, st) => { try { res.setHeader('ETag', inhaltsEtag(datei, st)); } catch { /* Datei weg: send meldet es */ } } });

export function ausliefern(app, mount, ordner) {
  const wurzel = path.resolve(ordner);
  app.use(mount, (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let rel; try { rel = decodeURIComponent(req.path); } catch { return next(); }
    if (rel.endsWith('/')) rel += 'index.html';
    const ext = path.extname(rel).toLowerCase();
    const datei = path.join(wurzel, rel);
    if (!KOMPRIMIERT.has(ext) || !datei.startsWith(wurzel + path.sep) || rel.split('/').some(s => s.startsWith('.'))) return next();
    let st; try { st = fs.statSync(datei); } catch { return next(); }
    if (!st.isFile()) return next();
    const akz = String(req.headers['accept-encoding'] ?? '');
    const enc = /\bbr\b/.test(akz) ? 'br' : /\bgzip\b/.test(akz) ? 'gzip' : null;
    if (!enc) return next();
    komprimiert(datei, st, enc).then(k => {
      res.vary('Accept-Encoding');
      res.set({ 'Content-Type': TYP[ext], 'Content-Encoding': enc, ETag: k.etag, 'Cache-Control': 'no-cache' });
      if (req.headers['if-none-match'] === k.etag) return res.status(304).end();
      res.set('Content-Length', String(k.daten.length));
      res.end(req.method === 'HEAD' ? undefined : k.daten);
    }, () => next());   // Datei inzwischen weg o. ä.: express.static meldet es
  });
  app.use(mount, express.static(wurzel, STATISCH));
}
