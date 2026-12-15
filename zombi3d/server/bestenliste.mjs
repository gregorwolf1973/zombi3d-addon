// P3: dauerhafte Bestenliste – je Spielername das beste Ergebnis eines Spiels; gespeichert werden nur Name und Punkte (bestenliste.json im Datenordner).
import { jsonLesen, jsonSchreiben, nameSauber, nameSchluessel, festhalten, zuSpeichern } from './jsonspeicher.mjs';

export const BESTEN_MAX = 100;
const punkteGueltig = p => Number.isFinite(p) && p > 0;

export class Bestenliste {
  constructor(datei = null, darf = null) {
    this.datei = datei; this.darf = darf; this.liste = new Map();   // Schlüssel → { name, punkte }
    for (const e of jsonLesen(datei)?.liste ?? []) this.eintragen(e?.name, Number(e?.punkte));
    this.fest = festhalten(this.liste);
  }
  eintragen(name, punkte) {
    const n = nameSauber(name), k = nameSchluessel(name), p = Math.min(1e9, Math.floor(punkte));
    if (!n || !punkteGueltig(p) || (this.liste.get(k)?.punkte ?? 0) >= p) return false;
    this.liste.set(k, { name: n, punkte: p });
    if (this.liste.size > BESTEN_MAX) { const klein = [...this.liste].sort((a, b) => a[1].punkte - b[1].punkte)[0][0]; this.liste.delete(klein); if (klein === k) return false; }
    return true;
  }
  // mehrere auf einmal [[name, punkte]]; schreibt nur, wenn sich etwas verbessert hat
  melden(paare) {
    let neu = false; for (const [n, p] of paare) neu = this.eintragen(n, p) || neu;
    if (neu) this.speichern();
    return neu;
  }
  oben(n = BESTEN_MAX) { return [...this.liste.values()].sort((a, b) => b.punkte - a.punkte || a.name.localeCompare(b.name, 'de')).slice(0, n); }
  leeren() { this.liste.clear(); this.fest.clear(); this.speichern(); }
  vergessen(name) { const k = nameSchluessel(name); this.liste.delete(k); this.fest.delete(k); this.speichern(); }   // Konto gelöscht
  speichern() { jsonSchreiben(this.datei, { liste: zuSpeichern(this.liste, this.fest, this.darf).sort((a, b) => b.punkte - a.punkte) }); }
}
