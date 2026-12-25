// Schleppen (22.12. Bergepanzer Büffel): Zug und Last hängen an einer starren Stange – dieselbe Rechnung auf dem Server (server/schleppen.mjs) und im Client
// (client/fahrnetz.mjs legt die Last an den gezeigten Zug, client/fahrzeugdarstellung.mjs zeichnet die Stange zwischen heck und bug).
import { FAHRZEUGE } from './fahrzeuge.mjs';
const winkelDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// Bits des Netzfelds `teile` (server/fahrschema.mjs)
export const TEIL = { SCHILD: 1, STANGE: 2, KRAN: 4, LIEGT: 8, FEST: 16, KETTE: 32 };   // 24.12. FEST: im Schlamm eingesunken, KETTE: rechte Kette gerissen (client/schlammloch.mjs)
// 23.12. als Wrack an die Stange (alles andere schiebt der Büffel mit dem Schild)
export const PANZERWRACK = new Set(['leopard', 'marder', 'puma', 'boxer', 'bueffel', 'pzh', 't80', 'btr82', 'buk', 'haubitze', 'lynx']);
export const SCHLEPP = {
  stange: 1.6,            // m zwischen Kupplung am Zug und Ösen an der Last
  vmax: 15 / 3.6,         // m/s beim Schleppen
  knick: 1.3, knickRueck: 0.9,   // größter Winkel zwischen Zug und Last (rad), vorwärts / zurück
  kuppeln: 0.45, weit: 4.5,      // m über der Stangenlänge: selbst ankuppeln beim Zurücksetzen / anhaengen() überhaupt
  winkel: 0.7,            // so schräg darf man beim Ankuppeln stehen (rad)
};
// Kupplungspunkte längs der Fahrzeugmitte (m, vorn +) und Höhe über dem Boden: am Modell gemessen
const HECK = { bueffel: -4.25 }, BUG = { leopard: 2.75, bueffel: 4.0 }, HOCH = { bueffel: 1.15, leopard: 1.1 };
export const heckVor = art => HECK[art] ?? (FAHRZEUGE[art].kv ?? 0) - (FAHRZEUGE[art].kl ?? FAHRZEUGE[art].l) / 2;
export const bugVor = art => BUG[art] ?? (FAHRZEUGE[art].kv ?? 0) + (FAHRZEUGE[art].kl ?? FAHRZEUGE[art].l) / 2;
export const kupplungHoehe = art => HOCH[art] ?? 1.1;
const punkt = (f, vor) => ({ x: f.x + Math.sin(f.w) * vor, z: f.z + Math.cos(f.w) * vor });
export const heckPunkt = f => punkt(f, heckVor(f.art));
export const bugPunkt = f => punkt(f, bugVor(f.art));
export const kupplungsAbstand = (zug, last) => { const a = heckPunkt(zug), b = bugPunkt(last); return Math.hypot(a.x - b.x, a.z - b.z); };

// Lage der Last mit Richtung w hinter dem Zug: die Stange ist gerade und hat genau ihre Länge → { x, z, w }
export function anordnen(zug, art, w) {
  const a = heckPunkt(zug), v = SCHLEPP.stange + bugVor(art);
  return { x: a.x - Math.sin(w) * v, z: a.z - Math.cos(w) * v, w };
}
// Ein Schritt nach der Bewegung des Zugs. Vorwärts läuft die Last nach (die Ketten rutschen nicht seitwärts: sie dreht um die Wannenmitte auf die Kupplung zu),
// zurück richtet sie sich allmählich zum Zug aus (ein geschobener Anhänger knickte sonst sofort quer). ds = gefahrener Weg des Zugs in m.
export function nachziehen(zug, last, ds, rueck) {
  const kv = FAHRZEUGE[last.art].kv ?? 0, d = SCHLEPP.stange + bugVor(last.art) - kv, a = heckPunkt(zug);
  let w;
  if (rueck) w = last.w + winkelDiff(last.w, zug.w) * Math.min(1, ds * 2 / d);
  else w = Math.atan2(a.x - (last.x + Math.sin(last.w) * kv), a.z - (last.z + Math.cos(last.w) * kv));
  const max = rueck ? Math.max(SCHLEPP.knickRueck, Math.abs(winkelDiff(zug.w, last.w))) : SCHLEPP.knick, k = winkelDiff(zug.w, w);
  if (Math.abs(k) > max) w = zug.w + Math.sign(k) * max;
  w = ((w % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return anordnen(zug, last.art, w);
}
