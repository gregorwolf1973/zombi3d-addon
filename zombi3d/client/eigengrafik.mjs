// 21.12. Grafikstufe „Eigene Einstellung“ (Gregor): wie Ultra, die aufwendigen Teile einzeln an- und abwählbar. Das Feld sitzt unter der Grafikauswahl im Spielmenü und im Fenster
// „Grafik & Ton“ des Anmeldebildschirms und erscheint nur, wenn die Stufe gewählt ist. Die Teile stehen beim Laden der Seite fest (client/ultra.mjs TEIL): Änderungen sammelt das Feld,
// erst der Knopf speichert sie und lädt neu.
import { eigenWerte } from './ultra.mjs';

// Kosten gemessen 21.12. (tools/grafik_teile.mjs, Radeon 780M, Full HD, Zeit der Grafikkarte je Bild): Schatten rund 3 ms, Gras 0–2,5 ms, Boden 0,5–1,5 ms, die übrigen höchstens rund 0,7 ms (Soldaten nur mit wenigen im Bild)
export const EIGEN_TEXTE = Object.freeze({
  boden: 'Boden mit Relief (kostet etwas)', schlamm: 'Schlamm und Trichter mit Tiefe', fein: 'Feine Texturen: Sperren, Kleinteile, Waffen', wand: 'Hauswände mit Relief', soldaten: 'Falten und Nähte bei Soldaten',
  schatten: 'Weite Schatten (kosten am meisten)', gras: 'Grashalme (kosten etwas)',
  gefecht: 'Gefecht: Staub, Feuerschein, Sonnenstrahlen', unschaerfe: 'Bewegungsunschärfe' });   // 26.12.

export class EigenGrafik {
  // einst: Einstellungen; auswahlen: die Grafik-Auswahlfelder (Spielmenü, Anmeldebildschirm); uebernehmen(werte): speichern und neu laden
  constructor({ einst, auswahlen, uebernehmen }) {
    this.werte = eigenWerte(einst.grafikEigen); this.auswahlen = auswahlen; this.felder = [];
    for (const wahl of auswahlen) {
      const f = document.createElement('div'); f.className = 'eigengrafik'; f.hidden = true;
      for (const [k, text] of Object.entries(EIGEN_TEXTE)) {
        const l = document.createElement('label'), h = document.createElement('input'), t = document.createElement('span'); h.type = 'checkbox'; h.dataset.teil = k; t.textContent = text; l.append(h, t); f.append(l);
        h.onchange = () => { this.werte[k] = h.checked; this.zeigen(); };
      }
      const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Übernehmen und neu laden'; b.onclick = () => { b.disabled = true; uebernehmen({ ...this.werte }); }; f.append(b);
      wahl.closest('label').after(f); this.felder.push(f); wahl.addEventListener('change', () => this.zeigen(wahl.value));
    }
    this.zeigen(auswahlen[0].value);
  }
  zeigen(stufe = this.stufe) {
    this.stufe = stufe;
    for (const f of this.felder) { f.hidden = stufe !== 'eigene'; for (const h of f.querySelectorAll('input')) h.checked = this.werte[h.dataset.teil]; }
  }
}
