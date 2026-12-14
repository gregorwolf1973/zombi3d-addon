// 14.12. Gregor: „Tote Kameraden (Mitspieler) muss ich auf der Eckkarte erkennen können, solange ich sie noch wiederbeleben kann.“ Jede Sekunde bekommt jeder
// Mensch die Liste der eigenen Leute am Boden (Mitspieler und Bots derselben Seite), unabhängig vom Sichtradius (einst.sichtRadius gilt sonst für Mitspieler).
// Nachricht 'unten' [[id, x cm, z cm, Name, Bot 0/1], …]; eine leere Liste nur einmal, wenn keiner mehr liegt. Client: client/minikarte.mjs (Kreuz, Randpfeil).
import { SEITE } from '../gemeinsam/front.mjs';

export const UNTEN_TAKT = 1;   // s zwischen zwei Listen
const cm = v => Math.round(v * 100);

export class UntenListe {
  constructor(raum) { this.raum = raum; this.t = 0; this.zuletzt = new Map(); }   // zuletzt: Seite → war die Liste leer
  schritt(dt) {
    if ((this.t += dt) < UNTEN_TAKT) return; this.t = 0;
    const r = this.raum, je = new Map();
    for (const [id, l] of r.lauf) if (l.unten) { const s = l.seite ?? SEITE.BW; if (!je.has(s)) je.set(s, []); je.get(s).push([id, cm(l.x), cm(l.z), r.state?.spieler?.get(id)?.name ?? l.name ?? '', l.bot ? 1 : 0]); }
    for (const [id, l] of r.lauf) {
      if (l.bot) continue;
      const s = l.seite ?? SEITE.BW, liste = (je.get(s) ?? []).filter(e => e[0] !== id), schl = id;
      if (!liste.length && this.zuletzt.get(schl) === 0) continue;   // leer und schon gesagt
      this.zuletzt.set(schl, liste.length); r.clientSenden(id, 'unten', liste);
    }
    for (const k of this.zuletzt.keys()) if (!r.lauf.has(k)) this.zuletzt.delete(k);
  }
}
