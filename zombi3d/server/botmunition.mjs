// 20.12. Gregor (Bild: zwei Bots im Haus mit erhobenen Fäusten): „die soldaten halten kein Gewehr!?“ – im Krieg hatten Bots nach dem Verschießen ihrer Munition
// nur noch die Fäuste. Jetzt holen sie Nachschub: (1) ein Kamerad in der Nähe gibt ein Magazin ab (Bot mit genug Reserve, BW-Soldat – die tragen genug), (2) sonst sucht
// der Bot den Boden weiter ab als sonst (Waffen und Munition gefallener Feinde, server/botbeute.mjs, umweg × MUNITION.suche), (3) sonst geht er zum nächsten Kameraden
// und bleibt dort, statt mit den Fäusten in den Kampf zu laufen. Einmal je Knappheit meldet er „Keine Munition!“.
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { tx } from './botplan.mjs';

export const MUNITION = Object.freeze({ knapp: 1, uebergabe: 2.5, reichweite: 60, abgeben: 2, geben: 1, soldatGibt: 3, suche: 4, pause: 4 });
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const krieg = raum => raum.einst.spielart === 'gefecht';

// Hauptwaffe (Platz 2, sonst 1) und wie viele Schuss der Bot dafür noch hat
function hauptwaffe(l) {
  const p = l.w.plaetze[1] ?? (l.w.plaetze[0] && !WAFFEN[l.w.plaetze[0].art]?.rakete ? l.w.plaetze[0] : null); if (!p) return null;
  const art = WAFFEN[p.art]?.munition; if (!art) return null;
  return { p, art, mag: WAFFEN[p.art].magazin, hat: p.mag + (l.w.munition[art] ?? 0), reserve: l.w.munition[art] ?? 0 };
}
export const munitionKnapp = l => { const h = hauptwaffe(l); return !!h && h.reserve < h.mag * MUNITION.knapp; };
export const ohneMunition = l => { const h = hauptwaffe(l); return !h || h.hat <= 0; };

// Kameraden, die abgeben können: [{ o, x, z, ebene, gib(n), name }]
function geber(raum, sid, l, art) {
  const aus = [], eb = l.ebene ?? 0;
  for (const [s, q] of raum.bots.botListe()) {
    if (s === sid || q.unten || (q.ebene ?? 0) !== eb || (q.seite ?? 'bw') !== (l.seite ?? 'bw')) continue;
    const h = hauptwaffe(q); if (!h || h.art !== art || h.reserve < h.mag * MUNITION.abgeben) continue;
    aus.push({ x: q.x, z: q.z, ebene: eb, n: h.mag * MUNITION.geben, nehmen: n => { q.w.munition[art] = q.w.munition[art] - n; q.inv.geaendert = true; } });
  }
  if ((l.seite ?? 'bw') === 'bw' && art === 'gewehr') for (const z of raum.zombies?.liste.values() ?? []) {
    if (!z.soldat || z.tot || z.gefangen || z.seite !== 'bw' || (z.ebene ?? 0) !== eb || z.reiter) continue;
    aus.push({ x: z.x, z: z.z, ebene: eb, n: 30 * MUNITION.soldatGibt, nehmen: () => {} });   // Soldaten tragen genug (ihre Munition zählt das Spiel nicht)
  }
  for (const p of raum.nachschub?.punkte ?? []) if (eb === 0 && p.seite === (l.seite ?? 'bw') && !(p.landet > raum.nachschub.zeit)) aus.push({ x: p.x, z: p.z, ebene: 0, n: 120, nehmen: () => {} });   // 21.12. Munitionspunkte (server/nachschub.mjs)
  return aus;
}

// Ein Denk-Takt (Krieg): true = entschieden (b.tun gesetzt). Wird vor dem Nahkampf aufgerufen, wenn die Hauptwaffe leer ist, und in Ruhe, wenn die Reserve knapp ist.
export function munitionHolen(raum, sid, l, b, mensch, ruhe) {
  if (!krieg(raum) || l.unten || l.aktion || l.fz != null || b.befehl) { b.munSuche = false; return false; }
  const h = hauptwaffe(l), leer = !h || h.hat <= 0;
  if (!h || (!leer && !(ruhe && h.reserve < h.mag * MUNITION.knapp))) { b.munSuche = false; b.munGemeldet = false; return false; }
  const jetzt = raum.bots.zeit;
  if (leer && !b.munGemeldet) { b.munGemeldet = true; raum.bots.sagen(sid, tx(b, 'Keine Munition!', 'Out of ammo!'), true); }
  if ((b.munPause ?? 0) > jetzt) return leer && bleibBei(raum, l, b, mensch);
  let best = null, bd = MUNITION.reichweite;
  for (const g of geber(raum, sid, l, h.art)) { const d = abstand(g, l); if (d < bd) { bd = d; best = g; } }
  if (best && bd <= MUNITION.uebergabe) {
    best.nehmen(best.n); l.w.munition[h.art] = (l.w.munition[h.art] ?? 0) + best.n; l.inv.geaendert = true; l.w.aenderung = true;
    b.munPause = jetzt + MUNITION.pause; b.munSuche = false; b.munGemeldet = false; b.versorgtBis = 0;
    raum.bots.sagen(sid, tx(b, 'Danke, hab wieder Munition.', 'Thanks, got ammo again.'));
    return false;
  }
  b.munSuche = true;   // beuteSchritt sucht weiter (Munition und Waffen am Boden)
  if (best && (leer || ruhe)) { b.tun = { key: 'munition', ziel: { x: best.x, z: best.z, ebene: best.ebene }, halt: MUNITION.uebergabe - 0.6, rennen: bd > 6 }; return true; }
  return leer && bleibBei(raum, l, b, mensch);
}
// ohne Munition und ohne Geber: beim Menschen bleiben (hinter ihm), nicht mit den Fäusten nach vorn
function bleibBei(raum, l, b, mensch) {
  const m = mensch?.l ?? mensch; if (!m || !Number.isFinite(m.x)) return false;
  const d = abstand(m, l); if (d < 4) { b.tun = null; return true; }
  const w = m.blick ?? 0; b.tun = { key: 'munition', ziel: { x: m.x - Math.sin(w) * 2.5, z: m.z - Math.cos(w) * 2.5, ebene: m.ebene ?? 0 }, halt: 1.5, rennen: d > 8 };
  return true;
}
