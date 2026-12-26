// Einstieg: Express (Client + /assets) und Colyseus-Spielserver. Lokal: npm start → http://127.0.0.1:2567
import http from 'node:http';
import { PerformanceObserver } from 'node:perf_hooks';
// 0.45.1: lange Pausen der Speicherbereinigung ins Protokoll (Hänger auf dem HA-Rechner finden)
try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration > 100) console.log(`[server gc] ${Math.round(e.duration)} ms, Heap ${Math.round(process.memoryUsage().heapUsed / 1048576)} MB`); }).observe({ entryTypes: ['gc'] }); } catch { /* ohne Messung */ }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import express from 'express';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { SpielRaum } from './raum.mjs';
import { ladeWelt } from './welt.mjs';
import { standWeltVorbereiten } from './schiessstand.mjs';
import { netzTeilen } from './strassennetz.mjs';
import { istGeretsried } from '../gemeinsam/ortswelt.mjs';
import { ausliefern, STATISCH } from './statisch.mjs';
import { ladeTonpaket, tonpaketAusliefern, PAKET_DATEI } from './tonpaket.mjs';
import { EinstellungsDatei, vonOptionen, laufzeit } from './einstellungen.mjs';
import { verwaltungEinbinden, entferneFremdenIngress, verwaltungErlaubt } from './verwaltung.mjs';
import { LizenzDatei } from './lizenz.mjs';
import { aktiveFolge, katalogEintrag, weltstandDatei } from '../gemeinsam/levelkatalog.mjs';
import { frontRichtungSetzen } from '../gemeinsam/front.mjs';
import { codeNoetig, SOCKEL_KOPF } from './zugang.mjs';
import { werkstattEinbinden } from './werkstatt.mjs';
import { Bestenliste } from './bestenliste.mjs';
import { Weltstand } from './weltstand.mjs';
import { ErfahrungDatei } from './erfahrung.mjs';
import { AusbildungDatei } from './ausbildung.mjs';
import { pruefeZugang } from './zugang.mjs';
import { Konten, kontoEinbinden, SITZUNG_KOPF } from './konten.mjs';
import { spielstandDatei, spielstandSpeichern, spielstandVergessen, spielstandLoeschen, ortsstandLoeschen } from './spielstand.mjs';
import { Feldzug } from './feldzug.mjs';
import { feldzugText } from '../gemeinsam/feldzug.mjs';
import { haselLeeren } from '../gemeinsam/baeume.mjs';
import { clientfehlerEinbinden } from './clientfehler.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
export const WURZEL = path.join(hier, '..');

// Fingerabdruck der Dateien unter den Ordnern (Pfad, Größe, Änderungszeit; FNV-1a 32 Bit, base36) – gleich, solange sich keine Datei ändert (0.51.5)
export function fingerabdruck(ordner) {
  let h = 0x811c9dc5;
  const misch = s => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } };
  const gehe = (dir, vor) => {
    let l; try { l = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    l.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of l) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) gehe(p, vor + e.name + '/');
      else { try { const s = fs.statSync(p); misch(`${vor}${e.name}:${s.size}:${Math.floor(s.mtimeMs)};`); } catch { /* verschwunden */ } }
    }
  };
  ordner.forEach((o, i) => gehe(o, i + ':'));
  return h.toString(36);
}

export function leseOptionen(datei = process.env.ZOMBI3D_OPTIONS || '/data/options.json') {
  try { return JSON.parse(fs.readFileSync(datei, 'utf8')); } catch { return {}; }
}

