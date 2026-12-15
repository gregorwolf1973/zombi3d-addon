// Punkte im Client (P3): Punktestand und Stufe oben (antippen oder Taste P), Fenster mit drei Reitern (Fähigkeiten zum Aufleveln, Übersicht des laufenden
// Spiels, Bestenliste), Tabelle im Abschlussbild, eigenes Bestenlisten-Fenster für Startseite und Menü. Stand vom Server ('punkte', server/punkte.mjs; 'ef', server/erfahrung.mjs).
import { sitzungKopf } from './konto.mjs';
import { FAEHIGKEITEN, MAX_STUFE, HELD_STUFEN, wirkungText } from '../gemeinsam/faehigkeiten.mjs';
import { darfSteigen } from '../gemeinsam/erfahrung.mjs';
import { krieg, wort } from './spielart.mjs';

const $ = id => document.getElementById(id);
const el = (tag, eig = {}, ...k) => { const e = Object.assign(document.createElement(tag), eig); e.append(...k); return e; };
export const KOPF = [['⭐', 'Punkte'], ['🧟', 'Zombies erledigt'], ['✅', 'Aufgaben'], ['⛑️', 'Wiederbelebt'], ['🪵', 'Bretter verbaut'], ['🔍', 'Funde'], ['🚌', 'Evakuiert'], ['⏱', 'Überlebt']];
export const dauer = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Zeilen [[Name, Punkte, Zombies, Aufgaben, Belebt, Bretter, Funde, Evakuiert, Sekunden, Bot]] → Tabelle
// 0.69.0 im Krieg gibt es keine Bretter; aus „Zombies erledigt“ wird „Gegner ausgeschaltet“. 0.99.81: Aufträge zählen (server/aufgaben.mjs fertig), „Evakuiert“ = Sieg im Endkampf
const KRIEG_KOPF = { 1: ['🎯', 'Gegner ausgeschaltet'], 2: ['✅', 'Aufträge'], 6: ['🎖️', 'Sieg'] };
const kriegKopf = (k, i) => KRIEG_KOPF[i] ?? k;
export const spalten = () => KOPF.map((k, i) => ({ k: krieg() ? kriegKopf(k, i) : k, i })).filter(s => !krieg() || s.i !== 4);
export function punkteTabelle(liste, ich = '') {
  const sp = spalten(), kopf = el('tr', {}, el('th', { textContent: 'Name' }), ...sp.map(({ k: [z, t] }) => el('th', { textContent: z, title: t })));
  const zeilen = (liste ?? []).map(z => el('tr', { className: z[0] === ich ? 'ich' : z[9] ? 'bot' : '' }, el('td', { textContent: z[0] }), ...sp.map(({ i }) => el('td', { textContent: i === 7 ? dauer(z[i + 1]) : z[i + 1] }))));
  return el('div', {}, el('table', { className: 'punktetabelle' }, el('thead', {}, kopf), el('tbody', {}, ...zeilen)), el('p', { className: 'legende', textContent: sp.map(({ k: [z, t] }) => `${z} ${t}`).join(' · ') }));
}
export async function bestenlisteHolen(code = '') {
  try { const r = await fetch('bestenliste', { cache: 'no-store', headers: { ...sitzungKopf(), ...(code ? { 'x-zombi3d-code': code } : {}) } }); return r.ok ? await r.json() : { an: false, liste: [] }; } catch { return { an: false, liste: [] }; }
}
export const besteZeilen = liste => liste.map((e, i) => el('li', {}, el('span', { textContent: `${i + 1}. ${e.name}` }), el('b', { textContent: e.punkte })));

// Eigenes Fenster mit der Bestenliste (0.30.1): von der Startseite und aus dem Menü, liegt darüber; Schließen mit Knopf, Esc oder Tipp daneben.
// Die Knöpfe (`knoepfe`) erscheinen nur, wenn die Verwaltung die Bestenliste eingeschaltet hat.
export class BestenFenster {
  constructor({ knoepfe = [], code = () => '', ich = () => '' }) {
    Object.assign(this, { knoepfe, code, ich }); this.fenster = $('bestenfenster');
    for (const k of knoepfe) k.onclick = () => this.oeffnen(k);
    $('besten-zu').onclick = () => this.schliessen();
    this.fenster.onclick = e => { if (e.target === this.fenster) this.schliessen(); };
    addEventListener('keydown', e => { if (this.offen && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.schliessen(); } }, true);
    this.laden();
  }
  get offen() { return !this.fenster.hidden; }
  async laden() {
    const b = await bestenlisteHolen(this.code()), ich = this.ich();
    for (const k of this.knoepfe) k.hidden = !b.an;
    const zeilen = besteZeilen(b.liste); b.liste.forEach((e, i) => { if (e.name === ich) zeilen[i].className = 'ich'; });
    this.fenster.querySelector('ol').replaceChildren(...(zeilen.length ? zeilen : [el('li', { textContent: 'Noch keine Einträge.' })]));
    return b;
  }
  oeffnen(von = null) { this.von = von; this.fenster.hidden = false; $('besten-zu').focus({ preventScroll: true }); return this.laden(); }
  schliessen() { if (!this.offen) return; this.fenster.hidden = true; this.von?.focus({ preventScroll: true }); this.von?.blur(); }
}

