// Verwaltung (Einstellungsseite client/verwaltung.html): nur über die HA-Seitenleiste (Ingress – wer dort ankommt, ist bei Home Assistant angemeldet).
// Prinzip aus dem 2D-Vorbild (zombies-addon/zombies/server/index.mjs): Der Supervisor (172.30.32.2) setzt den Kopf X-Ingress-Path; von fremden Adressen wird er entfernt.
// Über den Spielport (8776) ist die Verwaltung damit nicht erreichbar. Zum Testen am eigenen Rechner: ZOMBI3D_VERWALTUNG_LOKAL=1 und Aufruf von 127.0.0.1 (/verwaltung.html).
// Schnittstelle: GET /verwaltung/api → Lage (Einstellungen ohne Hash, Vorgaben, Beschreibung der Felder, laufendes Spiel), POST /verwaltung/api { Teilwerte } → speichern + sofort anwenden,
// GET /verwaltung/export → Einstellungen als Datei (ohne Superuser-Hash), POST /verwaltung/bestenliste/leeren bzw. erfahrung/leeren → Bestenliste bzw. Stufen zurücksetzen.
import path from 'node:path';
import express from 'express';
import { oeffentlich, ohneGeheimnisse, grundwerte, beschreibung } from './einstellungen.mjs';
import { SpielRaum } from './raum.mjs';
import { kontoVerwalten } from './konten.mjs';
import { fragenLage } from './quizfragen.mjs';
import { tonNamenFuerAnzeige } from '../gemeinsam/toene.mjs';

const SUPERVISOR = new Set(['172.30.32.2', '::ffff:172.30.32.2']);
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const WEITERLEITUNG = ['x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'forwarded', 'cf-connecting-ip', 'cf-ray'];
// Kopf X-Ingress-Path gilt nur vom Supervisor; alle anderen könnten ihn fälschen
export function entferneFremdenIngress(req, res, next) {
  if (SpielRaum.pc || !SUPERVISOR.has(req.socket?.remoteAddress)) delete req.headers['x-ingress-path'];   // PC-Fassung: es gibt kein Home Assistant davor
  next?.();
}
// Darf diese Anfrage in die Verwaltung? Ingress, oder (nur mit lokal = true) direkt von diesem Rechner ohne Proxy/Tunnel davor
export function verwaltungErlaubt(req, lokal = false) {
  if (req.headers?.['x-ingress-path']) return true;
  return lokal && LOOPBACK.has(req.socket?.remoteAddress) && !WEITERLEITUNG.some(k => req.headers?.[k] !== undefined);
}

export function verwaltungEinbinden(app, { wurzel, datei, anwenden, version, lokal = false, trennen = () => {} }) {
  const nurVerwaltung = (req, res, next) => verwaltungErlaubt(req, lokal) ? next() : res.status(403).json({ fehler: 'Nur über die Home-Assistant-Seitenleiste' });
  const seite = path.join(wurzel, 'client', 'verwaltung.html');
  const lage = () => {
    const raum = [...SpielRaum.alle][0] ?? null;
    return {
      einstellungen: oeffentlich(datei.werte), vorgaben: oeffentlich(grundwerte()), ...beschreibung(datei.werte.spielart.art), version,
      toeneDateien: SpielRaum.toeneDateien(),   // vorhandene Tondateien (Schlüssel der Auswahl im Reiter Ton)
      tonNamen: tonNamenFuerAnzeige(SpielRaum.toeneDateien(), datei.werte),   // Anzeigename je Datei: die Seite zeigt nur diese Namen, nie Dateinamen
      geladenesLevel: SpielRaum.einstellungen?.level ?? null,   // 19.12. die beim Start geladene Welt (ein anderes gespeichertes Level gilt erst nach dem Neustart)
      gespeichert: !!datei.datei,   // false: ohne Datei gestartet (lokal/Test) – Änderungen gelten nur bis zum Neustart
      ice: SpielRaum.einstellungen.ice?.length ?? 0, pc: !!SpielRaum.pc,   // PC-Fassung: keine Wahl der Spielart
      quiz: fragenLage(),   // { anzahl, quelle: wiki | mitgeliefert | keine, seite }
      bestenliste: SpielRaum.bestenliste?.oben() ?? [],
      erfahrung: SpielRaum.erfahrung?.liste.size ?? 0,
      konten: SpielRaum.konten?.fuerVerwaltung() ?? [],
      laufend: raum ? { level: raum.einst.level, aufgaben: raum.aufgaben?.ausgabe() ?? [], zombies: raum.zombies.lebend, soll: Math.min(raum.zombies.soll(raum.lauf.size), raum.zombies.deckel),
        spieler: [...raum.lauf.values()].map(l => ({ name: l.name ?? '', lp: Math.round(l.lp), unten: !!l.unten, su: !!l.su })) } : null,
    };
  };
  app.get('/verwaltung/api', nurVerwaltung, (_q, res) => res.set('Cache-Control', 'no-store').json(lage()));
  app.post('/verwaltung/api', nurVerwaltung, express.json({ limit: '100kb' }), (req, res) => {
    anwenden(datei.aendern(req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}));
    res.set('Cache-Control', 'no-store').json(lage());
  });
  app.post('/verwaltung/bestenliste/leeren', nurVerwaltung, (req, res) => {
    if (!req.is('application/json')) return res.status(415).json({ fehler: 'application/json erwartet' });   // kein Formular von fremden Seiten
    SpielRaum.bestenliste?.leeren();
    for (const raum of SpielRaum.alle) raum.punkte?.liste.clear();   // sonst stünde das laufende Spiel gleich wieder drin
    res.set('Cache-Control', 'no-store').json(lage());
  });
  app.post('/verwaltung/erfahrung/leeren', nurVerwaltung, (req, res) => {
    if (!req.is('application/json')) return res.status(415).json({ fehler: 'application/json erwartet' });
    SpielRaum.erfahrung?.leeren();
    for (const raum of SpielRaum.alle) raum.erfahrung?.alleNeu();
    res.set('Cache-Control', 'no-store').json(lage());
  });
  // 15.12. Benutzerkonten: sperren | entsperren | passwort | loeschen { id, passwort? }
  app.post('/verwaltung/konto/:art', nurVerwaltung, express.json({ limit: '4kb' }), async (req, res) => {
    if (!req.is('application/json')) return res.status(415).json({ fehler: 'application/json erwartet' });
    const fehler = await kontoVerwalten(SpielRaum.konten, req.params.art, req.body ?? {}, trennen);
    if (fehler) res.status(409).json({ fehler }); else res.set('Cache-Control', 'no-store').json(lage());
  });
  app.get('/verwaltung/export', nurVerwaltung, (_q, res) => {
    res.set('Content-Disposition', 'attachment; filename="zombi3d-einstellungen.json"').type('application/json').send(JSON.stringify(ohneGeheimnisse(datei.werte), null, 2));
  });
  // In der Seitenleiste erscheint die Verwaltung; gespielt wird über die normale Adresse (Port 8776) – der Spiel-Client lädt /gemeinsam/… und läuft nicht unter dem Ingress-Pfad
  app.get('/', (req, res, next) => req.headers['x-ingress-path'] ? res.set('Cache-Control', 'no-cache').sendFile(seite, { dotfiles: 'allow' }) : next());
  app.get('/verwaltung.html', (req, res) => verwaltungErlaubt(req, lokal) ? res.set('Cache-Control', 'no-cache').sendFile(seite, { dotfiles: 'allow' })
    : res.status(403).type('text/plain; charset=utf-8').send('Die Verwaltung gibt es nur über die Home-Assistant-Seitenleiste.'));
}
