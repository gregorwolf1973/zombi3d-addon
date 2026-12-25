// Begrenzte Munition für Fahrzeuge mit menschlichem Schützen (Regel: gemeinsam/fahrzeugmunition.mjs). Vom Fahrsystem (server/fahren.mjs) aufgerufen.
// Server → Client: 'fzmun' [Fahrzeug k, bereit, gesamt, Umladen s, Aufmunitionieren % (−1 aus)] nur an die Insassen, nur bei Änderung; mit Bord-MG (gemeinsam/bordmg.mjs) danach [Kasten, gesamt, neuer Kasten s].
import { munKann, munSchuss, munSchritt, munAnzeige, munFehlt, MUN_RADIUS, MUN_STEHT } from '../gemeinsam/fahrzeugmunition.mjs';
import { mgAnzeige } from '../gemeinsam/bordmg.mjs';
import { MUNLKW } from '../gemeinsam/munlkw.mjs';
import { munMax } from '../gemeinsam/fahrzeugmunition.mjs';
import { himmel } from '../gemeinsam/nachschub.mjs';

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
  const lkw = raum.munLkw?.stelle?.(); if (lkw) liste.push({ ...lkw, r, name: 'Munitions-Lkw' });   // (d) 25.12. gerufener Munitions-Lkw (Taste 6)
  for (const q of raum.transportflug?.palettenListe ?? []) liste.push({ x: q.x, z: q.z, r, name: 'A400M-Paletten' });   // (e) Paletten der gelandeten Maschinen
  for (const v of raum.vorposten?.liste ?? []) if (v.art === 'stuetzpunkt' && v.kiste) liste.push({ x: v.kiste.x, z: v.kiste.z, r, name: 'Vorposten' });   // (f) Stützpunkt eines gelandeten Trupps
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
  if (k === 'leer') { if (!(f.munHinweisT > 0)) { f.munHinweisT = 6; melde(sid, (l.seite ?? 'bw') === 'n' ? 'Munition leer – Aufmunitionieren am Sammelpunkt' : 'Munition leer – Taste 6 ruft den Munitions-Lkw'); } return false; }
  if (k === 'umladen') return false;   // die Anzeige zeigt „Umladen … s“, kein Hinweis-Spam
  munSchuss(m); f.munKey = null; return true;
}

// je Takt und besetztem Fahrzeug: Umladen, Aufmunitionieren, Übertragung bei Änderung
export function munTakt(raum, f, dt) {
  const m = f.mun; if (!m) return;
  if (f.munHinweisT > 0) f.munHinweisT -= dt;
  const hum = menschen(raum, f); if (!hum.length) { m.ladend = false; return; }
  const steht = Math.abs(f.v) < MUN_STEHT && !f.platt, seite = raum.lauf.get(f.insassen[1] ?? f.insassen[0])?.seite ?? 'bw';
  munSchritt(m, f.art, dt, steht, steht && munFehlt(m, f.art) && anLadestelle(raum, seite, f.x, f.z));
  stellenMelden(raum, f, hum, seite, dt);
  const a = [...munAnzeige(m, f.art), ...mgAnzeige(m.mg)], key = a.join(','); if (key === f.munKey) return;
  f.munKey = key; for (const sid of hum) raum.clientSenden(sid, 'fzmun', [f.k, ...a]);
}

// 25.12. Wege zur nächsten Ladestelle: alle 2 s an die Insassen 'fzlade' [[x cm, z cm, Name], …] (nah beieinander liegende zusammengefasst), nur bei Änderung; dazu ein Hinweis, wenn die Kanonenmunition knapp wird
function stellenMelden(raum, f, hum, seite, dt) {
  if ((f.ladeT = (f.ladeT ?? 0) - dt) > 0) return; f.ladeT = 2; const orte = [];
  for (const s of ladestellen(raum, seite)) if (!orte.some(o => o.name === s.name && Math.hypot(o.x - s.x, o.z - s.z) < 60)) orte.push(s);
  const key = orte.map(o => `${o.name}${Math.round(o.x / 4)},${Math.round(o.z / 4)}`).join(';'), liste = orte.map(o => [Math.round(o.x * 100), Math.round(o.z * 100), o.name]);
  for (const sid of hum) { const l = raum.lauf.get(sid); if (l.ladeKey === f.k + key) continue; l.ladeKey = f.k + key; raum.clientSenden(sid, 'fzlade', liste); }
  const m = f.mun, anteil = m.gesamt / munMax(f.art); if (anteil > MUNLKW.knapp || m.ladend || (f.knappT = (f.knappT ?? 0) - 2) > 0) return; f.knappT = MUNLKW.hinweis;
  const n = orte.map(o => ({ o, d: Math.hypot(o.x - f.x, o.z - f.z) })).sort((p, q) => p.d - q.d)[0], lkw = seite === 'bw' && raum.einst.spielart === 'gefecht' && raum.munLkw && !raum.munLkw.t && !(raum.munLkw.sperre > 0);
  const text = `Munition knapp: noch ${Math.round(anteil * 100)} %${n ? ` – ${n.o.name} ${Math.round(n.d / 10) * 10} m im ${himmel(n.o.x - f.x, n.o.z - f.z)}` : ''}${lkw ? ' – Taste 6: Munitions-Lkw rufen' : ''}`;
  for (const sid of hum) raum.clientSenden(sid, 'meldung', text);
}
