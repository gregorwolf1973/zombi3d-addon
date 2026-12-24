// 0.99.50 (Punkt 6b Stufe 1): Durch zerschossene Erdgeschossfenster gewöhnlicher Häuser klettern. Der Client weiß, welche Scheiben kaputt sind
// (client/scheibenbruch.mjs: Schüsse, Druckwellen; Kriegsschaden setzt haus.kaputt), bietet an einem solchen Fenster „E: …“ an und schickt 'fklettern'
// (server/fensterklettern.mjs). Die Scheibe zum Innenfenster ist die Hausfensterliste (client/haeuser.mjs) an derselben Stelle.
import { kletterFenster, naechstesFenster, fensterSeite } from '../gemeinsam/kletterfenster.mjs';

const MELDE_R = 80, MELDE_TAKT = 1;   // m, s

export class FensterKletternKlient {
  constructor({ innen, scheiben, netz = null }) {
    this.innen = innen; this.scheiben = scheiben; this.netz = netz; this.liste = kletterFenster(innen); this.glas = new Map();
    this.alle = [...this.liste.values()].flat(); this.gemeldet = new Set(); this.t = 0; this.runde = scheiben?.runde ?? 0;
    // 9.12. Gregor („Fenster, die nicht kaputt gehen und ich nicht durchklettern kann“): die Innenpläne kommen je Weltkachel nach (client/innenkacheln.mjs) –
    // die Liste entstand nur einmal beim Start und kannte fast nur die Häuser um den Startpunkt. Jetzt kommen nachgeladene Häuser dazu.
    innen?.beiNeu?.push(neu => this.dazu(neu));
  }
  dazu(neu) {
    const l = kletterFenster({ haeuser: neu }); if (!l.size) return;
    for (const [k, f] of l) this.liste.set(k, f);
    this.alle = [...this.liste.values()].flat();
  }
  // 0.99.58 (Stufe 2): zerschossene Kletterfenster im Umkreis MELDE_R einmal an den Server melden ('kfk') – dort werden sie Eingänge für Bots und Zombies.
  // Neustart (alle Scheiben heil, ScheibenBruch.runde zählt hoch): neu melden.
  melden(v, dt) {
    if ((this.t -= dt) > 0 || !v || !this.netz?.raum) return; this.t = MELDE_TAKT;
    if ((this.scheiben?.runde ?? 0) !== this.runde) { this.runde = this.scheiben.runde; this.gemeldet.clear(); }
    const neu = [], R2 = MELDE_R * MELDE_R;
    for (const f of this.alle) {
      if (this.gemeldet.has(f.id) || (f.x - v.x) ** 2 + (f.z - v.z) ** 2 > R2 || !this.kaputt(f)) continue;
      this.gemeldet.add(f.id); neu.push(f.id); if (neu.length >= 60) break;
    }
    if (neu.length) try { this.netz.raum.send('kfk', neu); } catch { for (const id of neu) this.gemeldet.delete(id); }
  }
  // Nummern aller Scheiben in haus.fenster zum Fenster f (leer: keine gefunden). 9.12. (Gregor: „durch einige aufgeschossene Fenster kann ich nicht klettern“):
  // vorher nur die erste Scheibe im Umkreis 0,5 m – bei geteilten oder breiten Fenstern war oft die andere Scheibe zerschossen. Jetzt alle über die ganze Fensterbreite.
  scheibe(f) {
    let l = this.glas.get(f.id); if (l) return l; l = [];
    const H = this.scheiben?.haus?.fenster, r = f.b / 2 + 0.15;
    if (H) for (const j of this.scheiben.naehe([f.x - f.nz * r, 0, f.z + f.nx * r], [f.x + f.nz * r, 0, f.z - f.nx * r])) {
      const w = H[j], dx = w.x - f.x, dz = w.z - f.z, quer = Math.abs(-dx * f.nz + dz * f.nx), tief = Math.abs(dx * f.nx + dz * f.nz);
      if (quer <= r && tief < 0.6 && w.y > f.yf + f.y0 - 0.3 && w.y < f.yf + f.y1 + 0.3 && !l.includes(j)) l.push(j);
    }
    this.glas.set(f.id, l); return l;
  }
  kaputt(f) { return this.scheibe(f).some(i => this.scheiben.kaputt.has(i) || (this.scheiben.haus?.kaputt?.[i] ?? 0) >= 1.75); }   // 0.99.251 nur offene Scheiben (eingestürzt/heraus), nicht durch Einschusslöcher
  // 24.12. Gregor: Wer hindurchklettert, reißt Zeitung oder Bretter mit herunter (vorher blieben sie hängen und man stieg durch das Papier)
  abreissen(id, v) {
    const f = this.alle.find(q => q.id === id); if (!f) return;
    const s = fensterSeite(f, v.x, v.z) > 0 ? -1 : 1; for (const i of this.scheibe(f)) if (this.scheiben.haengt?.(i)) this.scheiben.freimachen(i, true, true, [f.nx * s, f.nz * s]);
  }
  // wie BarrikadeKlient.angebot: { hinweis, e, x } oder null
  angebot(v) {
    if (!this.innen) return null;
    const f = naechstesFenster(this.innen, this.liste, v.x, v.z, v.ebene ?? 0); if (!f || !this.kaputt(f)) return null;
    return { hinweis: fensterSeite(f, v.x, v.z) > 0 ? 'E: Durchs Fenster hinausklettern' : 'E: Durchs Fenster einsteigen', e: { art: 'fklettern', id: f.id }, x: null, o: f };
  }
}
