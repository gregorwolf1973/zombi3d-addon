// 23.12.2026 Nimmt Fehlermeldungen aus dem Browser an (client/fehlermelder.js) und schreibt sie als [clientfehler] ins Add-on-Protokoll.
// Die Adresse ist ohne Anmeldung erreichbar (Fehler treten auch vor dem Beitritt auf). Darum: 3 kB je Meldung, höchstens JE_MINUTE für alle zusammen, keine Zeilenumbrüche.
import express from 'express';

export const JE_MINUTE = 30;
const zeile = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').slice(0, n);

export function clientfehlerEinbinden(app, { version = '', schreiben = t => console.error(t), uhr = () => Date.now() } = {}) {
  let ab = 0, zahl = 0, verworfen = 0;
  app.post('/clientfehler', express.json({ limit: '3kb' }), (req, res) => {
    const jetzt = uhr(); res.set('Cache-Control', 'no-store').status(204).end();
    if (jetzt - ab >= 60_000) { if (verworfen) schreiben(`[clientfehler] ${verworfen} weitere Meldungen in der Minute davor nicht aufgeführt`); ab = jetzt; zahl = verworfen = 0; }
    if (++zahl > JE_MINUTE) { verworfen++; return; }
    const d = req.body && typeof req.body === 'object' ? req.body : {}; if (!d.text) return;
    schreiben(`[clientfehler] ${version} ${zeile(d.art, 12)}: ${zeile(d.text, 500)}${d.n > 1 ? ` ×${Math.trunc(Number(d.n)) || 0}` : ''} nach ${Math.trunc(Number(d.s)) || 0} s${d.stapel ? ` | ${zeile(d.stapel, 600)}` : ''} | ${zeile(req.headers['user-agent'], 130)}`);
  });
  app.use('/clientfehler', (_fehler, _req, res, _weiter) => res.status(400).end());   // kaputtes JSON: still ablehnen, sonst schreibt Express je Anfrage einen Stapel ins Protokoll
}
