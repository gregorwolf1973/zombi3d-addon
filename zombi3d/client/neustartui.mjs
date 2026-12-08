// Am Boden (0.26.0): Nach der Wartezeit fragt das Spiel „Im Safehouse neu starten“ oder „Warten“; wer wartet, behält unten den Knopf, solange er liegt.
// Kein Zwang. Die Maus wird dafür freigegeben und bleibt frei (auch ein Klick ins Bild fängt sie nicht); Tasten: N = neu starten, W = warten. Handy: Antippen.
import { FRAGE } from '../gemeinsam/regeln.mjs';

const $ = id => document.getElementById(id);
const QUITTUNG_MS = 1500;   // so lange gilt die eigene Antwort, bis der Server sie im Zustand bestätigt hat

export class NeustartUi {
  // frei(): darf eine Taste antworten (kein Menü/Fenster, nicht im Chat) · beiAuf: Steuerung loslassen · beiZu: Maus wieder fangen
  constructor({ netz, frei = () => true, beiAuf = () => {}, beiZu = () => {} }) {
    this.netz = netz; this.beiAuf = beiAuf; this.beiZu = beiZu; this.stand = FRAGE.keine; this.antwort = null; this.loest = false;
    $('neustart-ja').onclick = () => this.waehle('neustart');
    $('neustart-warten').onclick = () => this.waehle('warten');
    $('neustart-knopf').onclick = () => this.waehle('neustart');
    addEventListener('keydown', e => {
      if (!this.stand || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || !frei()) return;
      if (e.code === 'KeyN') this.waehle('neustart');
      else if (e.code === 'KeyW' && this.stand === FRAGE.offen) this.waehle('warten');
    });
  }
  get gefragt() { return this.stand !== FRAGE.keine; }
  // wahr (einmal), wenn der Pointer Lock gerade von hier gelöst wurde: dann soll sich nicht das Menü öffnen
  selbstGeloest() { const l = this.loest; this.loest = false; return l; }

  waehle(w) {
    if (!this.stand) return;
    this.netz.senden2('neustartWahl', w); this.antwort = { w, bis: performance.now() + QUITTUNG_MS };
    this.zeigen(w === 'warten' ? FRAGE.warten : FRAGE.keine);
    if (w === 'neustart') this.beiZu();
  }
  // ich = eigener Serverzustand (client/netz.mjs): { unten, frage, hilfe }
  aktualisieren(ich) {
    let s = ich.unten ? ich.frage ?? FRAGE.keine : FRAGE.keine;
    if (this.antwort) {
      if (!ich.unten || performance.now() > this.antwort.bis) this.antwort = null;
      else s = this.antwort.w === 'warten' ? FRAGE.warten : FRAGE.keine;
    }
    this.zeigen(s);
    document.body.classList.toggle('neustartfrage', s === FRAGE.offen && !(ich.hilfe > 0));   // dann ersetzt die Frage die Am-Boden-Anzeige
  }
  zeigen(s) {
    if (s === this.stand) return;
    const vorher = this.stand; this.stand = s;
    $('neustartfrage').hidden = s !== FRAGE.offen; $('neustart-knopf').hidden = s !== FRAGE.warten;
    if (!s) document.body.classList.remove('neustartfrage');
    if (s && !vorher) { this.loest = !!document.pointerLockElement; this.beiAuf(); }
  }
}
