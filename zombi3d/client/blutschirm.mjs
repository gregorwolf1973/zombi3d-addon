// 16.12. Eigener Treffer: Blutspritzer am Bildrand (nie in der Mitte, dort wird gezielt), laufen etwas herunter und verblassen. Zwei bis fünf je Treffer nach Schaden,
// höchstens MAX zugleich; reine Bildebene über dem Spiel, kein Zeichenaufruf. Kleine Dauerschäden (unter AB) spritzen nicht.
import { blutFeld } from './blutbild.mjs';
const MAX = 10, AB = 3, HALTEN = 1.6, AUS = 3.2;   // s stehen, s verblassen

export class BlutSchirm {
  constructor(eltern = document.body) {
    this.el = document.createElement('div'); this.el.id = 'blutschirm'; this.el.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:3';
    eltern.prepend(this.el); this.bilder = null; this.n = 0;
  }
  treffer(menge = 10) {
    if (!(menge >= AB)) return 0;
    this.bilder ??= [0, 1, 2, 3, 7].map(i => blutFeld(i).toDataURL());
    const zahl = Math.min(5, 2 + Math.floor(menge / 14));
    for (let i = 0; i < zahl; i++) {
      while (this.el.childElementCount >= MAX) this.el.firstElementChild.remove();
      const w = Math.random() * Math.PI * 2, ax = Math.cos(w), ay = Math.sin(w), m = 1 / Math.max(Math.abs(ax), Math.abs(ay)), f = 0.8 + Math.random() * 0.25;   // Punkt auf dem Bildrand (Rechteck)
      const gr = (i ? 13 : 24) + Math.random() * 12 + Math.min(12, menge / 5), b = document.createElement('img'), art = i ? Math.floor(Math.random() * 5) : Math.floor(Math.random() * 3), dreh = Math.random() * 360;
      b.src = this.bilder[art]; b.alt = '';
      b.style.cssText = `position:absolute;width:${gr}vmax;height:${gr}vmax;left:calc(${(50 + 50 * ax * m * f).toFixed(1)}% - ${(gr / 2).toFixed(1)}vmax);top:calc(${(50 + 50 * ay * m * f).toFixed(1)}% - ${(gr / 2).toFixed(1)}vmax);`;
      this.el.append(b); this.n++;
      const a = b.animate([{ opacity: 0, transform: `rotate(${dreh}deg) scale(.82)` }, { opacity: 0.92, transform: `rotate(${dreh}deg) scale(1)`, offset: 0.02 }, { opacity: 0.85, transform: `translateY(1vmax) rotate(${dreh}deg) scale(1)`, offset: HALTEN / (HALTEN + AUS) }, { opacity: 0, transform: `translateY(3vmax) rotate(${dreh}deg) scale(1.02)` }], { duration: (HALTEN + AUS) * 1000, easing: 'linear' });
      a.onfinish = () => b.remove();
    }
    return zahl;
  }
}
