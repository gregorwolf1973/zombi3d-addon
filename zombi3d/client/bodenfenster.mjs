// Bodenfenster: Liegen ≥ 2 Gegenstände in Reichweite, öffnet E dieses Fenster (links Boden, rechts eigenes Inventar).
// Klick/Antippen: Boden → Inventar = aufheben, Inventar → Boden = ablegen (ganzer Stapel); Umschalt/Rechtsklick = 1 Stück. 0.99.24: kein Ziehen mehr (Gregor).
// Nur Anzeige und Bedienung: aufgehoben/abgelegt wird über die vorhandenen Nachrichten 'aufheben' (id) und 'ablege' [Platz, Menge]; der Server prüft Reichweite und Platz.
// Aufheben dauert eine Aktion je Gegenstand (server/m3.mjs): mehrere werden hier hintereinander geschickt (Warteschlange).
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { iconHtml } from './ding_icons.mjs';
import { tasteVon } from './tastenbelegung.mjs';

const $ = id => document.getElementById(id);
const name = id => GEGENSTAENDE[id]?.name ?? id;

export class BodenFenster {
  constructor({ ui, netz, behaelter }) {
    this.ui = ui; this.netz = netz; this.behaelter = behaelter; this.warte = []; this.gesendet = null; this.zug = null; this.sig = ''; this.start = null; this.letztAblegen = 0;
    $('boden-alles').onclick = () => this.alleNehmen(); $('boden-zu').onclick = () => this.schliessen();
    // 0.99.24 Gregor: „Drag & Drop wieder löschen, es ist unbrauchbar. Klick nimmt oder legt ab.“ Klick = ganz hinüber, Rechtsklick/Umschalt = 1 Stück
    for (const id of ['boden-liste', 'boden-inv']) { const el = $(id); el.addEventListener('click', ev => { const z = ev.target.closest?.('[data-art]'); if (z) this.bewegen(z, ev.shiftKey); }); el.addEventListener('contextmenu', ev => { const z = ev.target.closest?.('[data-art]'); if (z) { ev.preventDefault(); this.bewegen(z, true); } }); }
    addEventListener('keydown', ev => { if (!this.offen || ev.repeat || ev.ctrlKey || ev.altKey || ev.metaKey) return; if (ev.code === tasteVon('aufheben') && ev !== this.ausloeser) { ev.preventDefault(); ev.stopImmediatePropagation(); this.schliessen(); } }, true);
  }
  get offen() { return !$('boden').hidden; }
  // Bodengegenstände in Reichweite, nächster zuerst
  liste(v) { return this.behaelter.bodenListe(v.x, v.z, v.ebene ?? 0); }
  oeffnen(v) {
    this.ui.schliessen(); this.ui.fundSchliessen(); this.start = { x: v.x, z: v.z }; this.ausloeser = window.event;   // die E-Taste, die öffnet, darf nicht gleich wieder schließen (die Spieltaste läuft vor unserem Handler)
     this.warte = []; this.gesendet = null; this.sig = '';
    $('boden').hidden = false; this.zeichnen(this.liste(v)); document.exitPointerLock?.();
  }
  schliessen() { if (!this.offen) return; this.zugEnde(); this.warte = []; $('boden').hidden = true; this.ui.beiZu(); }
  // „Alles nehmen“: alle Bodengegenstände in die Warteschlange
  alleNehmen() {   // 19.12. Gregor: ein Griff für alles (Server 'aufhebenAlle'), nicht 0,7 s je Stück
    const l = this.liste(this.netz.vor); if (!l.length) return this.schliessen();
    if (this.ui.aktionT) { for (const b of l) this.aufheben(b.id); return; }
    this.warte = []; this.netz.senden2('aufhebenAlle', l.map(b => b.id)); this.gesendet = { id: -1, t: performance.now() };
  }
  aufheben(id) { if (!this.warte.includes(id) && this.gesendet?.id !== id) this.warte.push(id); }
  ablegen(i, alle) { const p = this.ui.inv.p[i]; if (p) { this.letztAblegen = performance.now(); this.netz.senden2('ablege', [i, alle ? p[1] : 1]); } }
  // Klick/Tipp ohne Ziehen oder Ziehen auf die andere Seite
  bewegen(el, eins = false) {
    if (el.dataset.art === 'boden') this.aufheben(Number(el.dataset.id));
    else this.ablegen(Number(el.dataset.i), !eins);
  }
  zugEnde() {}

  zeichnen(l) {
    const inv = this.ui.inv;
    $('boden-liste').innerHTML = l.map(b => `<div class="fundzeile bodenzeile" data-art="boden" data-id="${b.id}">${iconHtml(b.item, 44)}<span>${name(b.item)}${b.n > 1 ? ' × ' + b.n : ''}</span><em>→ Inventar</em></div>`).join('') || '<p class="hinweis">Nichts in Reichweite. Inventar-Gegenstände hierher ziehen = ablegen.</p>';
    let h = ''; for (let i = 0; i < inv.max; i++) { const e = inv.p[i]; h += e ? `<div class="slot" data-art="inv" data-i="${i}" title="${name(e[0])}">${iconHtml(e[0], 58)}${e[1] > 1 ? `<b>${e[1]}</b>` : ''}</div>` : '<span class="slot leer"></span>'; }
    $('boden-inv').innerHTML = h; $('boden-inv-titel').textContent = `Inventar · Plätze ${inv.p.length}/${inv.max}`;
    $('boden-alles').hidden = !l.length;
  }
  // jedes Bild: Anzeige erneuern, Warteschlange abarbeiten, bei Wegbewegen oder leerem Boden schließen
  aktualisieren(v) {
    if (!this.offen) return;
    if (Math.hypot(v.x - this.start.x, v.z - this.start.z) > 1.2 || this.netz.ich?.unten) { this.schliessen(); return; }
    const l = this.liste(v), sig = JSON.stringify(l.map(b => [b.id, b.item, b.n])) + JSON.stringify(this.ui.inv.p) + this.ui.inv.max;
    if (sig !== this.sig) { this.sig = sig; this.zeichnen(l); }
    const jetzt = performance.now();
    if (this.warte.length && !this.ui.aktionT && (!this.gesendet || jetzt - this.gesendet.t > 300)) {
      const id = this.warte.shift(); if (this.behaelter.boden.has(id)) { this.netz.senden2('aufheben', id); this.gesendet = { id, t: jetzt }; }
    }
    if (!l.length && !this.warte.length && !this.ui.aktionT && jetzt - this.letztAblegen > 1500 && (!this.gesendet || jetzt - this.gesendet.t > 400)) this.schliessen();
  }
}
