// Begrenzte Munition für Fahrzeuge mit menschlichem Schützen (Regel: gemeinsam/fahrzeugmunition.mjs). Vom Fahrsystem (server/fahren.mjs) aufgerufen.
// Server → Client: 'fzmun' [Fahrzeug k, bereit, gesamt, Umladen s, Aufmunitionieren % (−1 aus)] nur an die Insassen, nur bei Änderung.
import { munKann, munSchuss, munSchritt, munAnzeige, munMax, MUN_RADIUS, MUN_STEHT } from '../gemeinsam/fahrzeugmunition.mjs';

// ALLE festen Ladestellen einer Seite: [{ x, z, r, name }]. Hier ergänzen, wenn es neue Orte gibt.
export function ladestellen(raum, seite) {
  const r = MUN_RADIUS, liste = [];
  if (seite === 'n') { const g = raum.gegner; if (g?.an) { const p = g.startN(0); if (p) liste.push({ x: p.x, z: p.z, r, name: 'Sammelpunkt' }); } return liste; }
  const sp = raum.stuetzpunkt;   // (a) Kaufland-Stützpunkt: bei den Munitionskisten und den Lkw
  if (sp?.aufgebaut) {
    for (const k of sp.lager?.kisten ?? []) if (k.art === 'mun') liste.push({ x: k.x, z: k.z, r, name: 'Stützpunkt' });
    for (const m of sp.fz ?? []) if (m.rolle === 'lkw') { const f = raum.fahr?.liste[m.k]; if (f && !f.platt) liste.push({ x: f.x, z: f.z, r, name: 'Stützpunkt' }); }
  }
  const mil = raum.militaer;   // (b) BW-Posten an den Ausfallstraßen (nicht die gefallenen)
  (raum.welt.grenze?.posten ?? []).forEach((p, i) => { if (!mil?.gefallen?.has(i) && Number.isFinite(p.x)) liste.push({ x: p.x, z: p.z, r, name: 'Posten' }); });
  for (const a of raum.aufgaben?.liste ?? []) {   // (c) Nachschub-Lkw der Aufträge, solange er (angekommen) steht
    const f = a.art === 'halten' ? a.d?.lkw?.f : null;
    if (f && !f.platt && a.d.entladen && Math.abs(f.v) < MUN_STEHT && !f.kolonne) liste.push({ x: f.x, z: f.z, r, name: 'Nachschub' });
  }
  return liste;
}
export const anLadestelle = (raum, seite, x, z) => ladestellen(raum, seite).some(s => Math.hypot(s.x - x, s.z - z) <= s.r);

// menschliche Insassen (Bots und KI zählen nicht)
export const menschen = (raum, f) => f.insassen.filter(sid => { const l = raum.lauf.get(sid); return l && !l.bot; });

// vor dem Schuss: darf der Schütze? KI/Bots immer. Sonst Hinweis bei leerem Vorrat (höchstens alle 6 s). Zieht beim Erfolg ab.
export function schussPruefen(raum, f, sid, melde) {
  const m = f.mun, l = raum.lauf.get(sid); if (!m || !l || l.bot) return true;
  const k = munKann(m);
  if (k === 'leer') { if (!(f.munHinweisT > 0)) { f.munHinweisT = 6; melde(sid, (l.seite ?? 'bw') === 'n' ? 'Munition leer – Aufmunitionieren am Sammelpunkt' : 'Munition leer – Aufmunitionieren am Stützpunkt oder BW-Posten'); } return false; }
  if (k === 'umladen') return false;   // die Anzeige zeigt „Umladen … s“, kein Hinweis-Spam
  munSchuss(m); f.munKey = null; return true;
}

// je Takt und besetztem Fahrzeug: Umladen, Aufmunitionieren, Übertragung bei Änderung
export function munTakt(raum, f, dt) {
  const m = f.mun; if (!m) return;
  if (f.munHinweisT > 0) f.munHinweisT -= dt;
  const hum = menschen(raum, f); if (!hum.length) { m.ladend = false; return; }
  const steht = Math.abs(f.v) < MUN_STEHT && !f.platt, seite = raum.lauf.get(f.insassen[1] ?? f.insassen[0])?.seite ?? 'bw';
  munSchritt(m, f.art, dt, steht, steht && m.gesamt < munMax(f.art) && anLadestelle(raum, seite, f.x, f.z));
  const a = munAnzeige(m, f.art), key = a.join(','); if (key === f.munKey) return;
  f.munKey = key; for (const sid of hum) raum.clientSenden(sid, 'fzmun', [f.k, ...a]);
}
