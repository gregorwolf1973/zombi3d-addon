// Heldenstärken im Spiel (Tabelle und Wirkungen: gemeinsam/faehigkeiten.mjs). Jede Figur (Mensch oder Bot) trägt ihren Stand in lauf.st; die Wirkungen liest der Server an
// Ort und Stelle: Tempo (gemeinsam/bewegung.mjs über lauf.tempoF), Schaden (raum.spielerGetroffen), Munition (waffen.mjs), Hörweite (hoer), Heilen/Aufhelfen
// (ausruestung.mjs, leben.mjs), Inventarplätze (inv.zusatz), Durst/Hunger (versorgung.mjs).
import { heldStand, wirkung } from '../gemeinsam/faehigkeiten.mjs';

export function staerkenSetzen(lauf, held, an = true, plus = {}) {   // plus: Zusatzstufen durchs Aufleveln (server/erfahrung.mjs)
  lauf.held = held; lauf.st = heldStand(held, an, plus); lauf.tempoF = wirkung.tempo(lauf.st);
  const zusatz = wirkung.plaetze(lauf.st); if (lauf.inv.zusatz !== zusatz) { lauf.inv.zusatz = zusatz; lauf.inv.geaendert = true; }
}
// Faktor auf die Hörweite der Zombies für Geräusche dieses Spielers (Schüsse, Rennen, Durchsuchen, Schläge, Reden)
export const hoer = lauf => wirkung.hoerweite(lauf?.st);
// Nachricht 'staerke' an den Spieler: der Client rechnet damit seine Vorhersage (Tempo)
export const staerkeNachricht = (lauf, an) => ({ held: lauf.held, s: lauf.st?.s ?? {}, an: !!an });
