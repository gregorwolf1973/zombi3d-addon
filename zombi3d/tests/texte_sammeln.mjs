// 0.99.39 Englische Fassung: sammelt alle deutschen Texte aus dem Quellcode (Zeichenketten und Vorlagen in client/server/gemeinsam, Text in den HTML-Seiten)
// als Schlüssel des Wörterbuchs client/texte/en.json. In Vorlagen wird jedes ${…} zu {} (client/uebersetzung.mjs setzt dort zur Laufzeit beliebigen Text ein).
// Aufruf: node tests/texte_sammeln.mjs [--fehlend] → JSON-Liste der Schlüssel (mit --fehlend nur die, die en.json noch nicht kennt)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Dateien ohne sichtbaren Text oder nur für Entwickler (Werkstatt: Figurenwerkstatt, nur deutsch)
const AUSLASSEN = /(^|\/)(lib|node_modules|tests|welt|modelle|toene|grafik|daten)\/|werkstatt|krimwand\.mjs$|client\/gefechtsbild\.mjs$|transportfunk\.mjs$|quizfragen\.mjs$|gemeinsam\/geplauder\.mjs$/;   // 19.12. Geplauder: gesprochene Sätze (de und en stehen beide in der Datei), nie angezeigt; 26.12. gefechtsbild.mjs: nur Shader und Rechnung

