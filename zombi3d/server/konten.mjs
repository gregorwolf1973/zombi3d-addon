// 15.12. Benutzerkonten (Gregor: „Die Spieler sollen sich registrieren können. Mailadresse und eigenes Passwort; Fortschritte im Konto; wer den Zugangscode hat,
// kann sich registrieren“). konten.json im Datenordner: { id, mail, name, hash, am, zuletzt, gesperrt, sitzungen: [{ h, bis }] }.
// - Passwort nur als scrypt-Hash, Sitzungen (Zufallswert im Browser des Spielers) nur als SHA-256. Beides und die Mailadresse stehen nie im Protokoll.
// - Der Spielername gehört zum Konto und ist geschützt: ohne Anmeldung kann ihn niemand benutzen (SpielRaum.onAuth). Die Fortschritte hängen weiter am Namen
//   (erfahrung.json, ausbildung.json, bestenliste.json, spielstaende.json), auf die Platte kommen aber nur die der Konten; Gäste spielen ohne dauerhaftes Speichern.
// - Es werden keine Mails verschickt: die Adresse ist nicht geprüft, ein vergessenes Passwort setzt der Betreiber in der Verwaltung neu.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import express from 'express';
import { jsonLesen, jsonSchreiben, nameSauber } from './jsonspeicher.mjs';
import { hashGueltig, gesperrt, fehlversuch } from './superuser.mjs';
import { pruefeZugang, herkunft } from './zugang.mjs';

export const PW_MIN = 8, PW_MAX = 200, KONTEN_MAX = 500, SITZUNGEN_MAX = 10, SITZUNG_TAGE = 180;
const TAG = 86400000, ZU_VIELE = 'Zu viele Versuche – bitte eine Minute warten';
const scrypt = promisify(crypto.scrypt);   // nicht scryptSync: der Spieltakt läuft im selben Prozess
export async function hashePasswort(pw) { const salz = crypto.randomBytes(16); return `scrypt$${salz.toString('hex')}$${(await scrypt(String(pw), salz, 32)).toString('hex')}`; }
export async function pruefePasswort(pw, hash) {
  if (!hashGueltig(hash) || typeof pw !== 'string' || !pw || pw.length > PW_MAX) return false;
  const [, salz, soll] = hash.split('$'); return crypto.timingSafeEqual(await scrypt(pw, Buffer.from(salz, 'hex'), 32), Buffer.from(soll, 'hex'));
}
const BLIND = `scrypt$${'0'.repeat(32)}$${'0'.repeat(64)}`;   // unbekannte Adresse: gleich lange rechnen, damit man an der Dauer nicht ablesen kann, ob es das Konto gibt
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

export const mailSauber = m => { const s = typeof m === 'string' ? m.trim().toLowerCase() : ''; return s.length <= 254 && /^[^\s@<>"',;:\\]+@[^\s@<>"',;:\\]+\.[^\s@<>"',;:\\.]{2,}$/.test(s) ? s : ''; };
// Vergleichsschlüssel des geschützten Namens: strenger als nameSchluessel – unsichtbare Zeichen, Mehrfach-Leerzeichen und Breitschrift machen keinen neuen Namen
export const schutzSchluessel = n => nameSauber(n).normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
export function nameFehler(roh) {
  const n = nameSauber(roh);
  if (n.length < 2) return 'Der Spielername braucht 2 bis 16 Zeichen';
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(n) || n.normalize('NFKC') !== n || /\s{2}/.test(n)) return 'Im Spielernamen sind nur Buchstaben, Ziffern, Leerzeichen, Punkt und Bindestrich erlaubt';
  if (/^(spieler|player)\s?\d*$/i.test(n)) return 'Bitte einen eigenen Spielernamen wählen';
  return '';
}
const pwFehler = pw => (typeof pw !== 'string' || pw.length < PW_MIN ? `Das Passwort braucht mindestens ${PW_MIN} Zeichen` : pw.length > PW_MAX ? 'Das Passwort ist zu lang' : '');

