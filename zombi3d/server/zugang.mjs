// Zugangscode für den Spielbeitritt (Vorbild 2D: zombies-addon, server/raum.mjs onAuth + /info). Gedacht für den Betrieb hinter einem Cloudflare-Tunnel.
// Gespeichert wird nur ein scrypt-Hash (Verwaltung → Reiter „Zugang“); leer = kein Code nötig. Geprüft wird beim Beitritt (SpielRaum.onAuth), nicht bei Dateiabrufen.
// Fehlversuche: höchstens 5 je Minute je IP (bei Cloudflare die echte Besucher-IP aus CF-Connecting-IP). Der Code selbst wird nie ausgegeben oder protokolliert.
import net from 'node:net';
import { pruefe, hashGueltig, gesperrt, fehlversuch } from './superuser.mjs';

export const CODE_MAX = 40;
const PROXY_KOEPFE = ['cf-connecting-ip', 'cf-ray', 'x-forwarded-for', 'x-real-ip', 'forwarded', 'x-client-ip'];

// Kopf lesen: Fetch-Headers (Colyseus-Kontext) oder Node-Objekt (Express)
const kopf = (h, name) => { const v = typeof h?.get === 'function' ? h.get(name) : h?.[name]; return v == null ? undefined : String(Array.isArray(v) ? v[0] : v); };
const erster = v => String(v ?? '').split(',')[0].trim();

export function istPrivat(ip) {
  let a = String(ip ?? '').trim().toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(a)) { const [x, y] = a.split('.').map(Number); return x === 10 || x === 127 || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 169 && y === 254); }
  if (net.isIPv6(a)) return a === '::1' || /^f[cd]/.test(a) || /^fe[89ab]/.test(a);
  return false;
}

// Herkunft einer Anfrage: { ip, heimnetz, ingress }. heimnetz nur, wenn kein Proxy/Tunnel davor sitzt (keine CF-/Forwarded-Köpfe) und die Adresse privat ist.
// Die Beitritts-Anfrage von Colyseus kennt die Socket-Adresse nicht; server/index.mjs schreibt sie (immer überschrieben, nie vom Client) in den Kopf SOCKEL_KOPF.
export const SOCKEL_KOPF = 'x-z3d-sockel';
export function herkunft(headers, socketIp = '') {
  socketIp = kopf(headers, SOCKEL_KOPF) ?? socketIp;
  const cf = erster(kopf(headers, 'cf-connecting-ip'));
  const proxy = PROXY_KOEPFE.some(k => kopf(headers, k) !== undefined);
  const ip = cf || erster(kopf(headers, 'x-real-ip')) || erster(kopf(headers, 'x-forwarded-for')) || String(socketIp ?? '');
  return { ip, heimnetz: !proxy && istPrivat(socketIp), ingress: !!kopf(headers, 'x-ingress-path') };
}

// Prüfung beim Beitritt. cfg = { hash, heimnetzFrei }. Rückgabe { ok } oder { ok:false, grund } (Grund enthält das Wort „Zugangscode“, daran erkennt der Client die Meldung)
export function pruefeZugang(cfg, code, headers, socketIp) {
  if (!hashGueltig(cfg?.hash)) return { ok: true };
  const h = herkunft(headers, socketIp);
  if (h.ingress || (cfg.heimnetzFrei && h.heimnetz)) return { ok: true };
  const schluessel = ['zugang:ip:' + (h.ip || 'ohne-ip')];
  if (gesperrt(schluessel)) return { ok: false, grund: 'Zu viele Fehlversuche beim Zugangscode – bitte eine Minute warten' };
  const c = typeof code === 'string' ? code.trim().slice(0, CODE_MAX) : '';
  if (!c) return { ok: false, grund: 'Zugangscode erforderlich' };
  if (pruefe(c, cfg.hash)) return { ok: true };
  fehlversuch(schluessel);
  return { ok: false, grund: 'Falscher Zugangscode' };
}

// Braucht der Besucher einen Code? (für /info; Express-Anfrage)
export function codeNoetig(cfg, req) {
  if (!hashGueltig(cfg?.hash)) return false;
  const h = herkunft(req.headers, req.socket?.remoteAddress);
  return !(h.ingress || (cfg.heimnetzFrei && h.heimnetz));
}
