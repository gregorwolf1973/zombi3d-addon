// Karten je Weltkachel im Hintergrund rechnen (0.36.0), damit beim Fahren und bei einer großen Karte nichts ruckelt: ein bis drei Web Worker (kartenworker.mjs).
// Gibt es keine (alter Browser, Fehler), wird im Hauptfaden gerechnet. Ergebnisse kommen immer als Promise.
import { rechne } from './kartenrechnung.mjs';

export class Kartendienst {
  constructor(zahl = Math.max(1, Math.min(3, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1))) {
    this.daten = {}; this.nr = 0; this.offen = new Map(); this.arbeiter = []; this.gerechnet = 0;
    for (let i = 0; i < zahl && typeof Worker === 'function'; i++) {
      try {
        const w = new Worker(new URL('./kartenworker.mjs', import.meta.url), { type: 'module' }); w.last = 0;
        w.onmessage = ({ data: m }) => { const a = this.offen.get(m.id); if (!a) return; this.offen.delete(m.id); w.last--; this.gerechnet++; if (m.fehler) { console.warn('Kartenrechnung:', m.fehler); this.selbst(a); } else a.ok(m.ergebnis); };
        w.onerror = e => { console.warn('Kartenrechnung im Hintergrund nicht möglich:', e.message); this.ausfall(w); };
        this.arbeiter.push(w);
      } catch (e) { console.warn('Kartenrechnung im Hintergrund nicht möglich:', e.message); break; }
    }
  }
  // Daten, mit denen gerechnet wird (ersetzt gleichnamige)
  setze(daten) { Object.assign(this.daten, daten); for (const w of this.arbeiter) w.postMessage({ art: 'daten', daten }); }
  // art 'boden' (Kachel t, n Bildpunkte) | 'licht' (Kachel t) → Promise auf das Ergebnis
  rechnen(art, t, n = 0) {
    return new Promise((ok, fehl) => {
      const a = { art, t, n, ok, fehl }, w = this.arbeiter.reduce((best, x) => (!best || x.last < best.last ? x : best), null);
      if (!w) { this.selbst(a); return; }
      const id = ++this.nr; a.w = w; this.offen.set(id, a); w.last++; w.postMessage({ id, art, t, n });
    });
  }
  selbst(a) { setTimeout(() => { try { a.ok(rechne(a.art, this.daten, a.t, a.n)[0]); this.gerechnet++; } catch (e) { a.fehl(e); } }, 0); }
  ausfall(w) {
    this.arbeiter = this.arbeiter.filter(x => x !== w); w.terminate();
    for (const [id, a] of [...this.offen]) if (a.w === w) { this.offen.delete(id); this.selbst(a); }
  }
}