export class Konten {
  // geaendert(name): ein Name gehört jetzt zu einem Konto → bisherige Fortschritte auf die Platte; geloescht(name): Fortschritte verwerfen
  constructor(datei = null, { uhr = Date.now, uebernommen = () => {}, geloescht = () => {} } = {}) {
    Object.assign(this, { datei, uhr, uebernommen, geloescht }); this.liste = new Map(); this.namen = new Map(); this.mails = new Map(); this.sitz = new Map();
    for (const k of jsonLesen(datei)?.liste ?? []) {
      const mail = mailSauber(k?.mail), name = nameSauber(k?.name); if (!k?.id || !mail || !name || !hashGueltig(k.hash) || this.mails.has(mail) || this.namen.has(schutzSchluessel(name))) continue;
      this.aufnehmen({ id: String(k.id), mail, name, hash: k.hash, am: String(k.am ?? ''), zuletzt: String(k.zuletzt ?? ''), gesperrt: !!k.gesperrt, sitzungen: (Array.isArray(k.sitzungen) ? k.sitzungen : []).filter(s => /^[0-9a-f]{64}$/.test(s?.h) && Number(s.bis) > uhr()) });
    }
  }
  aufnehmen(k) { this.liste.set(k.id, k); this.namen.set(schutzSchluessel(k.name), k); this.mails.set(k.mail, k); for (const s of k.sitzungen) this.sitz.set(s.h, k); }
  speichern() { return jsonSchreiben(this.datei, { liste: [...this.liste.values()] }); }
  heute() { return new Date(this.uhr()).toISOString().slice(0, 10); }
  vergeben(name) { return this.namen.has(schutzSchluessel(name)); }
  neueSitzung(k) {
    const wert = crypto.randomBytes(32).toString('base64url'), s = { h: sha(wert), bis: this.uhr() + SITZUNG_TAGE * TAG };
    k.sitzungen = k.sitzungen.filter(x => x.bis > this.uhr() || void this.sitz.delete(x.h));
    while (k.sitzungen.length >= SITZUNGEN_MAX) this.sitz.delete(k.sitzungen.shift().h);
    k.sitzungen.push(s); this.sitz.set(s.h, k); k.zuletzt = this.heute(); this.speichern(); return wert;
  }
  // Konto zur Sitzung (null: unbekannt, abgelaufen, gesperrt); verlängert sie höchstens einmal am Tag
  sitzung(wert) {
    if (typeof wert !== 'string' || wert.length < 20 || wert.length > 100) return null;
    const h = sha(wert), k = this.sitz.get(h), s = k?.sitzungen.find(x => x.h === h); if (!s || k.gesperrt || s.bis <= this.uhr()) return null;
    if (s.bis < this.uhr() + (SITZUNG_TAGE - 1) * TAG) { s.bis = this.uhr() + SITZUNG_TAGE * TAG; k.zuletzt = this.heute(); this.speichern(); }
    return k;
  }
  abmelden(wert) { const h = typeof wert === 'string' ? sha(wert) : '', k = this.sitz.get(h); if (!k) return; this.sitz.delete(h); k.sitzungen = k.sitzungen.filter(s => s.h !== h); this.speichern(); }
  alleAbmelden(k) { for (const s of k.sitzungen) this.sitz.delete(s.h); k.sitzungen = []; }

  async registrieren({ mail, name, passwort }, frei = () => true) {
    const m = mailSauber(mail), n = nameSauber(name), f = (!m && 'Bitte eine gültige Mailadresse eingeben') || nameFehler(name) || pwFehler(passwort); if (f) return { grund: f };
    const belegt = () => (this.liste.size >= KONTEN_MAX ? 'Es sind keine weiteren Konten möglich' : this.mails.has(m) ? 'Für diese Mailadresse gibt es schon ein Konto – bitte anmelden'
      : this.vergeben(n) ? 'Dieser Spielername ist schon vergeben' : !frei(n) ? 'Unter diesem Namen spielt gerade jemand – bitte einen anderen wählen oder später versuchen' : '');
    let b = belegt(); if (b) return { grund: b };
    const hash = await hashePasswort(passwort); b = belegt(); if (b) return { grund: b };   // während des Rechnens könnte ein anderer schneller gewesen sein
    const k = { id: crypto.randomUUID(), mail: m, name: n, hash, am: this.heute(), zuletzt: this.heute(), gesperrt: false, sitzungen: [] };
    this.aufnehmen(k); const sitzung = this.neueSitzung(k); this.uebernommen(n); console.log(`[Konto] neu: ${n}`); return { konto: k, sitzung };
  }
  async anmelden(mail, passwort) {
    const k = this.mails.get(mailSauber(mail)), ok = await pruefePasswort(passwort, k?.hash ?? BLIND);
    if (!ok || !k || this.liste.get(k.id) !== k) return { grund: 'Mailadresse oder Passwort ist falsch', falsch: true };
    if (k.gesperrt) return { grund: 'Dieses Konto ist gesperrt' };
    return { konto: k, sitzung: this.neueSitzung(k) };
  }
  // neues Passwort: alle Geräte abmelden
  async passwortSetzen(k, neu) { const f = pwFehler(neu); if (f) return f; const h = await hashePasswort(neu); k.hash = h; this.alleAbmelden(k); this.speichern(); return ''; }
  sperren(k, an) { k.gesperrt = !!an; if (an) this.alleAbmelden(k); this.speichern(); }
  loeschen(k) { this.alleAbmelden(k); this.liste.delete(k.id); this.namen.delete(schutzSchluessel(k.name)); this.mails.delete(k.mail); this.speichern(); this.geloescht(k.name); console.log(`[Konto] gelöscht: ${k.name}`); }
  fuerVerwaltung() { return [...this.liste.values()].map(k => ({ id: k.id, mail: k.mail, name: k.name, am: k.am, zuletzt: k.zuletzt, gesperrt: k.gesperrt })).sort((a, b) => a.name.localeCompare(b.name, 'de')); }
}

