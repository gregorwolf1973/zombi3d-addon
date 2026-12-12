// Heldenwahl auf der Startseite: links zuerst nur die Knöpfe „Frauen“ und „Männer“; erst nach der Wahl erscheinen die Bildkacheln der Gruppe (ohne Namen) (fertige Bilder modelle/vorschau/held_<name>.webp, tools/helden_vorschau.mjs),
// daneben die große drehbare 3D-Vorschau des gewählten Helden (heldenbuehne.mjs) und seine Stärken (gemeinsam/faehigkeiten.mjs). Bilder und Vorschau laden erst nach der Gruppenwahl.
// Standardauswahl HELDEN_STANDARD (gemeinsam/regeln.mjs), mit ?helden=comic die Comic-Helden (Quaternius CC0), mit ?helden=real die sechs realistischen Sketchfab-Helden (CC BY 4.0). Die Wahl merkt sich spiel.mjs.
import { HELDEN, HELDEN_GRUPPEN, HELDEN_NAMEN } from '../gemeinsam/regeln.mjs';
import { FAEHIGKEITEN, MAX_STUFE, heldStand, wirkungText } from '../gemeinsam/faehigkeiten.mjs';
import { wort } from './spielart.mjs';
import { HeldenBuehne } from './heldenbuehne.mjs';
import './tastenui.mjs';   // 0.99.150: Knopf „Tasten“ (Umbelegung) in Heldenwahl und Einstellungen

export const NAMEN = HELDEN_NAMEN;

export const bildPfad = n => `modelle/vorschau/held_${n}.webp`;
const el = (art, eigenschaften = {}, ...kinder) => { const e = Object.assign(document.createElement(art), eigenschaften); e.append(...kinder); return e; };

// Stärken eines Helden als Balken (Stufe 0–5) mit Zahl und Wirkung
export function werteZeigen(container, held) {
  const st = heldStand(held);
  container.replaceChildren(...FAEHIGKEITEN.map(f => {
    const s = st.s[f.id], balken = el('span', { className: 'wert-balken' }, ...Array.from({ length: MAX_STUFE }, (_, i) => el('i', { className: i < s ? 'voll' : '' })));
    const z = el('div', { className: 'wert' + (s ? '' : ' null'), title: wort(f.text) }, el('span', { className: 'wert-name', textContent: `${f.symbol} ${f.name}` }), balken, el('b', { textContent: String(s) }), el('small', { textContent: wort(wirkungText(f.id, st)) }));
    z.dataset.wert = f.id; return z;
  }));
}

// ui: { liste, canvas, werte, lade } (Elemente; liste enthält #held-gruppenwahl), gewaehlt: Startwahl, beiWahl(name) bei jeder Änderung, laden(name) → Promise der Figurdaten (figurLaden).
// Liefert { waehle, gruppe, ende, buehne }.
// gruppen: Reiter (Standard Frauen/Männer; im Krieg HELDEN_KRIEG_GRUPPEN = BW / N / Zivil)
export function heldenWahlBauen(ui, gewaehlt, beiWahl, laden, liste = HELDEN, gruppenListe = HELDEN_GRUPPEN) {
  const knoepfe = {}, gruppen = {}, reiter = {}, buehne = new HeldenBuehne(ui.canvas); let aktuell = null, aus = false;
  const wahlLeiste = ui.liste.querySelector('#held-gruppenwahl');
  const zeige = async n => {
    aktuell = n; werteZeigen(ui.werte, n); ui.lade.hidden = false; ui.lade.textContent = 'Lade Figur …';
    const d = await laden(n); if (aus || aktuell !== n) return;
    buehne.setze(n, d); ui.lade.hidden = !!d; if (!d) ui.lade.textContent = 'Figurenmodell fehlt';
  };
  const markiere = n => { for (const [k, b] of Object.entries(knoepfe)) { b.classList.toggle('aktiv', k === n); b.setAttribute('aria-pressed', String(k === n)); } };
  const setze = n => { gewaehlt = n; markiere(n); beiWahl(n); return zeige(n); };
  // Gruppe öffnen: erst jetzt laden die Bilder ihrer Kacheln und die Vorschau der gemerkten Figur (sonst die erste der Gruppe)
  const oeffne = id => {
    for (const [k, g] of Object.entries(gruppen)) { g.hidden = k !== id; reiter[k].classList.toggle('aktiv', k === id); reiter[k].setAttribute('aria-pressed', String(k === id)); }
    for (const img of gruppen[id].querySelectorAll('img[data-src]')) { img.src = img.dataset.src; delete img.dataset.src; }
    const namen = [...gruppen[id].querySelectorAll('[data-held]')].map(b => b.dataset.held);
    const fertig = setze(namen.includes(gewaehlt) ? gewaehlt : namen[0]);
    knoepfe[aktuell]?.scrollIntoView({ block: 'nearest' });
    return fertig;
  };
  for (const g of gruppenListe) {
    const namen = liste.filter(g.passt); if (!namen.length) continue;
    const reihe = el('div', { className: 'held-reihe' });
    namen.forEach((n, i) => {
      const img = el('img', { alt: '', width: 64, height: 80, decoding: 'async', draggable: false }); img.dataset.src = bildPfad(n);
      const b = el('button', { type: 'button', className: 'held', ariaLabel: `${g.titel}: Figur ${i + 1}` }, img);
      b.dataset.held = n; b.onclick = () => setze(n); knoepfe[n] = b; reihe.append(b);
    });
    const gruppe = el('section', { className: 'held-gruppe', hidden: true }, reihe); gruppe.dataset.gruppe = g.id; gruppen[g.id] = gruppe; ui.liste.append(gruppe);
    const r = el('button', { type: 'button', textContent: g.titel }); r.dataset.gruppenwahl = g.id; r.setAttribute('aria-pressed', 'false'); r.onclick = () => oeffne(g.id); reiter[g.id] = r; wahlLeiste.append(r);
  }
  // Ohne Antippen spielt man die gemerkte (oder per ?figur= gewählte) Figur; steht sie nicht in der Liste, bleibt sie trotzdem gewählt
  if (liste.includes(gewaehlt) || !HELDEN.includes(gewaehlt)) { if (!liste.includes(gewaehlt)) gewaehlt = liste[0]; beiWahl(gewaehlt); }
  ui.lade.hidden = false; ui.lade.textContent = `${gruppenListe.filter(g => liste.some(g.passt)).map(g => g.titel).join(' oder ')} wählen`;   // 0.99.39 als Vorlage „{} wählen“ (Englisch: „Choose {}“)
  // 0.95.0 im Krieg bestimmt der Reiter die Seite: gleich den Reiter der gemerkten Figur öffnen (sonst blieb die Liste leer, Gregor: „lädt nicht mehr“)
  if (gruppenListe !== HELDEN_GRUPPEN) { const g = gruppenListe.find(g => liste.some(g.passt) && g.passt(gewaehlt)) ?? gruppenListe.find(g => liste.some(g.passt)); if (g && gruppen[g.id]) oeffne(g.id); }
  return { waehle: setze, gruppe: oeffne, buehne, ende: () => { aus = true; buehne.ende(); } };
}
