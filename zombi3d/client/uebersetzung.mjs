// 0.99.39 Englische Fassung (Gregor 8.12.): Der Code bleibt deutsch; angezeigt wird in der Sprache des Spielers. Wörterbuch client/texte/<sprache>.json:
// Schlüssel = deutscher Text, wie er im Quelltext steht (tests/texte_sammeln.mjs sammelt sie), {} = beliebiger eingesetzter Text (in Vorlagen ${…}).
// Englisch darf die Reihenfolge ändern: {0}, {1} … statt {}. Eingesetzte Teile werden ihrerseits übersetzt (Namen von Dingen, Zielen …).
// Übersetzt wird an der Quelle: textContent, innerHTML, innerText, title, placeholder, append/prepend mit Text, Text auf Leinwänden; dazu ein MutationObserver für den Rest
// (statisches HTML, Textknoten). Meldungen des Servers kommen deutsch an und werden genauso übersetzt – so spielen deutsche und englische Spieler zusammen.
// Elemente mit data-roh (Chat der Spieler, Spielernamen) bleiben, wie sie sind.
export const SPRACHEN = ['de', 'en'];
const SPEICHER = 'zombi3d.sprache';

export function spracheWahl() {
  try { const u = new URLSearchParams(location.search).get('lang'); if (SPRACHEN.includes(u)) return u; } catch { /* kein location (Tests) */ }
  try { const s = localStorage.getItem(SPEICHER); if (SPRACHEN.includes(s)) return s; } catch { /* privates Fenster */ }
  return /^de\b/i.test(globalThis.navigator?.language ?? 'de') ? 'de' : 'en';
}
export const sprache = spracheWahl();
export const englisch = sprache === 'en';
export function spracheMerken(s) { try { localStorage.setItem(SPEICHER, s); } catch { /* privates Fenster */ } }

