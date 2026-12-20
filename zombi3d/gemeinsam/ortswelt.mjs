// LVL2: Welche Sonderobjekte gelten in welcher Welt? Viele Dinge des Spiels stehen an festen Koordinaten der Welt „Geretsried“ (Litfaßsäulen, Großflächen, Feuerwache,
// Anhänger, Zusatzautos, verlassene Busse, Tiefgarage, Baustelle Lorenzareal, Schießstand …). In jedem anderen Level (gemeinsam/levelkatalog.mjs) wären sie Fremdkörper
// an beliebigen Stellen – Server und Client fragen deshalb mit den Weltdaten (meta.json) nach. Erkennung wie bei der Tiefgarage: Mitte der Karte in UTM32.
export const GERETSRIED = Object.freeze({ mitteE: 684710, mitteN: 5305810 });
export const istGeretsried = meta => !!meta && Math.abs((meta.mitteE ?? 0) - GERETSRIED.mitteE) < 1 && Math.abs((meta.mitteN ?? 0) - GERETSRIED.mitteN) < 1;