// Zeichenketten eines JS-Quelltexts: [{ s, vorlage }] (Vorlagen mit {} statt ${…}; innere Vorlagen kommen einzeln dazu)
export function zeichenketten(q) {
  const aus = []; let i = 0, letzt = '';   // letzt: letztes bedeutsames Zeichen (Regex oder Division?)
  const vorlage = () => {   // i steht hinter dem Backtick
    let s = '';
    while (i < q.length && q[i] !== '`') {
      if (q[i] === '\\') { s += q[i + 1] === 'n' ? '\n' : q[i + 1]; i += 2; continue; }
      if (q[i] === '$' && q[i + 1] === '{') { i += 2; ausdruck(); s += '{}'; continue; }
      s += q[i++];
    }
    i++; aus.push({ s, vorlage: true, vor: vor() });
  };
  let anfang = 0; const vor = () => q.slice(Math.max(0, anfang - 24), anfang);
  const kette = z => { let s = ''; while (i < q.length && q[i] !== z) { if (q[i] === '\\') { const c = q[i + 1]; s += c === 'n' ? '\n' : c === 'u' ? String.fromCharCode(parseInt(q.slice(i + 2, i + 6), 16)) : c; i += c === 'u' ? 6 : 2; continue; } if (q[i] === '\n') break; s += q[i++]; } i++; aus.push({ s, vor: vor() }); };
  const ausdruck = () => { let tiefe = 1; while (i < q.length && tiefe > 0) { if (schritt('}')) tiefe--; else if (q[i - 1] === '{') tiefe++; } };
  // ein Token weiter; true, wenn es das Zeichen ende war (für ${…})
  function schritt(ende) {
    const c = q[i];
    if (c === '/' && q[i + 1] === '/') { while (i < q.length && q[i] !== '\n') i++; return false; }
    if (c === '/' && q[i + 1] === '*') { i = q.indexOf('*/', i + 2); i = i < 0 ? q.length : i + 2; return false; }
    if (c === '\'' || c === '"') { anfang = i; i++; kette(c); letzt = 'a'; return false; }
    if (c === '`') { anfang = i; i++; vorlage(); letzt = 'a'; return false; }
    if (c === '/') {   // Regex, wenn davor kein Wert steht
      if (!/[\w)\]$]/.test(letzt)) { i++; let k = false; while (i < q.length && (q[i] !== '/' || k)) { if (q[i] === '\\') i++; else if (q[i] === '[') k = true; else if (q[i] === ']') k = false; else if (q[i] === '\n') break; i++; } i++; while (/[a-z]/.test(q[i] ?? '')) i++; letzt = 'a'; return false; }
    }
    i++; if (!/\s/.test(c)) letzt = c;
    if (/[\w$]/.test(c)) { while (/[\w$]/.test(q[i] ?? '')) i++; const w = q.slice(i - 30, i).match(/[\w$]+$/)?.[0]; if (['return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'throw', 'else', 'do', 'yield', 'await'].includes(w)) letzt = '('; }
    return c === ende;
  }
  while (i < q.length) schritt(null);
  return aus;
}

// sieht die Zeichenkette nach sichtbarem deutschem Text aus? (keine Bezeichner, Pfade, CSS, Shader, Ereignisnamen)
export function istText(s, vor = '') {
  if (/(textContent|innerText|title|placeholder)\s*[:=]\s*$/.test(vor) && /^[a-zäöüß][a-zäöüß -]{2,}$/.test(s.trim())) return true;   // Anzeigetext aus einem kleinen Wort („fehlt“)
  const t = s.replace(/\{\}/g, ' ').replace(/<[^>]*>/g, ' ').trim();
  if (/[;{]\s*$|^[\w-]+:\S|[a-z-]+:\s*[^;]+;|^\[|\/$|^\S*\|\S*$|^\S+\(\S*\)$|^[a-z]+\/[a-z0-9_]+$|^\d+ (italic )?(\d+|\{\})px /.test(s.trim())) return false;   // CSS, Selektoren, Pfade, Knochen-/Clipnamen
  if (t.length < 2 || !/[A-Za-zÄÖÜäöüß]{2}/.test(t)) return false;
  if (/^(#|\.|\/|https?:|data:|rgba?\(|hsla?\(|[a-z-]+:\s|@)/.test(t) || /\.(glb|png|webp|jpe?g|wav|mp3|ogg|json|bin|mjs|js|css|html|ktx2|hdr)\b/.test(t)) return false;
  if (/^\[[\w ]+\]|^(Content-|Cache-|Access-Control|X-)|::|^node:/.test(t)) return false;   // Protokollzeilen, HTTP-Kopfzeilen
  if (/\b(messe|marke)\($/.test(vor)) return false;   // Abschnitte der Taktmessung (server/raum.mjs), nur im Protokoll
  if (/gl_|vec[234]|instanceMatrix|uniform |varying |#include|void main|smoothstep\(|float |\bvUv\b|precision /.test(t)) return false;
  if (/^[\w$.-]+$/.test(t)) return /^[A-ZÄÖÜ][a-zäöüß]+(-[A-ZÄÖÜa-zäöüß]+)?$/.test(t) || /[äöüßÄÖÜ]/.test(t);   // ein Wort: nur Großgeschriebenes oder mit Umlaut (Nomen, Knopftexte)
  if (/^[\w$.-]+( [\w$.-]+)*$/.test(t) && !/[A-ZÄÖÜ]/.test(t) && !/[äöüß]/.test(t) && !/ (und|oder|der|die|das|ein|eine|nicht|mit|zum|zur|im|am|ist|nur|noch|von)\b/.test(t)) return false;   // Klassenlisten u. ä.
  if (/^[^a-zäöüß]*$/.test(t) && !/[ÄÖÜ]/.test(t) && t.length < 5) return false;   // Kürzel
  return true;
}

// Text aus HTML: Textknoten und title/placeholder/aria-label (Skripte und Stile ausgenommen)
export function htmlTexte(h) {
  h = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ' ');
  const aus = [];
  for (const m of h.matchAll(/>([^<>]+)</g)) { const s = m[1].replace(/\s+/g, ' ').trim(); if (s) aus.push(s); }
  for (const m of h.matchAll(/\b(?:title|placeholder|aria-label|value)="([^"]+)"/g)) aus.push(m[1]);
  return aus;
}

export function dateien() {
  const L = [];
  for (const d of ['client', 'server', 'gemeinsam']) for (const f of fs.readdirSync(path.join(WURZEL, d), { recursive: true })) {
    const p = path.join(d, f); if (AUSLASSEN.test(p) || !/\.(mjs|html)$/.test(p)) continue; L.push(p);
  }
  return L.sort();
}

// alle Schlüssel: Map Text → [Dateien]
export function sammeln() {
  const M = new Map(), neu = (s, f) => { if (!M.has(s)) M.set(s, new Set()); M.get(s).add(f); };
  const add = (s, f, vor = '') => {
    s = s.replace(/[ \t]+/g, ' ');
    if (/<\/?[a-z][^>]*>/i.test(s) && !/gl_|vec[234]|uniform |varying |#include|void main|float |discard/.test(s)) for (const t of s.split(/<[^>]*>/)) { const x = t.trim(); if (x && (istText(x) || /^[a-zäöüß]{3,}$/.test(x))) neu(x, f); }   // Stücke zwischen Tags (innerHTML: Textknoten einzeln)
    if (istText(s, vor)) neu(s, f);
  };
  for (const f of dateien()) {
    const q = fs.readFileSync(path.join(WURZEL, f), 'utf8');
    if (f.endsWith('.html')) { for (const s of htmlTexte(q)) add(s, f); for (const m of q.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) for (const z of zeichenketten(m[1])) add(z.s, f, z.vor); }
    else for (const z of zeichenketten(q)) add(z.s, f, z.vor);
  }
  return M;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const M = sammeln(); let k = [...M.keys()];
  if (process.argv.includes('--fehlend')) { const en = JSON.parse(fs.readFileSync(path.join(WURZEL, 'client/texte/en.json'), 'utf8')); k = k.filter(s => !(s in en)); }
  if (process.argv.includes('--mit-datei')) console.log(JSON.stringify(Object.fromEntries(k.map(s => [s, [...M.get(s)]])), null, 1));
  else console.log(JSON.stringify(k, null, 1));
}