export async function starte({
  port = Number(process.env.PORT) || 2567,
  assetDir = process.env.ASSET_DIR || path.join(WURZEL, '..', 'assets'),   // nicht im Repo: optionale Tondateien und Mixamo-Animationen anim/<held>.glb (Helden) und zombieanim/<art>.glb (Zombies) (Figuren und Modelle liegen seit 0.7.0 im Repo)
  optionen = leseOptionen(),
  leise = false,
  werkstattFrei = process.env.WERKSTATT === '1',   // true: Werkstatt auch von fremden Adressen erreichbar (nie auf einem öffentlichen Server)
  einstellungsDatei = process.env.ZOMBI3D_EINSTELLUNGEN || null,   // Add-on: /data/einstellungen.json (run.sh); ohne Datei gelten die Werte nur bis zum Neustart
  pc = process.env.ZOMBI3D_PC === '1',   // 18.12. PC-Fassung „Gefecht3D“ zum Verkauf (tools/pc_paket.mjs): nur Gefecht, keine Konten (jeder Name speichert), Verwaltung am eigenen PC
  verwaltungLokal = pc || process.env.ZOMBI3D_VERWALTUNG_LOKAL === '1',  // true: Verwaltung auch direkt von 127.0.0.1 (sonst nur über HA-Ingress)
  datenOrdner = einstellungsDatei ? path.dirname(einstellungsDatei) : null,   // P3: Bestenliste und Erfahrung liegen neben den Einstellungen (Add-on: /data, bleibt bei Updates); ohne Ordner nur im Arbeitsspeicher
  feldzug = !leise,   // 24.12. Feldzug im Krieg (server/feldzug.mjs): nach dem gewonnenen Endkampf ins nächste Gebiet; Tests schalten ihn eigens ein
  vorrat = !leise,   // 9.12. Gregor „Spiel starten dauert lange“: ein Raum liegt fertig angelegt bereit (server/raum.mjs vorrat), Beitritt ohne Raumanlage
} = {}) {
  // Einstellungen: gespeicherte Datei, sonst Vorgaben (alte Optionsnamen in `optionen` dienen Tests und Werkzeugen als Startwerte; das Add-on kennt nur noch STUN/TURN)
  const datei = new EinstellungsDatei(einstellungsDatei, vonOptionen(optionen));
  SpielRaum.pc = pc;
  const nurGefecht = w => (pc && w.spielart?.art !== 'gefecht' ? { ...w, spielart: { ...w.spielart, art: 'gefecht' } } : w);   // PC-Fassung: die Spielart bleibt Gefecht
  if (pc && datei.werte.spielart?.art !== 'gefecht') datei.aendern({ spielart: { ...datei.werte.spielart, art: 'gefecht' } });
  // Weltdaten des aktiven Levels (gemeinsam/levelkatalog.mjs): beim Start und beim Gebietswechsel im Feldzug (levelWechseln)
  let level = null;
  const weltLaden = id => {
    level = katalogEintrag(id); SpielRaum.welt = SpielRaum.standWelt = null; haselLeeren();
    frontRichtungSetzen(level.front);   // LVL2: Richtung zum Feind je Level (gemeinsam/front.mjs), vor dem Laden der Welt
    SpielRaum.welt = ladeWelt(path.join(WURZEL, 'client', level.welt));
  };
  const standLaden = () => { if (SpielRaum.einstellungen.schiessstand?.an && istGeretsried(SpielRaum.welt.meta)) { SpielRaum.standWelt = ladeWelt(path.join(WURZEL, 'client', level.welt)); standWeltVorbereiten(SpielRaum.standWelt); netzTeilen(SpielRaum.standWelt, SpielRaum.welt); } };
  weltLaden(datei.werte.level);
  SpielRaum.einstellungen = laufzeit(nurGefecht(datei.werte), optionen);
  // 11.12. Schießstand (server/schiessstand.mjs): eigene Kopie der Welt, damit Schäden dort nicht ins Spiel geraten. Kostet ~160 MB und ~5 s beim Start,
  // deshalb nur, wenn er eingeschaltet ist (Verwaltung, gilt ab dem nächsten Start); nachträglich laden würde den laufenden Server für Sekunden anhalten.
  standLaden();
  // 15.12. Benutzerkonten (server/konten.mjs): dauerhaft gespeichert werden nur Fortschritte, deren Name zu einem Konto gehört
  const ablage = n => datenOrdner && path.join(datenOrdner, n), hatKonto = n => pc || SpielRaum.konten.vergeben(n);   // PC-Fassung: jeder Name speichert
  SpielRaum.lizenz = pc ? new LizenzDatei(ablage('lizenz.txt')) : null;   // 18.12. PC-Fassung: Lizenzschlüssel (server/lizenz.mjs), ohne gültigen kein Beitritt
  SpielRaum.konten = new Konten(ablage('konten.json'), {
    uebernommen: () => { for (const d of [SpielRaum.erfahrung, SpielRaum.ausbildung]) { d.merken(); d.speichern(); } SpielRaum.bestenliste.speichern(); spielstandSpeichern(); },
    geloescht: n => { for (const d of [SpielRaum.erfahrung, SpielRaum.ausbildung, SpielRaum.bestenliste]) d.vergessen(n); spielstandVergessen(n); },
  });
  SpielRaum.bestenliste = new Bestenliste(ablage('bestenliste.json'), hatKonto);
  const weltstandLaden = () => { SpielRaum.weltstand = datenOrdner ? new Weltstand(path.join(datenOrdner, weltstandDatei(level.id))) : null; };   // ohne Datenordner (Tests, lokal) bleibt nichts zwischen den Räumen
  weltstandLaden();
  const niemandSpielt = () => [...SpielRaum.alle].every(r => r.pauseSeit || ![...(r.lauf?.values() ?? [])].some(l => !l.bot && !l.verwaist));
  SpielRaum.erfahrung = new ErfahrungDatei(ablage('erfahrung.json'), hatKonto);
  SpielRaum.ausbildung = new AusbildungDatei(ablage('ausbildung.json'), hatKonto);   // Ausbildung: bestandene Stufen je Name
  spielstandDatei(ablage('spielstaende.json'), hatKonto, () => SpielRaum.einstellungen.spielart ?? '');
  // Änderungen aus der Verwaltung: dasselbe Objekt behalten (Raum, Zombies, Behälter und Sprache lesen daraus bei jedem Zugriff) → gilt ohne Neustart
  const anwenden = w => {
    const ziel = SpielRaum.einstellungen, neu = laufzeit(nurGefecht(w), optionen), vorher = { ...ziel };
    neu.level = ziel.level;   // die geladene Welt bleibt, bis der Server neu startet
    for (const k of Object.keys(ziel)) if (!(k in neu)) delete ziel[k];
    Object.assign(ziel, neu);
    // 0.69.0 andere Spielart: alle Spielräume schließen (alle fliegen raus, die Seite lädt neu) und frisch beginnen
    for (const raum of [...SpielRaum.alle, ...SpielRaum.staende]) if (vorher.spielart !== ziel.spielart) raum.spielartWechsel(); else raum.einstellungenGeaendert(vorher);
    return ziel;
  };
  let ladeliste = null, standRaum = () => {};
  // 24.12. Feldzug: Gebiet im laufenden Server wechseln (HA und PC-Fassung ohne Neustart). Alle Räume schließen – dabei sichern sie Weltstand und Ausrüstung –, dann die neue
  // Welt laden (der Server steht so lange still, auf HA rund 10–20 s) und einen Raum bereitlegen. Die Clients warten auf /info und laden die Seite neu (client/feldzugklient.mjs).
  // neu: der Feldzug beginnt von vorn, alle starten wieder mit der Startausrüstung
  const levelWechseln = async (id, { neu = false } = {}) => {
    const ziel = katalogEintrag(id); if (!ziel || SpielRaum.weltWechsel) return false;
    const t0 = performance.now(), alle = () => [...SpielRaum.alle, ...SpielRaum.staende]; SpielRaum.weltWechsel = true;
    try {
      const t = feldzugText(id), m = { level: id, name: ziel.name, titel: t.titel, lage: t.lage }; for (const r of alle()) r.gebietVerlassen(m);
      await new Promise(r => setTimeout(r, 400));   // die Nachricht soll vor dem Trennen ankommen
      for (let i = 0; i < 5 && alle().length; i++) await Promise.all(alle().map(r => Promise.resolve(r.disconnect()).catch(() => {})));
      if (neu) spielstandLoeschen(); else ortsstandLoeschen();
      const alt = level.id;
      try { weltLaden(id); } catch (e) { weltLaden(alt); throw e; } finally { datei.aendern({ level: level.id }); }   // nicht ladbar: zurück ins alte Gebiet
      const E = SpielRaum.einstellungen, w = laufzeit(nurGefecht(datei.werte), optionen); for (const k of Object.keys(E)) if (!(k in w)) delete E[k]; Object.assign(E, w);
      standLaden(); standRaum(); weltstandLaden(); ladeliste = null;
      console.log(`[feldzug] neues Gebiet: ${ziel.name} (${Math.round(performance.now() - t0)} ms)`);
    } finally { SpielRaum.weltWechsel = false; }
    await SpielRaum.vorratAnlegen?.();
    return true;
  };
  SpielRaum.feldzug = feldzug ? new Feldzug({ datei: ablage('feldzug.json'), einst: () => SpielRaum.einstellungen, folge: () => aktiveFolge(datei.werte.levelFolge), wechseln: levelWechseln }) : null;
  const version = (fs.readFileSync(path.join(WURZEL, 'config.yaml'), 'utf8').match(/^version:\s*"?([\d.]+)/m) ?? [])[1] ?? '0';   // Version steht nur in config.yaml

  // E8: Stand für den Offline-Speicher des Clients (client/sw.js): ein neuer Stand lässt den Client alle Dateien neu prüfen (über den Tunnel ~500 Anfragen).
  // Bis 0.51.4 Version + Startzeit, also bei jedem Neustart; seit 0.51.5 Version + Fingerabdruck aller ladbaren Dateien (Pfad, Größe, Änderungszeit) → nur nach echten Änderungen.
  const stand = `${version}+${fingerabdruck([path.join(WURZEL, 'client'), path.join(WURZEL, 'gemeinsam'), assetDir])}`;
  const app = express();
  app.disable('x-powered-by');
  app.use(entferneFremdenIngress);
  clientfehlerEinbinden(app, { version });   // Fehler aus dem Browser ins Protokoll (client/fehlermelder.js)
  app.get('/vendor/colyseus.js', (_q, res) => res.sendFile(path.join(path.dirname(require.resolve('@colyseus/sdk/package.json')), 'dist/colyseus.js')));
  const dateien = (ordner, re) => { try { return fs.readdirSync(path.join(assetDir, ordner)).filter(f => re.test(f)).map(f => f.replace(/\.[^.]+$/, '')); } catch { return []; } };   // optionale Dateien (nicht im Repo): Töne, Figuren-GLB (z. B. *_lod)
  const tonpaket = ladeTonpaket(assetDir);   // PC-Fassung: alle Töne in einer Sammeldatei (server/tonpaket.mjs), sonst leer
  SpielRaum.toeneDateien = () => { let l = []; try { l = fs.readdirSync(path.join(assetDir, 'toene')).filter(f => /\.(mp3|ogg|wav)$/i.test(f)); } catch { /* kein Ordner */ } return tonpaket.size ? [...new Set([...tonpaket.keys(), ...l])] : l; };   // Töne (nicht im Repo), gemeinsam/toene.mjs
  // Ego-Fäuste (client/modelle/ego/faust.glb) liegen nicht im öffentlichen Repo (Herkunft der Arme ungeklärt): der Client lädt sie nur, wenn sie da sind (sonst 404 in der Konsole)
  const egoRepo = () => { try { return fs.readdirSync(path.join(WURZEL, 'client', 'modelle', 'ego')).filter(f => /\.glb$/i.test(f)).map(f => f.replace(/\.glb$/i, '')); } catch { return []; } };
  // 12.12. Schalter der ausführlichen Messung (client/spiel.mjs MESSEN) – nur für Claude, nicht in der Verwaltung: Datei „messung“ neben der Einstellungsdatei
  // (HA: sudo docker exec app_local_zombi3d touch /data/messung, aus mit rm; wirkt beim nächsten Laden der Spielseite, kein Neustart)
  const messungAn = () => !!einstellungsDatei && fs.existsSync(path.join(path.dirname(einstellungsDatei), 'messung'));
  // 14.12. Anfangsmusik (Verwaltung, Gruppe anfangsmusik): klassisches Skript vor client/startmusik.js, damit die Adresse schon beim ersten Laden bekannt ist; quelle „lied“ = eigenes Lied, „stream“ = Adresse aus der Verwaltung
  app.get('/anfangsmusik.js', (_q, res) => { const e = SpielRaum.einstellungen.anfangsmusik ?? {}, m = e.quelle === 'stream' ? e : { an: e.an, adresse: 'toene/geretsried.mp3', ab: 0, lied: true }; res.set('Cache-Control', 'no-store').type('application/javascript').send(`window.__anfangsmusik = ${JSON.stringify({ an: m.an !== false && !!m.adresse, adresse: m.adresse ?? '', ab: Number(m.ab) || 0, lied: !!m.lied }).replace(/</g, '\\u003c')};`); });
  app.get('/info', (req, res) => res.set('Cache-Control', 'no-store').json({ pc: !!SpielRaum.pc, ...(SpielRaum.lizenz ? { lizenz: SpielRaum.lizenz.stand?.nr ?? null } : {}), schiessstand: !!SpielRaum.standWelt, feldzug: SpielRaum.feldzug?.info() ?? null, weltNeu: !!SpielRaum.weltstand?.vorhanden && niemandSpielt(), spiel: 'Zombi3D', spielart: SpielRaum.einstellungen.spielart, startwahl: SpielRaum.einstellungen.spielart === 'gefecht' && SpielRaum.einstellungen.startwahl?.an ? { aus: SpielRaum.einstellungen.startwahl.aus ?? [] } : null, version, stand, code: codeNoetig(SpielRaum.einstellungen.zugang, req), staerken: !!SpielRaum.einstellungen.staerken, heldenAus: SpielRaum.einstellungen.heldenAus ?? [], sichtRadius: SpielRaum.einstellungen.sichtRadius, messung: messungAn(), level: { id: level.id, name: level.name, welt: level.welt, front: level.front, ...(level.schrift ? { schrift: level.schrift } : {}), ...(level.horizont ? { horizont: level.horizont } : {}), ...(level.jahr ? { jahr: level.jahr } : {}), ...(level.wind ? { wind: level.wind } : {}), ...(level.strasse ? { strasse: level.strasse } : {}), ...(level.quelle ? { quelle: level.quelle } : {}) }, zombieArten: SpielRaum.einstellungen.zombieArten, toene: dateien('toene', /\.(mp3|ogg|wav)$/i), toeneDateien: SpielRaum.toeneDateien(), figuren: dateien('figuren', /\.glb$/i), anim: dateien('anim', /\.glb$/i), zombieanim: dateien('zombieanim', /\.glb$/i), egowaffen: dateien('egowaffen', /\.glb$/i), ego: egoRepo() }));
  const raeumeAlle = () => [...SpielRaum.alle, ...SpielRaum.staende];
  const spielt = n => raeumeAlle().some(r => [...(r.lauf ?? [])].some(([sid, l]) => !l.bot && !l.verwaist && String(r.state.spieler.get(sid)?.name).toLowerCase() === n.toLowerCase()));
  const trennen = n => { for (const r of raeumeAlle()) r.namenTrennen(n, 'Dieses Konto wurde gesperrt oder gelöscht.'); };
  kontoEinbinden(app, { konten: SpielRaum.konten, zugang: () => SpielRaum.einstellungen.zugang, spielt, trennen });
  // Darf diese Anfrage (Bestenliste, Welt neu)? angemeldet, kein Code nötig oder richtiger Code im Kopf
  const zugelassen = req => { const z = SpielRaum.einstellungen.zugang; return !codeNoetig(z, req) || !!SpielRaum.konten.sitzung(req.headers[SITZUNG_KOPF]) || (!!req.headers['x-zombi3d-code'] && pruefeZugang(z, req.headers['x-zombi3d-code'], req.headers, req.socket?.remoteAddress).ok); };
  // 18.12. PC-Fassung: Lizenzschlüssel eintragen – nur am PC, auf dem das Spiel läuft (wie die Verwaltung)
  if (SpielRaum.lizenz) app.post('/lizenz', express.json({ limit: '2kb' }), (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!verwaltungErlaubt(req, true)) return void res.status(403).json({ ok: false, grund: 'Den Schlüssel bitte am PC eingeben, auf dem Gefecht3D läuft.' });
    const s = SpielRaum.lizenz.eintragen(req.body?.schluessel);
    res.status(s ? 200 : 400).json(s ? { ok: true, nr: s.nr } : { ok: false, grund: 'Der Schlüssel ist ungültig.' });
  });
  // „Welt neu beginnen“: nur wenn gerade niemand spielt (mit Zugangscode, falls verlangt); alle Räume schließen, Schäden verwerfen
  app.post('/weltneu', async (req, res) => {
    if (!zugelassen(req)) return void res.status(403).json({ ok: false, grund: 'Zugangscode fehlt oder ist falsch' });
    if (!niemandSpielt()) return void res.status(409).json({ ok: false, grund: 'Es spielt gerade jemand' });
    const raeume = [...SpielRaum.alle];
    for (const r of raeume) r.verwerfen = true;
    await Promise.all(raeume.map(r => Promise.resolve(r.disconnect()).catch(() => {})));
    SpielRaum.weltstand?.loeschen(); console.log('[welt] neu begonnen');
    res.json({ ok: true });
  });
  // E8 Ladeanzeige (client/offline.js): Größen aller Dateien, die der Client laden kann (Pfad wie in der Adresse → Bytes), damit er Prozent und Restzeit schätzen kann.
  // Ohne die Welten anderer Level, Verwaltung und Werkstatt; assets/ (Töne, Animationen) steht mit drin, zählt beim ersten Besuch aber nicht zur Gesamtmenge.
  ladeliste = null; let ladelisteT = 0;
  const groessen = (ordner, vor, aus, ohne) => { let l; try { l = fs.readdirSync(ordner, { withFileTypes: true }); } catch { return; } for (const e of l) { if (e.name.startsWith('.') || ohne?.(vor + e.name, e)) continue; const p = path.join(ordner, e.name); if (e.isDirectory()) groessen(p, vor + e.name + '/', aus, ohne); else if (e.isFile() || e.isSymbolicLink()) { try { aus[vor + e.name] = fs.statSync(p).size; } catch { /* verschwunden */ } } } };
  app.get('/ladeliste', (_q, res) => {
    if (!ladeliste || Date.now() - ladelisteT > 60000) {
      const d = {}; ladelisteT = Date.now();
      groessen(path.join(WURZEL, 'client'), '', d, (rel, e) => (e.isDirectory() ? !rel.includes('/') && /^welt/.test(rel) && rel !== level.welt.replace(/\/$/, '') : /^(verwaltung|werkstatt|sw\.js|QUELLEN|toene\/en_|texte\/)/.test(rel) || /\.(html|txt|md)$/.test(rel)));   // 0.99.39 englische Aufnahmen/Wörterbuch: nur bei Bedarf
      groessen(path.join(WURZEL, 'gemeinsam'), 'gemeinsam/', d); groessen(assetDir, 'assets/', d, rel => rel === 'assets/' + PAKET_DATEI); for (const [n, b] of tonpaket) d['assets/toene/' + n] ??= b.length;
      ladeliste = { stand, dateien: d };
    }
    res.set('Cache-Control', 'no-store').json(ladeliste);
  });
  // P3: Bestenliste für die Startseite; verlangt der Server einen Zugangscode, nur mit Code (Kopf x-zombi3d-code)
  app.get('/bestenliste', (req, res) => {
    const e = SpielRaum.einstellungen, an = !!(e.punkte?.an && e.punkte.bestenliste);
    const darf = an && zugelassen(req);
    res.set('Cache-Control', 'no-store').json({ an, liste: darf ? SpielRaum.bestenliste.oben(20) : [] });
  });
  // Assets (optionale Töne): fehlt der Ordner, antwortet der Server mit 404 und der Client nimmt seine eigenen Töne
  app.get('/credits', (_q, res) => res.type('text/plain; charset=utf-8').sendFile(path.join(WURZEL, 'CREDITS.md'), { dotfiles: 'allow' }));   // vollständige Namensnennung (Link im Spiel unten links)
  tonpaketAusliefern(app, tonpaket);
  app.use('/assets', express.static(assetDir, { ...STATISCH, fallthrough: true }));   // 0.99.16 Prüfsumme nach Inhalt (server/statisch.mjs)
  verwaltungEinbinden(app, { wurzel: WURZEL, datei, anwenden, version, lokal: verwaltungLokal, trennen });   // Einstellungsseite: nur über HA-Ingress (VOR der Dateiauslieferung)
  werkstattEinbinden(app, WURZEL, { frei: werkstattFrei });   // /werkstatt.html + Speichern: nur lokal oder WERKSTATT=1 (VOR der Dateiauslieferung)
  app.use((req, res, next) => { if (req.path === '/' || req.path.endsWith('.html')) res.setHeader('Document-Policy', 'js-profiling'); next(); });   // 0.99.161 erlaubt der Seite das Stichproben-Profil (client/spiel.mjs profil, Tablet-Fehlersuche)
  // 20.12. verteidigung.json gibt es nur in LVL2-Welten (Königsdorf): fehlt sie, „null“ statt 404 – der Client lädt sie optional (client/welt.mjs), die 404-Zeile in der Konsole ließ Browser-Tests scheitern
  app.get(/^\/welt[^/]*\/verteidigung\.json$/, (req, res, next) => (fs.existsSync(path.join(WURZEL, 'client', req.path)) ? next() : res.set('Cache-Control', 'no-store').json(null)));
  ausliefern(app, '/gemeinsam', path.join(WURZEL, 'gemeinsam'));   // Regeln/Gelände/Kollision: Client importiert dieselben Dateien wie der Server
  ausliefern(app, '/', path.join(WURZEL, 'client'));

  const httpServer = http.createServer(app);
  const spielServer = new Server({
    transport: new WebSocketTransport({ server: httpServer, maxPayload: 32 * 1024 }),
    greet: false,
    logger: leise ? { info() {}, warn() {}, error: console.error, debug() {}, trace() {} } : undefined,
  });
  spielServer.define('zombi3d', SpielRaum);
  standRaum = () => { if (SpielRaum.standWelt) spielServer.define('schiessstand', SpielRaum, { stand: true }); else matchMaker.removeRoomType('schiessstand'); };   // 11.12. alle Spieler teilen sich einen Stand (joinOrCreate)
  standRaum();
  await spielServer.listen(port);
  // 9.12. Vorratsraum: gibt es keinen Raum, wird einer angelegt (beim Start und nachdem der letzte geschlossen wurde); er rechnet nicht, bis jemand beitritt.
  // Nie neben einem laufenden Raum: joinOrCreate würde Spieler sonst auf zwei Räume verteilen.
  SpielRaum.vorratAnlegen = vorrat ? async () => {
    if (SpielRaum.alle.size || SpielRaum.vorratLaeuft || SpielRaum.weltWechsel || matchMaker.state === matchMaker.MatchMakerState.SHUTTING_DOWN) return;   // nicht beim Herunterfahren
    SpielRaum.vorratLaeuft = true;
    try { await matchMaker.createRoom('zombi3d', { vorrat: true }); } catch (e) { console.error('[vorrat]', e?.message ?? e); } finally { SpielRaum.vorratLaeuft = false; }
  } : null;
  await SpielRaum.vorratAnlegen?.();
  // Auch die Beitritts-Anfragen (Colyseus hängt eigene Handler an) sehen den Kopf X-Ingress-Path nur vom Supervisor
  const handler = httpServer.listeners('request');
  httpServer.removeAllListeners('request');
  httpServer.on('request', (req, res) => { entferneFremdenIngress(req); req.headers[SOCKEL_KOPF] = req.socket?.remoteAddress ?? ''; for (const h of handler) h.call(httpServer, req, res); });
  spielServer.einstellungen = datei; spielServer.einstellungenAnwenden = teil => anwenden(datei.aendern(teil));   // für Tests und Werkzeuge
  if (!leise) console.log(`Zombi3D ${version} läuft auf Port ${port} (Assets: ${assetDir})`);
  return spielServer;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.on('unhandledRejection', e => console.error('Unbehandelter Fehler:', e?.message ?? e));
  await starte();
}
