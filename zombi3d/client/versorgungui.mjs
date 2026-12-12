// Anzeige Durst und Hunger über dem Lebensbalken: zwei Knöpfe mit Balken und Vorrat – ein Tipp (oder Taste G = trinken, B = essen) nimmt etwas Passendes aus dem Inventar.
// Warnton bei großem Durst alle 22–30 s (Vorbild 2D; Stimme passend zum Helden, Töne durstFrau/durstMann der Tonzuordnung) und ein Hinweis, wenn es knapp wird.
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { HELDEN_FRAUEN } from '../gemeinsam/regeln.mjs';
import { iconHtml } from './ding_icons.mjs';
import { tasteVon } from './tastenbelegung.mjs';

export const WARN_AB = 20, HINWEIS_AB = 15, TON_ERST = 6, TON_PAUSE = 22, TON_SPANNE = 8, HINWEIS_PAUSE = 60;
export const TASTEN = { KeyG: 'durst', KeyB: 'hunger' };

// Warnton-Uhr (rein, testbar): true = jetzt spielen. z = { t }
export function warnTakt(z, durst, dt, aktiv, zufall = Math.random) {
  if (!aktiv || durst >= WARN_AB) { z.t = TON_ERST; return false; }
  z.t = (z.t ?? TON_ERST) - dt; if (z.t > 0) return false;
  z.t = TON_PAUSE + zufall() * TON_SPANNE; return true;
}

export class VersorgungUi {
  // ui: InventarUi (für den Vorrat), frei: () => darf gerade gehandelt werden, ton: () => Ton, ort: () => Hörerposition
  constructor({ netz, ui, frei, ton, ort, meldung, held }) {
    Object.assign(this, { netz, ui, frei, ton, ort, meldung, held, an: false, uhr: {}, hinweisT: 0, zeigt: '' });
    this.el = document.getElementById('versorgung');
    this.knopf = { durst: document.getElementById('v-durst'), hunger: document.getElementById('v-hunger') };
    for (const [wert, k] of Object.entries(this.knopf)) {
      k.querySelector('.v-bild').innerHTML = iconHtml(wert === 'durst' ? 'wasser' : 'konserve', 24);
      k.addEventListener('click', () => { k.blur(); this.nimm(wert); });
    }
    netz.ereignis.versorgungEinst = m => { this.an = !!m?.an; };
    addEventListener('keydown', e => { const w = e.code === tasteVon('trinken') ? 'durst' : e.code === tasteVon('essen') ? 'hunger' : null;   if (!w || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target?.tagName === 'INPUT' || !this.an) return; this.nimm(w); });
  }
  nimm(wert) { if (this.an && this.frei()) this.netz.senden2('versorgen', wert); }
  vorrat(wert) { const typ = wert === 'durst' ? 'trinken' : 'essen'; return (this.ui.inv?.p ?? []).reduce((n, p) => n + (GEGENSTAENDE[p[0]]?.typ === typ ? p[1] : 0), 0); }
  aktualisieren(dt) {
    const ich = this.netz.ich;
    this.el.hidden = !this.an; document.body.classList.toggle('versorgt', this.an);
    if (!this.an) return;
    const d = ich.durst ?? 100, h = ich.hunger ?? 100, nd = this.vorrat('durst'), nh = this.vorrat('hunger'), text = `${d}|${h}|${nd}|${nh}`;
    if (text !== this.zeigt) {
      this.zeigt = text;
      for (const [wert, v, n] of [['durst', d, nd], ['hunger', h, nh]]) {
        const k = this.knopf[wert]; k.querySelector('.v-balken i').style.width = v + '%'; k.querySelector('.v-zahl').textContent = v + ' %'; k.querySelector('.v-vorrat').textContent = '×' + n;
        k.classList.toggle('knapp', v < WARN_AB); k.classList.toggle('ohne', !n);
        k.title = `${wert === 'durst' ? 'Durst' : 'Hunger'}: ${v} % · antippen ${wert === 'durst' ? 'trinkt (G)' : 'isst (B)'} · ${n} dabei`;
      }
    }
    const lebt = !ich.unten && !document.hidden;
    if (warnTakt(this.uhr, d, dt, lebt)) this.ton()?.spiele(HELDEN_FRAUEN.includes(this.held()) ? 'durstFrau' : 'durstMann', this.ort(), 1, 1, { eigen: true });
    if (lebt && Math.min(d, h) < HINWEIS_AB) {
      if ((this.hinweisT -= dt) <= 0) {
        this.hinweisT = HINWEIS_PAUSE; const durst = d <= h, wert = durst ? 'durst' : 'hunger', leer = (durst ? d : h) <= 0;
        this.meldung((leer ? (durst ? 'Du verdurstest!' : 'Du verhungerst!') : durst ? 'Du hast großen Durst.' : 'Du hast großen Hunger.') + (this.vorrat(wert) ? (durst ? ' Trink etwas (G oder Anzeige antippen).' : ' Iss etwas (B oder Anzeige antippen).') : durst ? ' Suche Wasser in Häusern.' : ' Suche Essen in Häusern.'));
      }
    } else this.hinweisT = 0;
  }
}