// ── Wörterbuch ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const norm = s => s.replace(/[ \t]+/g, ' ');
export class Woerterbuch {
  constructor(eintraege = {}) {
    this.genau = new Map(); this.muster = []; this.merk = new Map();
    for (const [de, en] of Object.entries(eintraege)) {
      if (typeof en !== 'string' || !en) continue;
      const k = norm(de);
      if (!k.includes('{}')) {
        this.genau.set(k, en);
        // Bruchstücke für Verkettungen ('Belohnung: ' + text, name + ' abgegeben'): als Vorlage mit Platzhalter am offenen Ende
        if (/[ :(–-]$/.test(k) && k.trim().length > 2) this.vorlage(k + '{}', en + '{}');
        if (/^[ )–-]/.test(k) && k.trim().length > 2) this.vorlage('{}' + k, '{}' + en);
        if (/^ .* $/.test(k) && k.trim().length > 2) this.vorlage('{}' + k + '{}', '{}' + en + '{}');   // ' oder ' zwischen zwei Teilen
      } else this.vorlage(k, en);
    }
    this.muster.sort((a, b) => b.fest - a.fest);   // genauere Vorlagen zuerst
  }
  vorlage(k, en) {
    const teile = k.split('{}'), fest = teile.join('').replace(/[^A-Za-zÄÖÜäöüß]/g, '').length;
    if (fest < 3) return;   // „{}: {}“ u. ä. passt auf alles
    const re = new RegExp('^' + teile.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)') + '$');
    this.muster.push({ re, vorn: teile[0], hinten: teile[teile.length - 1], mitte: teile.slice(1, -1).filter(Boolean), en, fest });
  }
  // deutscher Text → übersetzt (unbekannt: unverändert)
  t(s, tiefe = 0) {
    if (typeof s !== 'string' || !s || tiefe > 4) return s;
    const m = this.merk.get(s); if (m !== undefined) return m;
    const kern = s.trim(); let aus = s;
    if (kern && /[A-Za-zÄÖÜäöüß]/.test(kern)) {
      const r = this.kern(norm(kern), tiefe);
      if (r !== null) { const i = s.indexOf(kern); aus = s.slice(0, i) + r + s.slice(i + kern.length); }
    }
    if (this.merk.size > 20000) this.merk.clear();
    this.merk.set(s, aus); return aus;
  }
  kern(s, tiefe) {
    const g = this.genau.get(s); if (g !== undefined) return g;
    // starke Trenner zuerst (sonst schluckt eine Vorlage die ganze Zeile: „BW: … │ N: …“)
    const stark = this.teilen(s, ['\n', ' │ ', ' | '], tiefe); if (stark !== null) return stark;
    if (s.length > 800) return null;   // lange HTML-Blöcke: Stück für Stück (innerHTML → textknoten), kein Rückverfolgen der Regex über Kilobytes
    for (const p of this.muster) {
      if (!s.startsWith(p.vorn) || !s.endsWith(p.hinten)) continue;
      let i = p.vorn.length; if (!p.mitte.every(m => (i = s.indexOf(m, i)) >= 0 && (i += m.length))) continue;   // feste Teile in Reihenfolge vorhanden?
      const m = p.re.exec(s); if (!m) continue;
      const teil = m.slice(1).map(x => this.t(x, tiefe + 1)); let n = 0;
      return p.en.replace(/\{(\d*)\}/g, (_, i) => teil[i === '' ? n++ : +i] ?? '');
    }
    // zusammengesetzte Zeilen: an Trennern teilen und die Stücke einzeln übersetzen
    const r = this.teilen(s, [' · ', ' – ', '. ', ': ', ', '], tiefe); if (r !== null) return r;
    // Zahl oder Taste davor, Zähler dahinter: „1 Pistole“, „Pistole (15)“, „Granate × 3“
    let m = /^([\d/.,:+×x−-]+|[A-Z]) (.+)$/.exec(s); if (m) { const u = this.t(m[2], tiefe + 1); if (u !== m[2]) return m[1] + ' ' + u; }
    m = /^(.+?)( \([\d/., ]+\)| × \d+)$/.exec(s); if (m) { const u = this.t(m[1], tiefe + 1); if (u !== m[1]) return u + m[2]; }
    return null;
  }
  teilen(s, trenner, tiefe) {
    for (const tr of trenner) {
      if (!s.includes(tr)) continue;
      const st = s.split(tr), u = st.map(x => this.t(x, tiefe + 1));
      if (u.some((x, i) => x !== st[i])) return u.join(tr);
    }
    return null;
  }
}

let W = null;
export const t = s => (W ? W.t(s) : s);
export const woerterbuch = () => W;

// Wörterbuch laden und die Seite übersetzen lassen (nur, wenn nicht Deutsch). basis: Pfad zu client/ (Verwaltung: anders)
export async function uebersetzungStarten(basis = '') {
  if (!englisch || typeof document === 'undefined') return false;
  document.documentElement.lang = sprache;
  try { const r = await fetch(`${basis}texte/${sprache}.json`, { cache: 'no-cache' }); if (!r.ok) return false; W = new Woerterbuch(await r.json()); } catch { return false; }
  einhaken(); return true;
}

// ── DOM ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ROH = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const roh = el => !el || ROH.has(el.nodeName) || !!el.closest?.('[data-roh]') || el.isContentEditable;
const englischAus = new WeakMap();   // Textknoten → Text, den wir selbst gesetzt haben

