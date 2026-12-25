// Ausrüstungswahl auf der Startseite (Krieg): 4 Plätze oben, darunter das Angebot nach Gruppen. Antippen legt in den nächsten freien Platz, ein Platz gibt sein Stück
// beim Antippen wieder her. Regeln gemeinsam/startausruestung.mjs – der Server prüft dieselben beim Beitritt. Wechselt der Reiter die Seite (BW ↔ N), werden
// Sturmgewehr, MG und Panzerabwehr gegen das Gegenstück getauscht.
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { START_PLAETZE, START_GRUPPEN, startAngebot, startEintrag, startHindernis, startPruefen, startBelegt } from '../gemeinsam/startausruestung.mjs';
import { iconHtml } from './ding_icons.mjs';

const GEGENSTUECK = { gewehr: 'ak', ak: 'gewehr', akgp: 'gewehr', mg3: 'pkm', pkm: 'mg3', mg5: 'pkm', g28: 'scharf', panzerfaust: 'rpg7', rpg7: 'panzerfaust' };
const BILD = { munition: 'mun_gewehr' };
export const startName = id => (id === 'munition' ? 'Munition' : GEGENSTAENDE[id]?.name ?? id);
const el = (art, eigenschaften = {}, ...kinder) => { const e = Object.assign(document.createElement(art), eigenschaften); e.append(...kinder); return e; };

// wurzel: leeres Element; seite: 'bw' | 'n'; aus: in der Verwaltung abgewählte Einträge; gemerkt: Wahl vom letzten Mal (oder nichts → Vorgabe); beiWahl(liste)
// Liefert { wahl(), seiteSetzen(s) }.
export function startwahlBauen(wurzel, { seite, aus = [], gemerkt, beiWahl }) {
  let wahl = startPruefen(gemerkt, seite, aus);
  const stand = el('span', { className: 'sw-stand' }), plaetze = el('div', { className: 'sw-plaetze' }), angebot = el('div', { className: 'sw-angebot' });
  wurzel.replaceChildren(el('div', { className: 'sw-kopf' }, el('b', { textContent: 'Ausrüstung' }), stand), plaetze, angebot,
    el('small', { className: 'sw-hinweis', textContent: 'Schwere Waffen belegen 2 Plätze. Wer schon im Spiel ist, behält seine Ausrüstung.' }));
  const bild = id => { const s = el('span', { className: 'sw-bild' }); s.innerHTML = iconHtml(BILD[id] ?? id, 40); return s; };
  function zeichnen() {
    const frei = START_PLAETZE - startBelegt(wahl);
    stand.textContent = `${START_PLAETZE - frei} von ${START_PLAETZE} Plätzen`;
    plaetze.replaceChildren(...wahl.map((id, i) => {
      const b = el('button', { type: 'button', className: 'sw-platz' + (startEintrag(id).p > 1 ? ' doppelt' : ''), title: 'Antippen: wieder ablegen', ariaLabel: `${startName(id)} ablegen` }, bild(id), el('span', { textContent: startName(id) }));
      b.dataset.platz = id; b.onclick = () => { wahl.splice(i, 1); wahl = startPruefen(wahl, seite, aus); fertig(); }; return b;
    }), ...Array.from({ length: frei }, () => el('span', { className: 'sw-platz leer', textContent: 'frei' })));
    angebot.replaceChildren(...START_GRUPPEN.flatMap(g => {
      const liste = startAngebot(seite, aus).filter(e => e.gruppe === g.id); if (!liste.length) return [];
      return [el('h4', { textContent: g.titel }), el('div', { className: 'sw-reihe' }, ...liste.map(e => {
        const grund = startHindernis(wahl, e.id, seite, aus), n = wahl.filter(a => a === e.id).length;
        const b = el('button', { type: 'button', className: 'sw-ding' + (n ? ' gewaehlt' : ''), disabled: !!grund, title: grund || (e.p > 1 ? 'Belegt 2 Plätze' : '') }, bild(e.id),
          el('span', { textContent: startName(e.id) }), ...(e.p > 1 ? [el('em', { textContent: '2 Plätze' })] : e.n > 1 ? [el('em', { textContent: `${e.n} Stück` })] : []));
        b.dataset.ding = e.id; b.onclick = () => { if (!startHindernis(wahl, e.id, seite, aus)) { wahl.push(e.id); fertig(); } }; return b;
      }))];
    }));
  }
  function fertig() { zeichnen(); beiWahl?.([...wahl]); }
  zeichnen();
  return {
    wahl: () => [...wahl],
    seiteSetzen(s) { if (s === seite) return; seite = s; wahl = startPruefen(wahl.map(id => (startEintrag(id)?.seite && startEintrag(id).seite !== s ? GEGENSTUECK[id] ?? id : id)), s, aus); fertig(); },
  };
}
