// „Wo bin ich?“: der Name der Straße, auf bzw. neben der man gerade ist (gemeinsam/orte.mjs). Am Rechner oben in der Uhr, am Touch-Gerät oben auf der
// Eckkarte (neben der Uhr ist dort kein Platz), auf der kleinen Karte mit „str.“ abgekürzt. Rechnet höchstens viermal je Sekunde.
import { umschrift } from '../gemeinsam/weltschrift.mjs';
import { strasseBei } from '../gemeinsam/orte.mjs';

export const kurzName = n => n.replace(/(s|S)traße$/, '$1tr.');

export class OrtAnzeige {
  constructor(uhr, strassen) {
    this.uhr = uhr; this.strassen = strassen ?? []; this.name = null; this.t = 1;
    this.el = Object.assign(document.createElement('span'), { id: 'ort', hidden: true }); uhr?.append(this.el);
  }
  aktualisieren(dt, v) {
    if ((this.t += dt) < 0.25) return;
    this.t = 0;
    const platz = (document.body.classList.contains('touch') && document.getElementById('minikarte')) || this.uhr;
    if (platz && this.el.parentNode !== platz) platz.append(this.el);
    const n = this.name = strasseBei(this.strassen, v.x, v.z, this.name);
    const text = !n ? '' : platz !== this.uhr && !platz.classList.contains('gross') ? kurzName(umschrift(n)) : umschrift(n);
    if (this.el.textContent !== text) { this.el.textContent = text; this.el.hidden = !text; }
  }
}
