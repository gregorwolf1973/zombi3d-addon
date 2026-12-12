// 0.99.150 Gregor 11.12.: volles Inventar – Tauschfenster. Meldet der Server „Kein Platz im Inventar“ kurz nach einem Aufnehmversuch (Bodenstück 'aufheben', Behälter 'nimm',
// Bündel 'buendel'), zeigt dieses Fenster den Fund und das Inventar: Klick auf ein Inventar-Ding legt es am Boden ab und der Fund kommt ins Inventar (eine Nachricht 'tausch',
// server/m3.mjs; der Server prüft Reichweite und Platz). „Abbrechen“ lässt alles, wie es ist. Der Versuch wird über einen Mitschnitt von netz.senden2 gemerkt – keine Änderung an den Absendern.
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { iconHtml } from './ding_icons.mjs';
import { englisch } from './uebersetzung.mjs';

const T = englisch
  ? { titel: 'Inventory full – swap?', fund: 'Found:', klick: 'Click an item of yours to drop it and take the find instead.', ab: 'Cancel', buendel: 'Gear bundle', leer: 'Nothing to swap' }
  : { titel: 'Inventar voll – tauschen?', fund: 'Fund:', klick: 'Klicke ein Ding deines Inventars an: es wird abgelegt, der Fund kommt ins Inventar.', ab: 'Abbrechen', buendel: 'Ausrüstungsbündel', leer: 'Nichts zum Tauschen' };
const VOLL = 'Kein Platz im Inventar', FRIST = 3000;   // ms zwischen Versuch und Meldung
const name = id => GEGENSTAENDE[id]?.name ?? id;
const el = (art, eig = {}, ...k) => { const e = Object.assign(document.createElement(art), eig); e.append(...k); return e; };

// ui: Inventar-Oberfläche (ui.inv = { p, max }, ui.fundDaten), netz, behaelter (behaelter.boden: Map id → Bodenstück)
export function tauschBauen({ ui, netz, behaelter }) {
  let versuch = null, fenster = null;
  const alt = netz.senden2.bind(netz);
  netz.senden2 = (art, d, ...rest) => {
    try {
      if (art === 'aufheben') { const b = behaelter.boden?.get?.(d); versuch = { art: 'boden', id: d, fund: b ? [b.item, b.n ?? 1] : null, t: performance.now() }; }
      else if (art === 'nimm' && Array.isArray(d)) { const e = ui.fundDaten?.inhalt?.[d[1]]; versuch = { art: 'nimm', id: d[0], extra: [d[1], d[2], ...(d[3] === undefined ? [] : [d[3]])], fund: e ? [e[0], d[3] ?? e[1]] : null, t: performance.now() }; }
      else if (art === 'buendel') versuch = { art: 'buendel', id: d, fund: null, t: performance.now() };
    } catch { versuch = null; }
    return alt(art, d, ...rest);
  };
  const zu = () => { if (!fenster) return; removeEventListener('keydown', taste, true); fenster.remove(); fenster = null; ui.beiZu?.(); };
  function taste(e) { if (e.code === 'F5' || e.code === 'F12') return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Escape' && !e.repeat) zu(); }
  function oeffnen(v) {
    if (fenster) return;
    if (!v.fund && v.art === 'boden') { const b = behaelter.boden?.get?.(v.id); if (b) v.fund = [b.item, b.n ?? 1]; }   // Bodenstück war beim Versuch noch nicht da
    const inv = ui.inv, tausch = i => { versuch = null; alt('tausch', [v.art, v.id, i, ...(v.extra ?? [])]); zu(); };
    const fundZeile = v.fund ? el('div', { className: 'tausch-fund' }, el('b', { textContent: T.fund + ' ' }), el('span', { innerHTML: iconHtml(v.fund[0], 44) }), el('span', { textContent: `${name(v.fund[0])}${v.fund[1] > 1 ? ' × ' + v.fund[1] : ''}` }))
      : el('div', { className: 'tausch-fund' }, el('b', { textContent: T.fund + ' ' }), el('span', { textContent: v.art === 'buendel' ? T.buendel : '?' }));
    const raster = el('div', { className: 'tausch-raster' });
    for (let i = 0; i < inv.p.length; i++) {
      const p = inv.p[i]; if (!p) continue;
      const b = el('button', { type: 'button', className: 'tausch-ding', title: name(p[0]), innerHTML: iconHtml(p[0], 52) + (p[1] > 1 ? `<b>${p[1]}</b>` : '') }); b.dataset.i = i; b.onclick = () => tausch(i); raster.append(b);
    }
    const abbrechen = el('button', { type: 'button', className: 'tausch-ab', textContent: T.ab }); abbrechen.onclick = zu;
    fenster = el('div', { id: 'tauschfenster', role: 'dialog' }, el('div', { className: 'tausch-karte' }, el('h3', { textContent: T.titel }), fundZeile, el('small', { textContent: T.klick }), raster.children.length ? raster : el('p', { textContent: T.leer }), abbrechen));
    Object.assign(fenster.style, { position: 'fixed', inset: '0', zIndex: '99998', background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' });
    Object.assign(fenster.firstChild.style, { background: '#1b2733', color: '#e8eef4', padding: '14px 18px', borderRadius: '10px', maxWidth: '520px', width: '92vw', maxHeight: '88vh', overflow: 'auto', font: '14px system-ui, sans-serif' });
    fenster.append(el('style', { textContent: '#tauschfenster .tausch-fund{display:flex;align-items:center;gap:8px;margin:6px 0}#tauschfenster .tausch-raster{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}#tauschfenster .tausch-ding{position:relative;background:#2c4054;border:1px solid #4a6a88;border-radius:6px;padding:3px;cursor:pointer;color:#fff}#tauschfenster .tausch-ding:hover{background:#3f6a52;border-color:#7be39a}#tauschfenster .tausch-ding b{position:absolute;right:3px;bottom:1px;font-size:12px;text-shadow:0 0 3px #000}#tauschfenster .tausch-ab{padding:6px 16px;margin-top:4px}' }));
    document.body.append(fenster); addEventListener('keydown', taste, true); document.exitPointerLock?.();
  }
  // true = die Meldung ist ein Tauschfall (das Fenster öffnet sich); die Meldung selbst bleibt trotzdem sichtbar (Aufrufer)
  return { oeffnen, offen: () => !!fenster, meldung(t) { if (t === VOLL && versuch && performance.now() - versuch.t < FRIST && !fenster) { const v = versuch; versuch = null; oeffnen(v); return true; } return false; }, schliessen: zu };
}
