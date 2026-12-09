// Spielstand je Name im Arbeitsspeicher (überlebt Verbindungsabbruch und Wiederbeitritt desselben Namens, bis der Server neu startet; wie im 2D-Vorbild).
// Gespeichert: Inventar (inkl. Munition), Waffenplätze mit Magazin, Nahkampfwaffe, Schalldämpfer, Durst und Hunger. Nicht gespeichert: Ort, Leben (Neustart am Safehouse).
// Wer liegend geht, startet vorher neu (SpielRaum.figurEntfernen): die Ausrüstung bleibt als Bündel liegen, gesichert wird nur das Messer.
const stand = new Map();   // kleingeschriebener Name → Stand
const schluessel = n => String(n).toLowerCase();
const MINDEST = 20;

export function spielstandSichern(name, l) {
  stand.set(schluessel(name), { inv: l.inv.speichern(), plaetze: l.w.plaetze.map(p => p && { ...p }), nahkampf: l.w.nahkampf, daempfer: l.w.daempfer, weste: l.w.weste && { ...l.w.weste }, helm: l.w.helm && { ...l.w.helm }, aktiv: l.w.aktiv, durst: l.durst, hunger: l.hunger });
}
export const spielstandDa = name => stand.has(schluessel(name));   // war dieser Name in diesem Spiel schon dabei? (Ausrüstungswahl: server/startausruestung.mjs)
export function spielstandLaden(name, l) {
  const s = stand.get(schluessel(name)); if (!s) return false;
  l.inv.laden(s.inv); l.w.plaetze = s.plaetze.map(p => p && { ...p }); l.w.nahkampf = s.nahkampf; l.w.daempfer = s.daempfer; l.w.weste = s.weste ? { ...s.weste } : null; l.w.helm = s.helm ? { ...s.helm } : null; l.w.aktiv = s.aktiv; l.w.aenderung = true;
  l.durst = Math.max(MINDEST, s.durst ?? 100); l.hunger = Math.max(MINDEST, s.hunger ?? 100);   // Wiederkommen: nie fast verdurstet (wie 2D)
  return true;
}
// Ausrüstungsbündel (server/buendel.mjs) einer Welt, die gerade schließt (niemand mehr da): die nächste übernimmt sie, damit mit dem Spielstand nichts verloren geht
const buendel = [];
export const buendelMerken = liste => { buendel.push(...liste); };
export const buendelHolen = () => buendel.splice(0);
// Zufallsfunde (server/zufallsfunde.mjs): schon untersuchte Fahrzeuge und Verstecke, vergebene Schalldämpfer – je Spiel, auch wenn dazwischen alle gehen
export const zufallStand = { fahrzeuge: new Set(), verstecke: new Set(), daempfer: 0 };
export const spielstandLoeschen = () => { stand.clear(); buendel.length = 0; zufallStand.fahrzeuge.clear(); zufallStand.verstecke.clear(); zufallStand.daempfer = 0; };   // neues Spiel (und Tests)
