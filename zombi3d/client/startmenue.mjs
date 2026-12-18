// 16.12. Gregor: „Grafikstufe und Bildfrequenz sollten in einem kleinen Einstellungsmenü neben der Lautstärke für Musik usw. im Anmeldebildschirm einstellbar sein.“
// Kleines Fenster auf dem Anmeldebildschirm. Jede Zeile ist ein Abbild des Reglers im Spielmenü (client/hud.mjs): Wert von dort holen, Änderung dorthin weitergeben –
// Speichern und Anwenden gibt es also nur einmal.
const $ = id => document.getElementById(id);
const PAARE = [['sm-qualitaet', 'menu-qualitaet'], ['sm-bildrate', 'menu-bildrate'], ['sm-laut', 'menu-laut'], ['sm-rede', 'menu-laut-rede'], ['sm-musik', 'menu-laut-musik'], ['sm-regen', 'menu-laut-regen']];

export class StartMenue {
  constructor() {
    this.f = $('startmenue'); const knopf = $('start-einstellungen'); if (!this.f || !knopf) return;
    $('sm-qualitaet').innerHTML = $('menu-qualitaet').innerHTML; $('sm-bildrate').innerHTML = $('menu-bildrate').innerHTML; $('sm-bildrate').options[0].textContent = 'Unbegrenzt';
    for (const [hier, dort] of PAARE) {
      const a = $(hier), b = $(dort), art = a.tagName === 'SELECT' ? 'change' : 'input';
      a.addEventListener(art, () => { b.value = a.value; b.dispatchEvent(new Event(art, { bubbles: true })); });
    }
    knopf.disabled = false; knopf.onclick = () => this.zeigen(true); $('sm-zu').onclick = () => this.zeigen(false);
    this.f.addEventListener('click', e => { if (e.target === this.f) this.zeigen(false); });
    this.f.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); this.zeigen(false); } });
  }
  zeigen(an) {
    if (an) for (const [hier, dort] of PAARE) $(hier).value = $(dort).value;
    this.f.hidden = !an; $(an ? 'sm-qualitaet' : 'start-einstellungen').focus();
  }
}
