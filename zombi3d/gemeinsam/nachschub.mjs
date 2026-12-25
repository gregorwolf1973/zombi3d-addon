// 21.12. Gregor: „Es muss Nachschub geben, mir geht immer wieder die Munition aus, oder ich habe nicht die richtige Waffe dabei.“ Reine Regeln (Server server/nachschub.mjs,
// Client client/nachschubklient.mjs, Tests tests/nachschub.test.mjs).
// 22.12. Gregor: „etwas zu viel Nachschub, außerdem soll der nicht einfach überall rumliegen, sondern gebracht werden. Wird der Trupp erschossen, bleibt der Nachschub dort liegen.
// Trupp 2 Mann, beide mit Rucksack und je 1–2 Waffen, die geduckt laufen, die Munition ablegen und sich wieder verziehen.“ Feste Punkte und Tauschwaffen sind weg;
// Taste 6 ruft einen Trupp der eigenen Seite (alle 4 min), jeder Träger hat eine Füllung (für einen Spieler) dabei. Seite N bekommt dazu ab und zu einen Trupp an die Front.
import { WAFFEN, MG_ARTEN } from './waffen.mjs';

export const NACHSCHUB = Object.freeze({
  reich: 2.2,           // m: so nah füllt E auf
  pause: 8,             // s zwischen zwei Griffen desselben Spielers
  sperre: 240,          // s bis derselbe Spieler wieder rufen kann
  weg: 140,             // m: dort hinter der eigenen Linie (außer Sicht) startet der Trupp
  ankunft: 4,           // m vor dem Rufer legt der Trupp ab
  wartet: 210,          // s: kommt er bis dahin nicht durch, legt er ab, wo er ist
  bleibt: 300,          // s liegt eine Kiste, dann ist sie weg
  abzug: 150,           // s Rückweg höchstens; außer Sicht (sicht m) verschwindet der Trupp
  sicht: 70,
  tempo: 2.1,           // m/s: geduckt, mit Rucksack
  begleiten: 15,        // m: so weit darf sich der Rufer von der Stelle des Rufs entfernen, dann bringen sie es an die Stelle selbst
  steckt: [6, 20], nahGenug: 25,   // s ohne Fortschritt: näher als nahGenug m → dort ablegen; sonst neu ansetzen
  feindTakt: 300, feindTiefe: [22, 40],   // Seite N: alle 5 min ein Trupp zu einer Stelle so weit hinter ihrer Linie
  knapp: 1, hinweis: 75,   // Reserve unter so vielen Magazinen = knapp; s zwischen zwei Hinweisen
});
export const TRAEGER_AUS = 200;   // Netzfeld „aus“ eines Soldaten: trägt Nachschub (Rucksack, client/gegnerklient.mjs)
// Reserve (ohne Magazin), auf die je Waffe aufgefüllt wird (22.12.: halb so viel wie am 21.12.); dazu Handgranaten und Verbände
const RESERVE = { pistole: 30, schrot: 24, armbrust: 12, scharf: 20, g28: 40, rpg7: 2, panzerfaust: 2, gl40: 4, gp30: 4 };
export const reserveZiel = art => RESERVE[art] ?? (MG_ARTEN.includes(art) ? WAFFEN[art].magazin : WAFFEN[art]?.munition === 'gewehr' ? 120 : 0);
export const BEIGABE = Object.freeze({ granate: 2, verband: 2 });
// Was fehlt? arten = getragene Schusswaffen, hat(id) = Stück im Inventar → [[Gegenstand, Anzahl]], Munition zuerst
export function fehlt(arten, hat) {
  const ziel = new Map(); for (const a of arten) if (WAFFEN[a]) { const id = 'mun_' + WAFFEN[a].munition; ziel.set(id, Math.max(ziel.get(id) ?? 0, reserveZiel(a))); }
  for (const [id, n] of Object.entries(BEIGABE)) ziel.set(id, n);
  return [...ziel].map(([id, n]) => [id, n - hat(id)]).filter(([, n]) => n > 0);
}
export const HIMMEL8 = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
export const himmel = (dx, dz) => HIMMEL8[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
