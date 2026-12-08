// Regie (P6, „Spielleiter“): wechselt je nach Zustand der Gruppe (Leben, Munition, Verletzte, Liegende, Druck durch Jäger, Nacht) zwischen Ruhe, Aufbau,
// Angriffswelle und Erholung. Sie ersetzt die Horden nicht, sondern steuert sie: Tempo der Horden-Uhr, Zeitpunkt (nur in Aufbau/Welle), Größe; dazu der
// Nachschub und in Wellen ein Zug der Untätigen zu den Spielern (zombies.mjs). Reiner Zustandsautomat: Regie.schritt(dt, lage, { ki, dunkel }) → Werte.
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { wert } from './ki_staerke.mjs';

export const SCHWACH = 0.35, ERHOLT = 0.55;       // Kraft der Gruppe (0–1)
export const AUFBAU_S = 12, RUHE_MIN = 20, WELLE_MIN = 8, ERHOLEN_MIN = 25, ERHOLEN_MAX = 100;
export const SCHUSS_VOLL = 45;                    // Schuss je Person, ab denen die Munition als reichlich gilt
const grenz = x => Math.max(0, Math.min(1, x));

// Zustand der Gruppe aus den Figuren (Lauf: lp, unten, w, bot); Bots zählen halb. jaeger = Zahl der Zombies mit Ziel
export function gruppenLage(figuren, jaeger = 0) {
  let n = 0, leben = 0, mun = 0, verletzt = 0, unten = 0, koepfe = 0;
  for (const l of figuren) {
    const g = l.bot ? 0.5 : 1; n += g; koepfe++;
    const lp = l.unten ? 0 : l.lp ?? 100; leben += g * grenz(lp / 100);
    let schuss = SCHUSS_VOLL;
    if (l.w) schuss = l.w.plaetze.reduce((a, p) => a + (p ? p.mag + (l.w.munition[WAFFEN[p.art]?.munition] ?? 0) : 0), 0);
    mun += g * grenz(schuss / SCHUSS_VOLL);
    if (!l.unten && lp < 50) verletzt += g;
    if (l.unten) unten += g;
  }
  if (!n) return { n: 0, leben: 1, munition: 1, verletzt: 0, unten: 0, druck: 0, kraft: 1 };
  const e = { n, leben: leben / n, munition: mun / n, verletzt: verletzt / n, unten: unten / n, druck: grenz(jaeger / (koepfe * 6)) };
  e.kraft = grenz(0.5 * e.leben + 0.3 * e.munition + 0.2 * (1 - e.verletzt) - 0.5 * e.unten - 0.15 * e.druck);
  return e;
}

export class Regie {
  constructor() { this.phase = 'ruhe'; this.t = 0; this.dauer = null; }
  wechsel(phase) { this.phase = phase; this.t = 0; this.dauer = null; }
  schritt(dt, lage, { ki, dunkel = 0 } = {}) {
    const tempo = wert(ki, 'regieTempo'), schwach = lage.kraft < SCHWACH || lage.unten > 0;
    this.t += dt; let neueWelle = false;
    if (this.phase === 'ruhe') {
      this.dauer = Math.max(RUHE_MIN, (80 - 40 * lage.kraft) / tempo * (1 - 0.3 * dunkel));   // starke Gruppe, Nacht: kürzere Ruhe
      if (this.t >= this.dauer && !schwach) this.wechsel('aufbau');
    } else if (this.phase === 'aufbau') {
      if (schwach) this.wechsel('erholen');
      else if (this.t >= AUFBAU_S / tempo) { this.wechsel('welle'); neueWelle = true; }
    } else if (this.phase === 'welle') {
      this.dauer ??= (20 + 35 * lage.kraft) * tempo * (1 + 0.2 * dunkel);
      if (this.t >= this.dauer || (schwach && this.t >= WELLE_MIN)) this.wechsel('erholen');
    } else if ((this.t >= ERHOLEN_MIN / tempo && !schwach && lage.kraft >= ERHOLT) || this.t >= ERHOLEN_MAX / tempo) this.wechsel('ruhe');
    const g = wert(ki, 'regieGroesse'), W = {
      ruhe: { spawn: 0.8, hordeRate: 0.7 }, aufbau: { spawn: 1, hordeRate: 1 },
      welle: { spawn: 1 + 0.4 * g * (0.4 + 0.6 * lage.kraft) * (1 + 0.3 * dunkel), hordeRate: 1.6 }, erholen: { spawn: 0.55, hordeRate: 0 },
    }[this.phase];
    return (this.werte = { phase: this.phase, ...W, hordeGroesse: (0.55 + 0.65 * lage.kraft) * g, neueWelle, kraft: lage.kraft });
  }
}