function einhaken() {
  const D = (proto, name) => Object.getOwnPropertyDescriptor(proto, name);
  const tc = D(Node.prototype, 'textContent');
  Object.defineProperty(Node.prototype, 'textContent', {
    configurable: true, get() { return tc.get.call(this); },
    set(v) {
      if (this.nodeType !== 1 || roh(this) || typeof v !== 'string') { tc.set.call(this, v); return; }
      const e = W.t(v);
      if (this.childNodes.length === 1 && this.firstChild.nodeType === 3 && this.firstChild.data === e) return;   // unverändert: nichts anfassen (Anzeigen setzen jeden Takt)
      tc.set.call(this, e); if (this.firstChild) englischAus.set(this.firstChild, e);
    },
  });
  const it = D(HTMLElement.prototype, 'innerText');
  Object.defineProperty(HTMLElement.prototype, 'innerText', { configurable: true, get() { return it.get.call(this); }, set(v) { it.set.call(this, roh(this) || typeof v !== 'string' ? v : W.t(v)); } });
  const ih = D(Element.prototype, 'innerHTML');
  Object.defineProperty(Element.prototype, 'innerHTML', {
    configurable: true, get() { return ih.get.call(this); },
    set(v) {
      if (roh(this) || typeof v !== 'string') { ih.set.call(this, v); return; }
      const e = W.t(v); ih.set.call(this, e); if (e === v) textknoten(this);   // als Ganzes unbekannt: Stück für Stück
    },
  });
  for (const [proto, name] of [[HTMLElement.prototype, 'title'], [HTMLInputElement.prototype, 'placeholder'], [HTMLTextAreaElement.prototype, 'placeholder']]) {
    const d = D(proto, name); Object.defineProperty(proto, name, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, W.t(v)); } });
  }
  for (const f of ['append', 'prepend']) {
    const alt = Element.prototype[f];
    Element.prototype[f] = function (...k) { return alt.apply(this, roh(this) ? k : k.map(x => (typeof x === 'string' ? W.t(x) : x))); };
  }
  const sa = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) { return sa.call(this, n, (n === 'title' || n === 'placeholder' || n === 'aria-label') && typeof v === 'string' ? W.t(v) : v); };
  // Text auf Leinwänden (Sprechblasen, Karte, Namensschilder, Sperrschilder): auch measureText, damit Breiten zum Text passen
  const C = globalThis.CanvasRenderingContext2D?.prototype;
  if (C) for (const f of ['fillText', 'strokeText', 'measureText']) { const alt = C[f]; C[f] = function (text, ...r) { return alt.call(this, typeof text === 'string' ? W.t(text) : text, ...r); }; }
  const bestaetigen = globalThis.confirm, hinweis = globalThis.alert, frage = globalThis.prompt;
  globalThis.confirm = s => bestaetigen(W.t(s)); globalThis.alert = s => hinweis(W.t(s)); globalThis.prompt = (s, v) => frage(W.t(s), v);
  document.title = W.t(document.title);
  textknoten(document.body);
  new MutationObserver(liste => {
    for (const m of liste) {
      if (m.type === 'characterData') knoten(m.target);
      else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName), e = W.t(v); if (e !== v) sa.call(m.target, m.attributeName, e); }
      else for (const n of m.addedNodes) if (n.nodeType === 3) knoten(n); else if (n.nodeType === 1) textknoten(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
}
function knoten(n) {
  if (englischAus.get(n) === n.data || roh(n.parentElement)) return;
  const e = W.t(n.data); englischAus.set(n, e); if (e !== n.data) n.data = e;
}
function textknoten(el) {
  if (roh(el)) return;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) knoten(n);
  for (const e of el.querySelectorAll?.('[title],[placeholder],[aria-label]') ?? []) for (const a of ['title', 'placeholder', 'aria-label']) { const v = e.getAttribute(a); if (v) { const x = W.t(v); if (x !== v) e.setAttribute(a, x); } }
  if (el.nodeName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) el.value = W.t(el.value);
}

// Tonaufnahmen mit Sprache (Funk, Rufe): englische Fassung client/toene/en_<datei> (gemeinsam/toene.mjs EN_DATEIEN)
// 0.99.150 Gregor 11.12.: fremd = die Gegenseite spricht – sie nimmt immer die NICHT gewählte Sprache (man hört am Klang, wer „Handgranate!“ ruft)
export const spracheDatei = (d, fremd = false) => ((englisch !== !!fremd) && /^(funk|stimme)_/.test(d) ? 'en_' + d : d);
