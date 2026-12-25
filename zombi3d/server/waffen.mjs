// Waffen- und Munitionszustand eines Spielers (Lauf.w, siehe gemeinsam/waffen.mjs neueWaffen): zwei Waffenplätze + Faust, Magazin, Vorrat je Munitionsart,
// Feuerpause, Nachladen, Waffenkiste am Safehouse. Alles Sekunden-Zähler, damit Tests mit festem dt arbeiten. Der Client bekommt den eigenen Stand
// als Nachricht 'waffen' (ausgabe) – er steht nicht im Schema, nur die aktive Waffe (Spieler.waffe).
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { wirkung } from '../gemeinsam/faehigkeiten.mjs';
import { WAFFEN, MUNITION_MAX, MUNITIONSARTEN, UNTERLAUF } from '../gemeinsam/waffen.mjs';
import { funkAktiv } from '../gemeinsam/sprache_regeln.mjs';

// 25.12. AK-74 mit GP-30: der Platz behält das Gewehr { art, mag }; ist auf den Granatwerfer umgeschaltet (gp), schießt und lädt man p.werfer = { art: 'gp30', mag }
export const waffeAmPlatz = p => (p?.gp && p.werfer ? p.werfer : p ?? null);
export const aktiveWaffe = l => (l.w.aktiv ? waffeAmPlatz(l.w.plaetze[l.w.aktiv - 1]) : null);
export function werferSchalten(l) {
  const w = l.w, p = w.aktiv ? w.plaetze[w.aktiv - 1] : null, art = UNTERLAUF[p?.art]; if (!art) return false;
  p.werfer ??= { art, mag: 0 }; p.gp = !p.gp; w.nachladenT = 0; w.feuerT = Math.max(w.feuerT, 0.35); w.aenderung = true; return true;
}

export function waffeWechseln(l, platz) {
  const w = l.w; platz = platz | 0;
  if (platz < 0 || platz > 2 || platz === w.aktiv || (platz && !w.plaetze[platz - 1])) return false;
  w.aktiv = platz; w.nachladenT = 0; w.feuerT = Math.max(w.feuerT, 0.3); w.aenderung = true;   // kurze Pause nach dem Ziehen
  return true;
}

// Feuerpause mit Toleranz (0.14.0): Die Zähler laufen im 50-ms-Takt, der Client feuert aber nach seiner eigenen Uhr – bei Dauerfeuer kam jeder Schuss, der im Takt vor
// dem Ablauf eintraf, zu früh und wurde abgelehnt (die Magazinanzeige lief voraus). Darum zählt die seit dem letzten Takt vergangene Zeit `seit` (s) mit, und ein Schuss darf
// bis FEUER_TOLERANZ zu früh kommen (Netzschwankung). Die zu früh genommene Zeit wird auf die nächste Pause aufgeschlagen: im Mittel bleibt es genau bei der Feuerrate.
export const FEUER_TOLERANZ = 0.08;   // s
const restPause = (l, seit) => Math.max(0, l.w.feuerT - seit);
// 'ok' | 'keine' (Faust) | 'nachladen' | 'pause' | 'leer'
export function schussErlaubt(l, seit = 0) {
  const a = aktiveWaffe(l); if (!a) return 'keine';
  if (l.w.nachladenT > 0) return 'nachladen';
  if (restPause(l, seit) > FEUER_TOLERANZ) return 'pause';
  return a.mag > 0 ? 'ok' : 'leer';
}
export function schussAbziehen(l, seit = 0, rnd = Math.random) {
  const a = aktiveWaffe(l), frei = WAFFEN[a.art].rakete ? 0 : wirkung.schussFrei(l.st); if (!(frei > 0 && rnd() < frei)) a.mag--;   // Stärke „Zielen“: manchmal kostet der Schuss keine Munition; 0.99.147 Panzerfaust/RPG nie gratis (sonst schösse sie ohne Nachladen noch einmal)
  l.w.feuerT = WAFFEN[a.art].pause + restPause(l, seit) + seit; l.w.schussNr++; l.w.aenderung = true;   // + seit: der nächste Takt zieht die ganze Taktdauer ab
}

// Nachladen beginnen; liefert die Dauer in s (0 = nicht möglich: Magazin voll, kein Vorrat, schon beim Nachladen)
export function nachladenStarten(l) {
  const a = aktiveWaffe(l); if (!a || l.w.nachladenT > 0) return 0;
  const wd = WAFFEN[a.art];
  if (a.mag >= wd.magazin || (l.w.munition[wd.munition] ?? 0) <= 0) return 0;
  const d = wd.nachlade * (1 - (wd.rakete ? vt(l.vt, 'pza', 'rakete') : vt(l.vt, 'schiessen', 'nachladen')));   // 14.12. Ausbildung Panzerabwehr bzw. Schießen
  l.w.nachladenT = d; l.w.aenderung = true;
  return d;
}

// Zähler laufen lassen; ist das Nachladen zu Ende, wandert Munition aus dem Vorrat ins Magazin.
// 0.84.2 Panzerfaust/RPG (Magazin 1) laden nach dem Schuss von selbst nach (seit 0.99.25 sofort). Rückgabe: Nachladedauer, wenn es so begann, sonst 0
export function waffenSchritt(l, dt) {
  const w = l.w; w.feuerT -= dt;
  let selbst = 0; const ak = aktiveWaffe(l);
  if (ak && WAFFEN[ak.art]?.rakete && ak.mag <= 0 && w.nachladenT <= 0 && !l.unten) selbst = nachladenStarten(l);   // 0.99.25 Gregor: sofort nach dem Schuss, nicht erst nach der Feuerpause
  if (w.nachladenT > 0 && (w.nachladenT -= dt) <= 0) {
    w.nachladenT = 0; const a = aktiveWaffe(l);
    if (a) { const wd = WAFFEN[a.art], nimm = Math.min(wd.magazin - a.mag, w.munition[wd.munition]); a.mag += nimm; w.munition[wd.munition] -= nimm; }
    w.aenderung = true;
  }
  return selbst;
}

export function munitionGeben(l, art, n) { l.w.munition[art] = Math.min(MUNITION_MAX, (l.w.munition[art] ?? 0) + n); l.w.aenderung = true; }   // Vorrat = Gegenstände im Inventar (Platzgrenze gilt zusätzlich)

export const ausgabe = l => ({ fk: funkAktiv(l), a: l.w.aktiv, p: l.w.plaetze.map(p => p && (UNTERLAUF[p.art] ? [p.art, p.mag, p.gp ? 1 : 0, p.werfer?.mag ?? 0] : [p.art, p.mag])), nk: l.w.nahkampf, dp: l.w.daempfer ? 1 : 0, we: l.w.weste ? [l.w.weste.id, Math.ceil(l.w.weste.halt)] : null, he: l.w.helm ? [l.w.helm.id, Math.ceil(l.w.helm.halt)] : null, g: [l.inv?.zaehle('granate') ?? 0, l.inv?.zaehle('molotow') ?? 0], m: Object.fromEntries(MUNITIONSARTEN.map(k => [k, l.w.munition[k]])), n: l.w.nachladenT });
