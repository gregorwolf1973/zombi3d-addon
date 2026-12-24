// 16.12.2026 Gregor: 30 % mehr Autos, darunter das Stufenheck mit Türen zum Öffnen (Daten: gemeinsam/zusatzautos_daten.mjs, tools/zusatzautos_bauen.mjs).
// Server UND Client gleich: ganz hinten an die Autoliste angehängt (nach Bussen und Anhängern), damit die Indizes und Kofferraum-Ids aller übrigen Autos und gespeicherter Welten bleiben.
// Aufgerufen nach mitSchraegenAutos (die Plätze sind geprüft und bleiben, wie sie sind). offen: Türen, die dauerhaft offen stehen (Bits wie TUEREN).
import { ZUSATZAUTOS as ERZEUGT } from './zusatzautos_daten.mjs';
import { KM_AUTOS } from './kaufmarkt.mjs';   // Autos auf dem Parkplatz des Kaufmarkts
export const ZUSATZAUTOS = [...ERZEUGT, ...KM_AUTOS];
export const TUEREN = ['tuer_vl', 'tuer_vr', 'tuer_hl', 'tuer_hr', 'kofferraum'];   // Bit 1 << Index
export const mitZusatzAutos = autos => [...autos, ...ZUSATZAUTOS.map(([x, z, w, art, offen]) => ({ x, z, w, typ: 0, art, offen }))];
// Kofferräume dazu: Id a<Index> wie bei den übrigen Autos (so fährt er mit); autos = fertige Liste
export const zusatzBehaelter = autos => ZUSATZAUTOS.map((_, i) => { const k = autos.length - ZUSATZAUTOS.length + i, a = autos[k]; return { id: 'a' + k, art: 'auto', x: a.x, z: a.z, b: a.w }; });   // 23.12. Lage aus der Liste, nicht aus den Daten: rückt das Auto vom Zaun weg (gemeinsam/autozaun.mjs), blieb der Kofferraum bis 1,6 m daneben liegen
// 16.12. Kofferräume dem richtigen Auto geben. In behaelter.json stammen die Ids a<Index> aus einer früheren Autozählung (464 von 499 zeigten auf ein fremdes Auto), und Autos, die in
// Parkbuchten rücken oder schräg stehen, ließen ihren Kofferraum am alten Platz zurück. Zuordnung über den ursprünglichen Platz (vorher = [[x, z], …] vor dem Umstellen), Rest: nächstes ziviles
// Auto ohne Kofferraum. Danach Id = Index des Autos, Lage = Auto. Server und Client gleich.
const OHNE = new Set(['bus', 'leopard', 'marder', 'unimog']);
export const autoPlaetze = autos => autos.map(a => [a.x, a.z]);
export function kofferraeumeZuordnen(behaelter, vorher, autos) {
  const belegt = new Set(), naechstes = (b, orte, weit) => { let k = -1, bd = weit; orte.forEach(([x, z], i) => { if (belegt.has(i) || OHNE.has(autos[i].art)) return; const d = Math.hypot(x - b.x, z - b.z); if (d < bd) { bd = d; k = i; } }); return k; };
  const koffer = behaelter.filter(b => b.art === 'auto'), wem = new Map(), dran = (b, k) => { if (k >= 0) { belegt.add(k); wem.set(b, k); } };
  for (const b of koffer) dran(b, naechstes(b, vorher, 0.6));
  for (const b of koffer) if (!wem.has(b)) dran(b, naechstes(b, vorher, 120));
  return behaelter.flatMap(b => { if (b.art !== 'auto') return [b]; const k = wem.get(b); if (k === undefined) return []; const a = autos[k]; return [{ ...b, id: 'a' + k, x: a.x, z: a.z, b: a.w }]; });
}
