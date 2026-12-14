// Station „Panzerabwehr“ bei Brandl (server/panzerabwehr.mjs, gemeinsam/panzerabwehr.mjs): Erklärung im Fenster des Schießlehrers (client/schiesslehrerui.mjs)
// mit dem Zielfernrohr als Bild (client/visier.mjs visierBild) – der Teil, über den Brandl gerade spricht, leuchtet auf (auch beim Zeigen/Tippen auf einen Satz).
// Während der Übung eine kleine Auftragstafel (Schüsse, Treffer, Entfernung), nach jedem Schuss Brandls Rückmeldung. Texte: lektionen.json → pzf.
import { englisch } from './uebersetzung.mjs';
import { visierBild } from './visier.mjs';
import { saetze } from '../gemeinsam/erstehilfe.mjs';
import { tasteName } from './tastenbelegung.mjs';

const el = (tag, eig = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), eig); e.append(...kinder); return e; };
const tx = o => (englisch ? o?.en ?? o?.text : o?.text) ?? '';
const zufall = l => l?.[Math.floor(Math.random() * (l?.length ?? 0))];
const T = englisch
  ? { bahn: 'Lane', titel: 'Anti-tank', stufe: 'Level', los: 'Start', nochmal: 'Try again', tafel: 'Back to the board', weiter: 'Next level', schuss: 'Rockets', treffer: 'Hits', ent: 'Range', unbekannt: 'unknown – estimate!', abbrechen: 'Stop: walk away from the board', abz: ['', '', 'Badge: anti-tank bronze', 'Badge: anti-tank silver', 'Badge: anti-tank gold'], taste: 'Binoculars key', ziel: 'Right mouse button: scope', treff: 'Hit!', fehl: 'Miss' }
  : { bahn: 'Bahn', titel: 'Panzerabwehr', stufe: 'Stufe', los: 'Los', nochmal: 'Nochmal', tafel: 'Zurück zur Tafel', weiter: 'Nächste Stufe', schuss: 'Raketen', treffer: 'Treffer', ent: 'Entfernung', unbekannt: 'unbekannt – schätzen!', abbrechen: 'Abbrechen: von der Tafel weggehen', abz: ['', '', 'Abzeichen: Panzerabwehr Bronze', 'Abzeichen: Panzerabwehr Silber', 'Abzeichen: Panzerabwehr Gold'], taste: 'Fernglas-Taste', ziel: 'Rechte Maustaste: Zielfernrohr', treff: 'Treffer!', fehl: 'Daneben' };
// was Brandl je Stufe zum Visier erklärt: [Platte, Filter der Marken] (null = alle Sätze)
const VISIER_JE_STUFE = { 1: [['panzerfaust', null]], 2: [['panzerfaust', ['panzer']], ['fernglas', null]], 3: [['panzerfaust', ['vorhalt', 'pfeile']]], 4: [['rpg7', null]] };

export class PzaUi {
  // sl: SchiesslehrerUi (Fenster, Stimme, Texte)
  constructor({ sl, senden }) {
    Object.assign(this, { sl, senden });
    this.a = null; this.gesagtEinl = false; this.bildArt = null;
    this.auftrag = el('div', { id: 'pza-auftrag', hidden: true });
    this.ruf = el('div', { id: 'pza-ruf', hidden: true }); this.rufT = 0;
    document.body.append(this.auftrag, this.ruf);
    this.zuordnung = new Map();   // gesprochener Satz → { art, marke }
    const st = sl.stimme; if (st) { const alt = st.beiSatz; st.beiSatz = s => { alt?.(s); const z = s && this.zuordnung.get(s); if (z) this.markieren(z.art, z.marke); }; }
  }
  get texte() { return this.sl.texte?.pzf ?? null; }
  stufeText(n) { return this.texte?.stufen.find(s => s.stufe === n) ?? null; }
  sagen(liste) { this.sl.stimme?.sagen(liste.filter(Boolean).map(tx)); }
  aktualisieren(dt) { if (this.rufT > 0 && (this.rufT -= dt) <= 0) this.ruf.hidden = true; }
  banner(t, gut) { this.ruf.textContent = t; this.ruf.className = gut ? 'gut' : 'schlecht'; this.ruf.hidden = false; this.rufT = 3; }

  // Bild der Platte zeigen und einen Teil hervorheben (marke null/'alles' = alles gleich hell)
  markieren(art, marke) {
    if (!this.bild) return;
    if (art !== this.bildArt) { this.bild.innerHTML = visierBild(art, 300); this.bildArt = art; }
    const svg = this.bild.querySelector('svg'); if (!svg) return;
    svg.classList.toggle('fokus', !!marke && marke !== 'alles');
    for (const g of svg.querySelectorAll('g')) g.classList.toggle('an', g.classList.contains('m-' + marke));
    for (const li of this.liste?.children ?? []) li.classList.toggle('an', li.dataset.art === art && li.dataset.marke === marke);
  }

  // Ereignis vom Server: 'treffer' | 'fehler:<art>'
  ereignis(e) {
    const X = this.texte, S = this.stufeText(this.a?.stufe); if (!X || !S) return;
    if (e === 'treffer') { const g = zufall(S.gut); this.sagen([g]); this.banner(`${T.treff} ${tx(g)}`, true); return; }
    const f = zufall(X.fehler?.[String(e).slice(7)]); if (f) { this.sagen([f]); this.banner(tx(f), false); }
  }