export const SITZUNG_KOPF = 'x-zombi3d-sitzung';
// Spieler-Schnittstelle: GET /konto, POST /konto/registrieren | anmelden | abmelden | passwort | loeschen (nur JSON, kein Cookie → keine Anfragen fremder Seiten im Namen des Spielers)
// zugang(): Zugangseinstellung; spielt(name): benutzt gerade jemand den Namen; trennen(name): laufendes Spiel beenden
export function kontoEinbinden(app, { konten, zugang, spielt = () => false, trennen = () => {} }) {
  const lesen = express.json({ limit: '4kb' }), weg = (req, res, next) => { res.set('Cache-Control', 'no-store'); req.method !== 'POST' || req.is('application/json') ? next() : res.status(415).json({ grund: 'application/json erwartet' }); };
  const ip = req => 'konto:ip:' + (herkunft(req.headers, req.socket?.remoteAddress).ip || 'ohne-ip');
  const antwort = (res, k, sitzung) => res.json({ ok: true, mail: k.mail, name: k.name, ...(sitzung ? { sitzung } : {}) });
  const nein = (res, code, grund) => res.status(code).json({ ok: false, grund });
  const wer = req => konten.sitzung(req.headers[SITZUNG_KOPF]);
  const post = (pfad, f) => app.post('/konto/' + pfad, weg, lesen, (req, res, next) => { req.body = req.body && typeof req.body === 'object' ? req.body : {}; Promise.resolve(f(req, res)).catch(next); });
  app.get('/konto', weg, (req, res) => { const k = wer(req); if (k) antwort(res, k); else res.json({ ok: false }); });
  post('registrieren', async (req, res) => {
    const b = req.body, s = [ip(req)]; if (gesperrt(s)) return nein(res, 429, ZU_VIELE);
    const z = pruefeZugang(zugang(), b.code, req.headers, req.socket?.remoteAddress); if (!z.ok) return nein(res, 403, z.grund);
    fehlversuch(s);   // jeder Versuch zählt: höchstens 5 je Minute und Adresse
    const r = await konten.registrieren(b, n => !spielt(n)); if (r.konto) antwort(res, r.konto, r.sitzung); else nein(res, 409, r.grund);
  });
  post('anmelden', async (req, res) => {
    const s = [ip(req), 'konto:mail:' + mailSauber(req.body.mail)]; if (gesperrt(s)) return nein(res, 429, ZU_VIELE);
    fehlversuch(s.slice(0, 1));   // schon vor dem Rechnen zählen (viele gleichzeitige Anfragen)
    const r = await konten.anmelden(req.body.mail, req.body.passwort); if (r.konto) return antwort(res, r.konto, r.sitzung);
    if (r.falsch) fehlversuch(s.slice(1)); nein(res, 403, r.grund);
  });
  post('abmelden', (req, res) => { konten.abmelden(req.headers[SITZUNG_KOPF]); res.json({ ok: true }); });
  // Passwort ändern und Konto löschen: nur mit dem bisherigen Passwort
  const mitPasswort = f => async (req, res) => {
    const k = wer(req), s = [ip(req)]; if (!k) return nein(res, 401, 'Die Anmeldung ist abgelaufen – bitte neu anmelden');
    if (gesperrt(s)) return nein(res, 429, ZU_VIELE); fehlversuch(s);
    if (!await pruefePasswort(req.body.passwort, k.hash)) return nein(res, 403, 'Das bisherige Passwort ist falsch');
    return f(req, res, k);
  };
  post('passwort', mitPasswort(async (req, res, k) => { const f = await konten.passwortSetzen(k, req.body.neu); if (f) nein(res, 409, f); else antwort(res, k, konten.neueSitzung(k)); }));
  post('loeschen', mitPasswort((_req, res, k) => { trennen(k.name); konten.loeschen(k); res.json({ ok: true }); }));
  app.use('/konto', (err, _req, res, _next) => nein(res, err?.status === 413 || err?.status === 400 ? err.status : 500, 'Das hat nicht geklappt'));
}

// Verwaltung (nur über Home Assistant): Liste, sperren, entsperren, Passwort setzen, löschen. → Fehlertext oder ''
export async function kontoVerwalten(konten, art, { id, passwort } = {}, trennen = () => {}) {
  const k = konten?.liste.get(String(id ?? '')); if (!k) return 'Dieses Konto gibt es nicht';
  if (art === 'sperren') { konten.sperren(k, true); trennen(k.name); return ''; }
  if (art === 'entsperren') { konten.sperren(k, false); return ''; }
  if (art === 'passwort') return konten.passwortSetzen(k, passwort);
  if (art === 'loeschen') { trennen(k.name); konten.loeschen(k); return ''; }
  return 'Unbekannter Befehl';
}