export class PunkteKlient {
  constructor({ netz, beiAuf = () => {}, beiZu = () => {}, code = () => '' }) {
    Object.assign(this, { netz, beiAuf, beiZu, code }); this.stand = { an: false, liste: [] }; this.ef = { an: false }; this.seite = 'spiel';
    this.knopf = $('punktestand'); this.fenster = $('punkte');
    this.reiter = [...this.fenster.querySelectorAll('.reiter button')];
    for (const r of this.reiter) r.onclick = () => this.zeigen(r.dataset.seite);
    this.knopf.onclick = () => this.umschalten(true);
    $('punkte-zu').onclick = () => this.umschalten(false);
    netz.ereignis.punkte = m => this.setzen(m);
    netz.ereignis.ef = m => { this.ef = m; this.anzeigen(); if (this.offen) this.zeichnen(); };
    addEventListener('keydown', e => { if (this.offen && !e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); e.stopImmediatePropagation(); this.umschalten(false); } }, true);
  }
  get offen() { return !this.fenster.hidden; }
  get ichSpieler() { return this.netz.raum?.state?.spieler?.get(this.netz.id) ?? null; }
  get ich() { return this.ichSpieler?.name ?? ''; }
  get meine() { return this.stand.liste.find(z => z[0] === this.ich)?.[1] ?? 0; }
  setzen(m) { this.stand = m ?? this.stand; this.anzeigen(); if (this.offen && this.seite === 'spiel') this.zeichnen(); }
  anzeigen() {
    const e = this.ef; this.knopf.hidden = !this.stand.an && !e.an;
    const text = [this.stand.an ? `⭐ ${this.meine}` : '', e.an ? `Stufe ${e.level}${e.frei ? ` +${e.frei}` : ''}` : ''].filter(Boolean).join(' · ');
    if (this.knopf.textContent !== text) this.knopf.textContent = text;
    this.knopf.classList.toggle('frei', !!(e.an && e.frei));
  }
  umschalten(an = !this.offen) {
    if (an === this.offen) return;
    this.fenster.hidden = !an;
    if (!an) return this.beiZu();
    this.beiAuf(); this.besteLaden();
    this.zeigen(this.ef.an && this.ef.frei ? 'stufe' : this.stand.an ? 'spiel' : 'stufe');
  }
  zeigen(seite) {
    this.seite = seite;
    const da = { stufe: this.ef.an, spiel: this.stand.an, besten: this.beste !== false };
    for (const r of this.reiter) { r.hidden = !da[r.dataset.seite]; r.setAttribute('aria-selected', String(r.dataset.seite === seite)); }
    for (const k of ['stufe', 'spiel', 'besten']) $('punkte-' + k).hidden = k !== seite;
    this.zeichnen();
  }
  zeichnen() {
    if (this.seite === 'spiel') $('punkte-spiel').replaceChildren(punkteTabelle(this.stand.liste, this.ich));
    if (this.seite === 'stufe') this.stufeZeichnen();
  }
  // Fähigkeiten: Stufe, Erfahrungsbalken, je Fähigkeit Punkte (Grundstärke des Helden + verteilte) und ein großer Plus-Knopf
  stufeZeichnen() {
    const e = this.ef, held = this.ichSpieler?.figur, kasten = $('punkte-stufe'); if (!e.an) return kasten.replaceChildren();
    const balken = el('div', { className: 'xp' }, el('i')); balken.firstChild.style.width = (e.bis ? Math.round(100 * e.im / e.bis) : 100) + '%';
    const neu = el('button', { type: 'button', className: 'ef-neu', textContent: 'Neu verteilen', disabled: !Object.values(e.plus).some(Boolean), onclick: () => this.netz.senden2('efNeu') });
    const kopf = el('div', { className: 'ef-kopf' }, el('b', { textContent: `Stufe ${e.level}` }), balken, el('span', { textContent: e.bis ? `${e.im}/${e.bis} Erfahrung` : 'Höchste Stufe' }),
      el('span', { className: 'ef-frei', textContent: e.frei ? `${e.frei} ${e.frei === 1 ? 'Punkt' : 'Punkte'} frei` : e.gesamt >= e.max ? 'Alle Punkte vergeben' : 'Kein Punkt frei' }), neu);
    const zeilen = FAEHIGKEITEN.map(f => {
      const grund = HELD_STUFEN[held]?.[f.id] ?? 0, plus = e.plus[f.id] ?? 0, st = { s: { [f.id]: Math.min(MAX_STUFE, grund + plus) } };
      const punkte = el('span', { className: 'ef-punkte', title: `Stufe ${st.s[f.id]} von ${MAX_STUFE}` }, ...Array.from({ length: MAX_STUFE }, (_, i) => el('i', { className: i < grund ? 'grund' : i < grund + plus ? 'plus' : '' })));
      const knopf = el('button', { type: 'button', className: 'ef-plus', textContent: '+', disabled: !e.frei || !darfSteigen(held, e.plus, f.id), onclick: () => this.netz.senden2('efPlus', f.id) });
      knopf.setAttribute('aria-label', `${f.name} erhöhen`); knopf.dataset.id = f.id;
      return el('div', { className: 'ef-zeile', title: wort(f.text) }, el('span', { className: 'ef-sym', textContent: f.symbol }), el('span', { className: 'ef-name' }, el('b', { textContent: f.name }), el('small', { textContent: wort(wirkungText(f.id, st) || f.text) })), punkte, knopf);
    });
    kasten.replaceChildren(kopf, el('div', { className: 'ef-liste' }, ...zeilen));
  }
  async besteLaden() {
    const b = await bestenlisteHolen(this.code()); this.beste = b.an;
    $('punkte-besten').querySelector('ol').replaceChildren(...(b.liste.length ? besteZeilen(b.liste) : [el('li', { textContent: 'Noch keine Einträge.' })]));
    this.reiter.find(r => r.dataset.seite === 'besten').hidden = !b.an;
  }
}
