// Waffen-Werkstatt (client/werkstatt.html): Seite und Speichern-Schnittstelle nur lokal bzw. mit ENV WERKSTATT=1 – nie öffentlich.
// „Lokal“ heißt streng: Verbindung von Loopback, Host-Kopf = localhost/127.0.0.1/[::1] (gegen DNS-Rebinding) und KEIN Weiterleitungs-Kopf (ein Tunnel/Proxy auf demselben Rechner
// käme sonst von 127.0.0.1 und würde die Werkstatt ins Netz tragen). WERKSTATT=1 hebt das auf (bewusste Freigabe, z. B. im Heimnetz).
// Speichern: POST /werkstatt/speichern { handsockets?, waffenlage? } → prüfen (gemeinsam/handdaten.mjs), alte Datei als .bak, in client/daten/ schreiben.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { pruefeHandsockets, pruefeWaffenlage, schoenJson } from '../gemeinsam/handdaten.mjs';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const WEITERLEITUNG = ['x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'forwarded', 'cf-connecting-ip', 'cf-ray', 'x-forwarded-proto'];
const hostName = h => { const m = String(h ?? '').trim().toLowerCase().match(/^(\[[^\]]+\]|[^:]+)(?::\d+)?$/); return m ? m[1] : ''; };

// Darf diese Anfrage an die Werkstatt? (rein, für Tests: req = { ip, headers })
export function werkstattErlaubt(req, frei = process.env.WERKSTATT === '1') {
  if (frei) return true;
  const ip = req.ip ?? req.socket?.remoteAddress ?? '';
  if (!LOOPBACK.has(ip)) return false;
  if (WEITERLEITUNG.some(k => req.headers?.[k] !== undefined)) return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostName(req.headers?.host));
}

export function werkstattEinbinden(app, wurzel, { frei } = {}) {
  const daten = path.join(wurzel, 'client', 'daten');
  const sperre = (req, res, next) => werkstattErlaubt({ ip: req.socket?.remoteAddress, headers: req.headers }, frei) ? next() : res.status(403).type('text/plain').send('Werkstatt nur lokal (127.0.0.1) oder mit WERKSTATT=1');
  app.use(/^\/werkstatt([._/].*)?$/i, sperre);   // /werkstatt.html, /werkstatt.mjs, /werkstatt_*.mjs, /werkstatt/…
  app.post('/werkstatt/speichern', (req, res, next) => {
    // Gegen fremde Webseiten im Browser: nur JSON (löst Preflight aus) und, falls ein Origin mitkommt, derselbe Host
    if (!req.is('application/json')) return res.status(415).json({ fehler: 'nur application/json' });
    const o = req.headers.origin; if (o) { try { if (new URL(o).host !== req.headers.host) return res.status(403).json({ fehler: 'fremder Origin' }); } catch { return res.status(403).json({ fehler: 'Origin ungültig' }); } }
    next();
  }, express.json({ limit: '200kb' }), (req, res) => {
    try {
      const teile = [];
      if (req.body?.handsockets) teile.push(['handsockets.json', pruefeHandsockets(req.body.handsockets)]);
      if (req.body?.waffenlage) teile.push(['waffenlage.json', pruefeWaffenlage(req.body.waffenlage)]);
      if (!teile.length) throw new Error('nichts zu speichern (handsockets/waffenlage)');
      fs.mkdirSync(daten, { recursive: true });
      for (const [name, inhalt] of teile) {
        const ziel = path.join(daten, name);
        if (fs.existsSync(ziel)) fs.copyFileSync(ziel, ziel + '.bak');   // Sicherung der alten Datei
        fs.writeFileSync(ziel + '.neu', schoenJson(inhalt)); fs.renameSync(ziel + '.neu', ziel);
      }
      res.json({ ok: true, geschrieben: teile.map(t => t[0]) });
    } catch (e) { res.status(400).json({ fehler: e.message }); }
  });
}
