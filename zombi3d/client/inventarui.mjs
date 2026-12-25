// Oberfläche für M3: Inventar (Taste I oder Tab: Raster mit Stapeln, Tragegrenze, Ausrüstung, Benutzen/Ausrüsten/Ablegen), Fundfenster (Durchsuchergebnis:
// Einzelnehmen oder „Alles nehmen“, was nicht passt, bleibt im Behälter) und Fortschrittsbalken für Aktionen (Durchsuchen, Aufheben, Heilen).
// Alles Anzeige: Entscheidungen trifft der Server (Nachrichten 'benutze', 'ausruesten', 'abruesten', 'ablege', 'nimm', 'nimmAlles').
// Bedienung (Bedienungs-Umbau, weniger Klicks): Fundfenster – E/Leertaste/Enter/F = alles nehmen, Zifferntaste oder Klick auf die Zeile = diesen Fund (ganzer Stapel; Umschalt-/Rechtsklick = 1 Stück),
// das Fenster schließt sich selbst, wenn nichts mehr zu nehmen ist (ein leerer Behälter öffnet gar keins); Option „Funde automatisch nehmen“ = ein Tastendruck für alles.
// Ausnahme Waffenkiste: Sie öffnet immer (hineinlegen) und wird nie automatisch geleert. Inventar – Klick wählt,
// Doppelklick/Doppeltipp, Enter, Leertaste oder E = Hauptaktion (benutzen/anlegen/ausrüsten), Rechtsklick/Entf = 1 Stück ablegen (Umschalt = Stapel), 1–8 wählt den Platz, Heilen schließt das Fenster.
import { GEGENSTAENDE, BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { iconHtml } from './ding_icons.mjs';
import { tasteVon } from './tastenbelegung.mjs';

const $ = id => document.getElementById(id);
const AKTION_TEXT = { treppenhaus: 'Durchs Treppenhaus …', leiter: 'Steige …', durchsuchen: 'Durchsuche …', aufheben: 'Hebe auf …', heilen: 'Heile …', barrikade: 'Nagle ein Brett an …', klettern: 'Klettere hinüber …', funk: 'Funke um Hilfe …', befreien: 'Befreie Kameraden …', ladung: 'Bringe Sprengladung an …' };
const ABBRUCH_TEXT = { durchsuchen: 'Durchsuchen abgebrochen', aufheben: 'Aufheben abgebrochen', heilen: 'Heilen abgebrochen', barrikade: 'Bauen abgebrochen', klettern: 'Klettern abgebrochen', funk: 'Funkruf abgebrochen', befreien: 'Befreien abgebrochen', ladung: 'Sprengladung nicht angebracht' };

export const DOPPEL_MS = 400;   // zwei Tipps auf denselben Platz innerhalb dieser Zeit = Doppelklick (auch am Finger)
// Beschriftung der Hauptaktion eines Gegenstandstyps ('' = keine)
export const hauptText = (typ, lampe = false) => ({ heil: 'Benutzen', trinken: 'Trinken', essen: 'Essen', tasche: 'Anlegen', licht: lampe ? 'Ausschalten' : 'Einschalten', waffe: 'Ausrüsten', nahkampf: 'Ausrüsten', aufsatz: 'Anbringen', weste: 'Anziehen', helm: 'Aufsetzen', funk: 'Anlegen' })[typ] ?? '';   // 0.99.20 helm: der Knopf fehlte (Gregor: Gefechtshelm ließ sich nicht aufsetzen)
// Was „Alles nehmen“ nach dem Eintreffen eines Fundstands tun soll: 'zu' (nichts zu nehmen: schließen), 'zeigen' (Rest anzeigen), 'warten' (automatisches Nehmen läuft noch).
// inhalt = was der Spieler nehmen kann. kiste (Waffenkiste): Das Öffnen zeigt sie immer – auch leer oder mit Unnehmbarem, damit man etwas hineinlegen kann –, nie automatisch leeren.
export function fundEntscheidung({ inhalt, offen, auto, wartet, kiste = false }) {
  if (kiste && !offen && !wartet) return 'zeigen';
  if (!inhalt.length) return 'zu';
  if (wartet) return 'warten';
  if (auto && !offen) return 'nimmAlles';
  return 'zeigen';
}

// Erklärung für Funde, die liegen bleiben (Nachricht `fund`: nicht = [Art, …])
export const bleibtText = arten => `${arten.map(a => GEGENSTAENDE[a]?.name ?? a).join(', ')} bleibt liegen – du hast schon eines`;

export class InventarUi {
  constructor(netz, einst = {}) {
    this.netz = netz; this.einst = einst; this.inv = { p: [], max: 8, r: 0 }; this.wk = null; this.auswahl = -1; this.fundDaten = null; this.aktionT = null; this.lampe = false; this.beiZu = () => {}; this.letzterTipp = { i: -1, t: 0 }; this.autoSid = null; this.wartetId = null; this.beiStand = () => {};
    const e = netz.ereignis;
    e.inv = m => { this.inv = m; if (this.auswahl >= m.p.length) this.auswahl = -1; if (this.offen) this.zeichnen(); this.autoMelden(); };
    e.fund = m => this.fundEmpfangen(m);
    e.aktion = ([art, dauer, wache]) => { this.aktionT = { art, dauer, t0: performance.now() }; $('aktion').hidden = false; $('aktion-text').textContent = AKTION_TEXT[art] ?? art; if (art === 'heilen' && this.offen && !wache) { this.schliessen(); this.beiZu(); } };   // wache: Verband der Wache, das Fenster bleibt offen
    e.aktionEnde = ([art, ok]) => { this.aktionT = null; $('aktion').hidden = true; if (!ok) this.netz.ereignis.meldung(ABBRUCH_TEXT[art] ?? ''); };
    $('inv-zu').onclick = () => this.schliessen(); $('fund-zu').onclick = () => this.fundSchliessen(); $('fund-alles').onclick = () => this.alleNehmen(); $('fund-legen').onclick = () => this.umschalten();
    addEventListener('keydown', ev => this.taste(ev), true);   // Aufnahme-Phase: vor den Spieltasten (E, 1–3 …), solange ein Fenster offen ist
  }
  get offen() { return !$('inventar').hidden; }
  get fundOffen() { return !$('fund').hidden; }
  get fensterOffen() { return this.offen || this.fundOffen || !!this.boden?.offen; }
  // Bei offener Waffenkiste bleibt ihr Stand erhalten (fundDaten), das Inventar bietet dann „In Kiste legen“
  umschalten() { if (this.offen) this.schliessen(); else { if (this.fundDaten?.art === 'safekiste') $('fund').hidden = true; else this.fundSchliessen(); $('inventar').hidden = false; this.zeichnen(); } }
  kisteOffen() { return this.fundDaten?.art === 'safekiste' ? this.fundDaten : null; }
  schliessen() { $('inventar').hidden = true; }
  fundSchliessen() { $('fund').hidden = true; if (this.boden?.offen) { $('boden').hidden = true; this.boden.zugEnde(); } this.fundDaten = null; clearTimeout(this.wartetT); this.wartetId = null; }
  // Option „Munition und Verbände automatisch aufnehmen“ dem Server melden (nach dem Verbinden und bei jeder Änderung)
  autoMelden() { const sid = this.netz.id ?? null; const w = !!this.einst.autoNehmen; if (this.autoSid === sid + ':' + w) return; this.autoSid = sid + ':' + w; this.netz.senden2('autoNehmen', w); }

  // Fundfenster
  fundEmpfangen(m) {
    this.beiStand(m);
    if (m.s) { this.fundDaten = m; if (this.fundOffen) this.fundZeigen(); if (this.offen) this.zeichnen(); return; }   // stiller Stand (nach „In Kiste legen“): Fenster nicht umschalten
    const offen = this.fundOffen && this.fundDaten?.id === m.id, wartet = this.wartetId === m.id, name = (BEHAELTER_ARTEN[m.art]?.name ?? m.name).replace(' durchsuchen', '');
    this.fundDaten = m;
    const rest = this.nehmbar(m);   // ein zweites Funkgerät bleibt für den Mitspieler liegen, das hält das Fenster (außer an der Waffenkiste) nicht offen
    const was = fundEntscheidung({ inhalt: rest, offen, auto: !!this.einst.fundAuto, wartet, kiste: m.art === 'safekiste' });
    if (was === 'zu') { const hat = offen || wartet; this.fundSchliessen(); if (hat) this.beiZu(); const bleibt = m.inhalt.length ? bleibtText(m.nicht ?? []) : ''; this.netz.ereignis.meldung(hat ? `${name}: alles genommen${bleibt && ` – ${bleibt}`}` : `${name}: ${bleibt || 'leer'}`); return; }   // nichts zu nehmen: kein Fenster, kein Klick
    if (was === 'nimmAlles') { this.wartetId = m.id; this.netz.senden2('nimmAlles', m.id); this.wartetT = setTimeout(() => { if (this.wartetId === m.id) { this.wartetId = null; if (this.fundDaten) this.fundZeigen(); } }, 700); return; }
    if (was === 'warten') return;   // der Server schickt nach jedem genommenen Stück den Stand; zuletzt entscheidet der Zeitgeber oder ein leerer Stand
    this.fundZeigen();
  }
  fundZeigen() {
    const f = this.fundDaten; if (!f) return;
    this.schliessen(); $('fund').hidden = false;
    $('fund-titel').textContent = (BEHAELTER_ARTEN[f.art]?.name ?? f.name).replace(' durchsuchen', '') + ' – Fund';
    $('fund-liste').innerHTML = f.inhalt.map((e, i) => { const bleibt = f.nicht?.includes(e[0]); return `<button type="button" class="fundzeile${bleibt ? ' bleibt' : ''}" data-i="${i}"${bleibt ? ' aria-disabled="true"' : ''}>${iconHtml(e[0])}<span>${GEGENSTAENDE[e[0]]?.name ?? e[0]}${e[1] > 1 ? ' × ' + e[1] : ''}</span>${i < 9 && !bleibt ? `<kbd>${i + 1}</kbd>` : ''}<em>${bleibt ? 'du hast schon eines' : 'Nehmen'}</em></button>`; }).join('') || '<p class="hinweis">Die Kiste ist leer.</p>';
    $('fund-liste').querySelectorAll('button').forEach(b => { b.onclick = ev => this.nimm(Number(b.dataset.i), ev.shiftKey); b.oncontextmenu = ev => { ev.preventDefault(); this.nimm(Number(b.dataset.i), true); }; });
    $('fund-alles').hidden = !this.nehmbar(f).length; $('fund-legen').hidden = f.art !== 'safekiste';
  }
  nehmbar(m) { return m.inhalt.filter(e => !m.nicht?.includes(e[0])); }
  nimm(i, eins = false) { const f = this.fundDaten, e = f?.inhalt[i]; if (!e) return; if (f.nicht?.includes(e[0])) { this.netz.ereignis.meldung(bleibtText([e[0]])); return; } this.netz.senden2('nimm', eins && e[1] > 1 ? [f.id, i, e[0], 1] : [f.id, i, e[0]]); }
  // In die Waffenkiste legen (Platz i des Inventars, alle = ganzer Stapel)
  inKiste(i, alle) { const k = this.kisteOffen(), p = this.inv.p[i]; if (k && p) this.netz.senden2('lege', [k.id, i, alle ? p[1] : 1]); }
  alleNehmen() {   // nichts zu nehmen (leere Waffenkiste, nur noch Unnehmbares): die Taste schließt das Fenster
    const f = this.fundDaten; if (!f) return;
    if (this.nehmbar(f).length) this.netz.senden2('nimmAlles', f.id); else { this.fundSchliessen(); this.beiZu(); }
  }

  // Tasten bei offenem Fenster; verbraucht, was es behandelt (Esc und I regelt spiel.mjs)
  taste(ev) {
    if (ev.repeat || ev.ctrlKey || ev.altKey || ev.metaKey || ev.target?.tagName === 'INPUT') return;
    const c = ev.code, eigene = () => { ev.preventDefault(); ev.stopImmediatePropagation(); }, ziffer = /^Digit[1-9]$/.test(c) ? Number(c.slice(5)) - 1 : -1;
    if (this.fundOffen) {
      if (c === tasteVon('aufheben') || c === 'Space' || c === 'Enter' || c === 'KeyF') { eigene(); this.alleNehmen(); }
      else if (ziffer >= 0) { eigene(); this.nimm(ziffer, ev.shiftKey); }
    } else if (this.offen) {
      const p = this.inv.p[this.auswahl];
      if (c === 'Enter' || c === 'Space' || c === tasteVon('aufheben')) { eigene(); if (p) this.haupt(this.auswahl); }
      else if (c === 'KeyK' && this.kisteOffen()) { eigene(); if (p) this.inKiste(this.auswahl, ev.shiftKey); }
      else if (c === 'Delete' || c === 'Backspace' || c === 'KeyQ') { eigene(); if (p) this.ablegen(this.auswahl, ev.shiftKey); }
      else if (ziffer >= 0 && ziffer < this.inv.max) { eigene(); this.auswahl = ziffer < this.inv.p.length ? ziffer : -1; this.zeichnen(); }
    }
  }

  // Inventar
  haupt(i) { if (this.inv.p[i]) this.netz.senden2('benutze', i); }   // der Server sagt bei Gegenständen ohne Funktion, was Sache ist
  ablegen(i, alle) { const p = this.inv.p[i]; if (p) this.netz.senden2('ablege', [i, alle ? p[1] : 1]); }
  platzGeklickt(i) {
    const t = performance.now(), doppel = this.letzterTipp.i === i && t - this.letzterTipp.t < DOPPEL_MS; this.letzterTipp = { i, t: doppel ? 0 : t };
    this.auswahl = i; if (doppel) this.haupt(i); this.zeichnen();
  }
  zeichnen() {
    const g = $('inv-raster'), p = this.inv.p; let h = '';
    for (let i = 0; i < this.inv.max; i++) {
      const e = p[i];
      const fk = GEGENSTAENDE[e?.[0]]?.typ === 'funk' ? (this.inv.fk === e[0] ? ' funkan' : ' funkaus') : '';   // 0.99.147 angelegtes Funkgerät hervorheben, das andere blass
      h += e ? `<button class="slot${i === this.auswahl ? ' sel' : ''}${fk}" data-i="${i}" title="${GEGENSTAENDE[e[0]].name}${fk === ' funkan' ? ' (angelegt)' : fk ? ' (ruht)' : ''}">${iconHtml(e[0], 58)}${e[1] > 1 ? `<b>${e[1]}</b>` : ''}${e[2] !== undefined ? `<small>${e[2]}</small>` : ''}</button>` : '<span class="slot leer"></span>';
    }
    g.innerHTML = h; g.querySelectorAll('button.slot').forEach(b => { const i = Number(b.dataset.i); b.onclick = () => this.platzGeklickt(i); b.oncontextmenu = ev => { ev.preventDefault(); this.ablegen(i, ev.shiftKey); }; });
    $('inv-titel').textContent = `Inventar · Plätze ${p.length}/${this.inv.max}${this.inv.r ? ' (Rucksack)' : ''}`;
    const e = p[this.auswahl], aktionen = $('inv-aktionen');
    if (!e) { aktionen.innerHTML = `<span class="hinweis">Antippen = wählen · Doppelklick = benutzen · Rechtsklick = ablegen${this.kisteOffen() ? ' · K = in die Kiste legen' : ''}</span>`; }
    else {
      const g2 = GEGENSTAENDE[e[0]], tx = hauptText(g2.typ, this.lampe);
      aktionen.innerHTML = `${iconHtml(e[0], 36)}<b>${g2.name}${e[1] > 1 ? ' × ' + e[1] : ''}</b>${tx ? `<button id="a-benutze">${tx} <kbd>Enter</kbd></button>` : ''}${g2.typ === 'waffe' && e[0] !== 'pistole' ? '<button id="a-platz1">auf 1</button><button id="a-platz2">auf 2</button>' : ''}<button id="a-ablege">Ablegen${e[1] > 1 ? ' (1)' : ''} <kbd>Entf</kbd></button>${e[1] > 1 ? '<button id="a-ablege-alle">Alle ablegen</button>' : ''}${this.kisteOffen() ? `<button id="a-kiste">In Kiste legen <kbd>K</kbd></button>${e[1] > 1 ? '<button id="a-kiste-alle">Stapel in Kiste</button>' : ''}` : ''}`;
      if (this.kisteOffen()) { $('a-kiste').onclick = ev => this.inKiste(this.auswahl, ev.shiftKey); if (e[1] > 1) $('a-kiste-alle').onclick = () => this.inKiste(this.auswahl, true); }
      if ($('a-platz1')) { $('a-platz1').onclick = () => this.netz.senden2('ausruesten', [this.auswahl, 0]); $('a-platz2').onclick = () => this.netz.senden2('ausruesten', [this.auswahl, 1]); }   // 12.12. Gregor: Wunschplatz wählen
      if (tx) $('a-benutze').onclick = () => this.netz.senden2('benutze', this.auswahl);
      $('a-ablege').onclick = () => this.ablegen(this.auswahl, false); if (e[1] > 1) $('a-ablege-alle').onclick = () => this.ablegen(this.auswahl, true);
    }
    const w = this.wk?.inv ?? { p: [null, null] }, nk = w.nk ?? null, name = a => (a ? (WAFFEN[a[0]]?.name ?? a[0]) + (a[1] !== undefined ? ` (${a[1]})` : '') : '–');
    const zeile = (k, t, z, an, bild) => `<div class="ausr">${k} ${bild ? iconHtml(bild, 34) : '<i class="ding"></i>'} <span>${t}</span>${an ? `<button data-z="${z}">ablegen</button>` : ''}</div>`;
    $('inv-ausr').innerHTML = zeile('1', name(w.p[0]), 0, w.p[0], w.p[0]?.[0]) + zeile('2', name(w.p[1]), 1, w.p[1], w.p[1]?.[0]) + zeile('3', nk ? GEGENSTAENDE[nk].name : 'Faust', 2, nk, nk ?? 'faust') + zeile('', w.dp ? 'Schalldämpfer auf der Pistole' : 'kein Schalldämpfer', 3, w.dp, w.dp ? 'schalldaempfer' : null) + zeile('', w.we ? `${GEGENSTAENDE[w.we[0]].name} (${w.we[1]})` : 'keine Weste', 4, w.we, w.we?.[0]) + zeile('', w.he ? `${GEGENSTAENDE[w.he[0]].name} (${w.he[1]})` : 'kein Helm', 5, w.he, w.he?.[0]) + `<div class="ausr">L ${iconHtml('taschenlampe', 34)} <span>Taschenlampe ${this.lampe ? 'an' : 'aus'}</span></div>`;
    $('inv-ausr').querySelectorAll('button[data-z]').forEach(b => { b.onclick = () => this.netz.senden2('abruesten', Number(b.dataset.z)); });
  }

  // Schnellheilen (Taste H): bestes Heilmittel ohne Inventarfenster – erst Verband, dann Medikit
  schnellHeilen() {
    const sp = this.inv.p.findIndex(p => p[0] === 'spritze');   // Ansteckung (Paket D): leicht verletzt, aber infiziert → die Spritze zuerst
    if (sp >= 0 && this.netz.ich?.infekt > 0 && (this.netz.ich.lp ?? 0) >= 60) { this.netz.senden2('benutze', sp); return true; }
    const i = this.inv.p.findIndex(p => p[0] === 'verband'), j = this.inv.p.findIndex(p => p[0] === 'medikit'), k = i >= 0 ? i : j;
    if (k < 0) { this.netz.ereignis.meldung('Kein Verband dabei'); return false; }
    this.netz.senden2('benutze', k); return true;
  }

  // jedes Bild: Balken, Fenster schließen, wenn man sich vom Behälter entfernt
  aktualisieren(v, behaelter) {
    this.boden?.aktualisieren(v);
    const lampe = !!(this.netz.ich?.flags & 4);   // Taschenlampe an? (Serverstand) → Beschriftung „Ein-/Ausschalten“
    if (lampe !== this.lampe) { this.lampe = lampe; if (this.offen) this.zeichnen(); }
    if (this.aktionT) { const a = this.aktionT; $('aktion-fuell').style.width = Math.min(100, (performance.now() - a.t0) / (a.dauer * 10)) + '%'; }
    if (this.fundDaten && !this.netz.gefuehrt) { const b = behaelter.liste.find(q => q.id === this.fundDaten.id); if (!b || Math.hypot(b.x - v.x, b.z - v.z) > BEHAELTER_ARTEN[b.art].reichweite + 2) { const zeigt = this.fundOffen; this.fundSchliessen(); if (zeigt) this.beiZu(); } }
  }
}
