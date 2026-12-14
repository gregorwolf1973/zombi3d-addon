// Quizfragen: Leser für die DokuWiki-Seite krisenvorsorge:spielfragen und die Quelle der Fragen.
// Aus dem 2D-Vorbild übernommen (zombies-addon/zombies/server/raetsel.mjs und fragenquelle.mjs, hier nur Deutsch):
// zuerst die Wiki-Seite (das Add-on bindet /share ein: /share/dokuwiki/data/pages/krisenvorsorge/spielfragen.txt, oder Umgebungsvariable ZOMBI3D_FRAGEN),
// sonst die mitgelieferte Kopie server/spielfragen.txt. Die Datei wird höchstens alle 60 s neu gelesen – Änderungen im Wiki gelten ohne Neustart.
// Seitenformat: DokuWiki-Tabelle, eine Zeile je Frage: | Thema | Frage | Richtig | Falsch 1 | Falsch 2 | [[seite mit der Erklärung]] | Bereich | Stufe |
// 12.12. Ausbildung 3a: Spalten nach der Kopfzeile; Bereich (z. B. „Erste Hilfe“) und Stufe (1–4) sind freiwillig und dienen dem Lehrsaal (server/lehrsaal.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const STANDARD_SPALTEN = ['thema', 'frage', 'richtig', 'falsch1', 'falsch2', 'seite'];

function entferneFormatierung(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\/\/(.*?)\/\//g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/''(.*?)''/g, '$1')
    .trim();
}

