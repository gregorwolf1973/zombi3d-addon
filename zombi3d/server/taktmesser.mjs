// 0.65.2 Langsame Takte erklären: merkt sich je Takt, welcher Teil wie lange gebraucht hat, dazu die verbrauchte Rechenzeit, nachgeladene
// Speicherseiten (Auslagerung auf die Platte) und die Aufräumpausen von Node. Geschrieben wird nur, wenn ein Takt zu lange dauerte.
import { PerformanceObserver, performance } from 'node:perf_hooks';

let gcMs = 0;
try { new PerformanceObserver(l => { for (const e of l.getEntries()) gcMs += e.duration; }).observe({ entryTypes: ['gc'] }); } catch { /* ältere Laufzeit */ }

export class Taktmesser {
  start() { this.t = this.t0 = performance.now(); this.teile = new Map(); this.fein = []; this.cpu = process.cpuUsage(); this.seiten = process.resourceUsage().majorPageFault; this.gc = gcMs; }
  marke(name) { if (this.t === undefined) return; const j = performance.now(); this.teile.set(name, (this.teile.get(name) ?? 0) + j - this.t); this.t = j; }
  // ein einzelnes System innerhalb eines Teils; gemerkt wird nur, was auffällt
  teil(name, ms) { if (ms >= 8) this.fein?.push([name, ms]); }
  // „zombies 150 ms, bots 12 ms; Rechenzeit 90 ms, 340 Seiten von der Platte“
  bericht() {
    if (!this.teile) return '';
    const gross = [...this.teile].sort((a, b) => b[1] - a[1]).filter(([, ms], i) => i < 4 && ms >= 1).map(([n, ms]) => `${n} ${Math.round(ms)} ms`);
    const c = process.cpuUsage(this.cpu), seiten = process.resourceUsage().majorPageFault - this.seiten, gc = Math.round(gcMs - this.gc);
    const fein = (this.fein ?? []).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, ms]) => `${n} ${Math.round(ms)} ms`).join(', ');
    return `${gross.join(', ')}${fein ? `; davon ${fein}` : ''}; Rechenzeit ${Math.round((c.user + c.system) / 1000)} ms, ${seiten} Seiten von der Platte${gc ? `, Aufräumen ${gc} ms` : ''}`;
  }
}
