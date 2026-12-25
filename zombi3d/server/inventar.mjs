// Inventar eines Spielers (nur auf dem Server; der Client bekommt den eigenen Stand als Nachricht 'inv'): Plätze mit Stapeln, Tragegrenze, Rucksack.
// Platz = { id, n, mag? } (Waffen: n = 1, mag = Schuss im Magazin). Stapelgröße je Gegenstand (gemeinsam/gegenstaende.mjs). Munition liegt hier als Gegenstände
// (mun_pistole …): `bindeMunition` macht `lauf.w.munition[art]` zu einer Sicht auf diese Vorräte, damit Nachladen/Schießen unverändert funktionieren.
import { TRAG_PLAETZE, RUCKSACK_PLAETZE, GEGENSTAENDE, stapelMax, munitionsItem } from '../gemeinsam/gegenstaende.mjs';
import { MUNITIONSARTEN, WAFFEN } from '../gemeinsam/waffen.mjs';

export class Inventar {
  constructor(basis = TRAG_PLAETZE) { this.plaetze = []; this.basis = basis; this.rucksack = false; this.zusatz = 0; this.geaendert = true; }   // zusatz: Plätze durch die Stärke „Tragen“
  get max() { return this.basis + this.zusatz + (this.rucksack ? RUCKSACK_PLAETZE - TRAG_PLAETZE : 0); }
  zaehle(id) { let n = 0; for (const p of this.plaetze) if (p.id === id) n += p.n; return n; }
  // Wie viele Stück von id passen noch hinein?
  platzFuer(id) {
    const m = stapelMax(id); let n = Math.max(0, this.max - this.plaetze.length) * m;
    if (GEGENSTAENDE[id]?.typ === 'tasche' && !this.rucksack) n += 1;   // eine Tasche wird ohne Platz sofort angelegt
    for (const p of this.plaetze) if (p.id === id && p.mag === undefined) n += m - p.n;
    return n;
  }
  // n Stück hineinlegen (erst vorhandene Stapel füllen); liefert die Zahl wirklich abgelegter Stück. mag: nur für Waffen.
  hinzu(id, n = 1, mag) {
    if (!GEGENSTAENDE[id] || n < 1) return 0;
    const m = stapelMax(id); let rest = n;
    // Größere Tasche (Rucksack) wird sofort angelegt, wenn noch keine getragen wird (0.15.1, Gregors Wunsch) – egal ob aus Behälter, vom Boden oder als Belohnung
    if (GEGENSTAENDE[id].typ === 'tasche' && !this.rucksack) { this.rucksack = true; this.angelegt = `${GEGENSTAENDE[id].name} angelegt: ${this.max} Plätze`; this.geaendert = true; rest--; if (rest <= 0) return n; }
    if (mag === undefined) for (const p of this.plaetze) { if (p.id !== id || p.mag !== undefined || rest <= 0) continue; const z = Math.min(m - p.n, rest); p.n += z; rest -= z; }
    while (rest > 0 && this.plaetze.length < this.max) { const z = Math.min(m, rest); this.plaetze.push(mag === undefined ? { id, n: z } : { id, n: 1, mag }); rest -= z; }
    if (rest < n) this.geaendert = true;
    return n - rest;
  }
  // bis zu n Stück von Platz i herausnehmen → { id, n, mag? } oder null
  nimm(i, n = Infinity) {
    const p = this.plaetze[i]; if (!p) return null;
    const z = Math.min(n, p.n), aus = { id: p.id, n: z }; if (p.mag !== undefined) aus.mag = p.mag;
    if (z >= p.n) this.plaetze.splice(i, 1); else p.n -= z;
    this.geaendert = true; return aus;
  }
  // Stück einer Art entfernen (über mehrere Stapel); liefert, wie viel entfernt wurde
  entferne(id, n) {
    let rest = n;
    for (let i = this.plaetze.length - 1; i >= 0 && rest > 0; i--) { const p = this.plaetze[i]; if (p.id !== id) continue; const z = Math.min(p.n, rest); p.n -= z; rest -= z; if (p.n <= 0) this.plaetze.splice(i, 1); }
    if (rest < n) this.geaendert = true;
    return n - rest;
  }
  ausgabe() { return { p: this.plaetze.map(p => (p.mag === undefined ? [p.id, p.n] : [p.id, p.n, p.mag])), max: this.max, r: this.rucksack ? 1 : 0 }; }
  speichern() { return { p: this.plaetze.map(p => ({ ...p })), r: this.rucksack }; }
  laden(d) {
    this.plaetze = []; this.rucksack = !!d?.r;
    for (const p of d?.p ?? []) if (GEGENSTAENDE[p.id] && Number.isFinite(p.n) && p.n > 0) this.plaetze.push({ id: p.id, n: Math.min(p.n | 0, stapelMax(p.id)), ...(p.mag !== undefined ? { mag: Math.min(p.mag | 0, WAFFEN[p.id]?.magazin ?? Infinity) } : {}) });
    this.geaendert = true;
  }
}

// lauf.w.munition[art] wird zur Sicht auf die Munitionsgegenstände im Inventar (lesen = zählen, schreiben = hinzufügen/entfernen; was nicht mehr passt, geht verloren)
export function bindeMunition(lauf) {
  const start = lauf.w.munition, ziel = {};
  for (const art of MUNITIONSARTEN) {
    const id = munitionsItem(art);
    Object.defineProperty(ziel, art, { enumerable: true, get: () => lauf.inv.zaehle(id), set: v => { const jetzt = lauf.inv.zaehle(id); v = Math.max(0, Math.floor(v)); if (v < jetzt) lauf.inv.entferne(id, jetzt - v); else if (v > jetzt) lauf.inv.hinzu(id, v - jetzt); lauf.w.aenderung = true; } });
  }
  lauf.w.munition = ziel;
  for (const art of MUNITIONSARTEN) if (start?.[art] > 0) ziel[art] = start[art];
}