  // a = pzaAusgabe des Servers oder null
  zeigen(a) {
    const vorher = this.a; this.a = a; this.sl.pzaAktiv = !!a;
    if (!a) { this.auftrag.hidden = true; if (vorher && vorher.phase !== 'drill') this.sl.zu(); return; }
    const X = this.texte, S = this.stufeText(a.stufe); if (!X || !S) return;
    const neu = !vorher || vorher.stufe !== a.stufe || vorher.phase !== a.phase, sl = this.sl;
    sl.titel.textContent = `🎯 ${T.titel} · ${T.stufe} ${a.stufe}: ${englisch ? S.titel_en ?? S.titel : S.titel}`;
    if (a.phase === 'drill') { if (neu) { sl.fenster.hidden = true; sl.beiZu(); this.sagen([...(S.auftrag ?? []), ...this.sl.bahnSatz(a)]); } this.auftragZeigen(a, S); return; }
    this.auftrag.hidden = true; if (!neu) return;
    sl.inhalt.replaceChildren(); this.bild = null; this.liste = null; this.bildArt = null;
    const knoepfe = el('div', { className: 'sl-knoepfe' }), knopf = (t, f, haupt = false) => { const b = el('button', { type: 'button', className: haupt ? 'sl-haupt' : '', textContent: t }); b.onclick = f; knoepfe.append(b); };
    if (a.phase === 'erklaerung') {
      const einl = !this.gesagtEinl ? X.einleitung : []; this.gesagtEinl = true;
      const teile = [];   // { o (Textobjekt), art, marke }
      for (const [art, filter] of VISIER_JE_STUFE[a.stufe] ?? []) for (const o of X.visier?.[art] ?? []) if (!filter || filter.includes(o.marke) || o.marke === 'alles' || !o.marke) teile.push({ o, art, marke: o.marke ?? null });
      for (const o of S.erklaerung) teile.push({ o, art: null, marke: null });
      this.zuordnung.clear();
      for (const t of teile) if (t.art) for (const s of saetze(t.o.text)) this.zuordnung.set(s, t);
      this.bild = el('div', { className: 'pza-bild' });
      this.liste = el('ol', { className: 'sl-saetze pza-saetze' }, ...teile.map(t => {
        const li = el('li', { textContent: tx(t.o) + (t.art === 'fernglas' && !t.marke ? ` (${T.taste}: ${tasteName('fernglas')})` : '') });
        if (t.art) { li.dataset.art = t.art; li.dataset.marke = t.marke ?? 'alles'; li.onpointerenter = li.onclick = () => this.markieren(t.art, t.marke ?? 'alles'); }
        return li;
      }));
      sl.inhalt.append(el('div', { className: 'pza-erkl' }, this.bild, this.liste));
      const erste = teile.find(t => t.art); if (erste) this.markieren(erste.art, 'alles');
      knopf(T.los, () => this.senden('pzaLos'), true); knopf(T.tafel, () => this.senden('slMenue'));
      sl.inhalt.append(knoepfe); this.sagen([...einl, ...teile.map(t => t.o)]);
    } else if (a.phase === 'nochmal') {
      const f = zufall(X.fehler?.[a.fehler]) ?? null, n = zufall(S.nochmal);
      sl.inhalt.append(...[f, n].filter(Boolean).map(t => el('p', { className: 'sl-hinweis schlecht', textContent: tx(t) })));
      sl.inhalt.append(el('p', { className: 'sl-hinweis', textContent: `${T.treffer} ${a.treffer}/${a.noetig} · ${T.schuss} ${a.schuss}/${a.schussMax}` }));
      knopf(T.nochmal, () => this.senden('pzaLos'), true); knopf(T.tafel, () => this.senden('slMenue'));
      sl.inhalt.append(knoepfe); this.sagen([n]);
    } else if (a.phase === 'bestanden') {
      sl.inhalt.append(el('p', { className: 'sl-ergebnis gut', textContent: S.bestanden.map(tx).join(' ') }));
      sl.inhalt.append(el('p', { className: 'sl-hinweis', textContent: `${T.treffer} ${a.treffer} · ${T.schuss} ${a.schuss}` }));
      if (T.abz[a.stufe]) sl.inhalt.append(el('p', { className: 'sl-hinweis gut', textContent: '🎯 ' + T.abz[a.stufe] }));
      if (a.stufe < 4) knopf(T.weiter, () => this.senden('pzaStart', a.stufe + 1), true);
      knopf(T.tafel, () => this.senden('slMenue'));
      sl.inhalt.append(knoepfe); this.sagen(S.bestanden);
    }
    sl.auf();
  }
  auftragZeigen(a, S) {
    const ent = a.abstand ? `${a.abstand} m` : T.unbekannt;
    this.auftrag.replaceChildren(el('b', { textContent: this.sl.titel.textContent }), el('p', { textContent: (S.auftrag ?? []).map(tx).join(' ') }),
      el('p', { className: 'stand', textContent: `${a.bahn ? `${T.bahn} ${a.bahn} · ` : ''}${T.treffer} ${a.treffer}/${a.noetig} · ${T.schuss} ${a.schuss}/${a.schussMax} · ${T.ent}: ${ent}` }),
      el('small', { textContent: `${T.ziel} · ${T.taste}: ${tasteName('fernglas')} · ${T.abbrechen}` }));
    this.auftrag.hidden = false;
  }
}