function parseSeite(zelle) {
  const m = zelle.match(/\[\[\s*([^|\]#]+)/);
  return m ? m[1].trim() : '';
}

function berechneId(frage) {
  return 'f' + createHash('sha1').update(frage).digest('hex').substring(0, 8);
}

// Zeile an Trennzeichen zerlegen, aber nicht innerhalb von [[...]]
function zerlege(zeile, trenner) {
  const zellen = [];
  let tiefe = 0, aktuell = '';
  for (let i = 0; i < zeile.length; i++) {
    if (zeile.startsWith('[[', i)) { tiefe++; aktuell += '[['; i++; continue; }
    if (zeile.startsWith(']]', i) && tiefe > 0) { tiefe--; aktuell += ']]'; i++; continue; }
    const c = zeile[i];
    if ((c === '|' || c === '^') && tiefe === 0) { zellen.push(aktuell); aktuell = ''; continue; }
    aktuell += c;
  }
  zellen.push(aktuell);
  // erstes Element ist der Teil vor dem führenden Trenner, letztes der nach dem schließenden
  zellen.shift();
  if (zellen.length && zellen[zellen.length - 1].trim() === '') zellen.pop();
  return zellen.map(z => z.trim());
}

function validiereFrage(f) {
  if (!f.frage || !f.richtig || !f.falsch[0] || !f.falsch[1]) return 'Frage, richtige oder falsche Antwort fehlt';
  if (f.falsch.includes(f.richtig)) return 'Richtige Antwort steht auch bei den falschen';
  if (f.frage.length > 200) return 'Frage zu lang (höchstens 200 Zeichen)';
  if ([f.richtig, ...f.falsch].some(a => a.length > 80)) return 'Antwort zu lang (höchstens 80 Zeichen)';
  return null;
}

export function leseSpielfragen(text) {
  const zeilen = String(text ?? '').split(/\r?\n/);
  const fragen = [], fehler = [];
  const ids = new Set();
  let spalten = STANDARD_SPALTEN;

  for (let i = 0; i < zeilen.length; i++) {
    const zeile = zeilen[i].trim();
    if (zeile.startsWith('^')) {
      const kopf = zerlege(zeile).map(s => s.toLowerCase().replace(/\s+/g, ''));
      spalten = STANDARD_SPALTEN.every(s => kopf.includes(s)) ? kopf : STANDARD_SPALTEN;
      continue;
    }
    if (!zeile.startsWith('|')) continue;
    const zellen = zerlege(zeile);
    const wert = name => zellen[spalten.indexOf(name)] ?? '';
    const f = {
      thema: entferneFormatierung(wert('thema')),
      frage: entferneFormatierung(wert('frage')),
      richtig: entferneFormatierung(wert('richtig')),
      falsch: [entferneFormatierung(wert('falsch1')), entferneFormatierung(wert('falsch2'))],
      seite: parseSeite(wert('seite')),
    };
    { const b = entferneFormatierung(wert('bereich')), st = Math.max(0, Math.min(4, Math.round(Number(wert('stufe'))) || 0)); if (b) f.bereich = b; if (st) f.stufe = st; }   // nur wenn angegeben
    const grund = validiereFrage(f);
    if (grund) { fehler.push({ zeile: i + 1, grund }); continue; }
    f.id = berechneId(f.frage);
    if (ids.has(f.id)) { fehler.push({ zeile: i + 1, grund: 'doppelt' }); continue; }
    ids.add(f.id);
    fragen.push({ id: f.id, ...f });
  }
  return { fragen, fehler };
}

export function mischeAntworten(frage, zufall = Math.random) {
  const antworten = [frage.richtig, ...frage.falsch];
  for (let i = antworten.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [antworten[i], antworten[j]] = [antworten[j], antworten[i]];
  }
  return { antworten, richtigIndex: antworten.indexOf(frage.richtig) };
}

export function waehleFrage(fragen, schonGestellt = new Set(), zufall = Math.random) {
  if (!fragen?.length) return null;
  const offen = fragen.filter(f => !schonGestellt.has(f.id));
  const auswahl = offen.length ? offen : fragen;
  return auswahl[Math.floor(zufall() * auswahl.length)];
}

// ---------- Quelle ----------
const hier = path.dirname(fileURLToPath(import.meta.url));
export const WIKI_SEITE = 'krisenvorsorge:spielfragen';
const WIKI_DATEI = '/share/dokuwiki/data/pages/krisenvorsorge/spielfragen.txt';
const quelle = { datei: process.env.ZOMBI3D_FRAGEN || WIKI_DATEI, mitgeliefert: path.join(hier, 'spielfragen.txt') };
const leer = () => ({ zeit: 0, mtime: 0, datei: '', fragen: [] });
let cache = leer();

// Testhilfe: Quelle umstellen (mitgeliefert === null: ohne mitgelieferte Kopie; undefined: sie bleibt)
export function setzeFragenquelle(datei, mitgeliefert) {
  quelle.datei = datei; if (mitgeliefert !== undefined) quelle.mitgeliefert = mitgeliefert;
  cache = leer();
}

export function holeFragen() {
  const c = cache;
  if (Date.now() - c.zeit < 60000 && c.fragen.length) return c.fragen;
  c.zeit = Date.now();
  for (const datei of [quelle.datei, quelle.mitgeliefert].filter(Boolean)) {
    try {
      const mtime = fs.statSync(datei).mtimeMs;
      if (datei === c.datei && mtime === c.mtime) return c.fragen;
      const { fragen, fehler } = leseSpielfragen(fs.readFileSync(datei, 'utf8'));
      if (!fragen.length) continue;
      if (fehler.length) console.warn(`Spielfragen ${datei}: ${fehler.length} Zeilen übersprungen`, fehler.slice(0, 5));
      cache = { zeit: Date.now(), mtime, datei, fragen };
      return fragen;
    } catch { /* nächste Quelle */ }
  }
  return c.fragen;
}

// Für die Verwaltung: wie viele Fragen es gibt und woher sie kommen
export function fragenLage() {
  const n = holeFragen().length;
  return { anzahl: n, quelle: !n ? 'keine' : cache.datei === quelle.mitgeliefert ? 'mitgeliefert' : 'wiki', seite: WIKI_SEITE };
}
