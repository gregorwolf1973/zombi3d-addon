// 25.12.2026 Was ein Soldat gerade tut – als eine Zahl 0…7 in den unteren drei Bits des Netzfelds `merkmal` (bei Zombies steht dort die Rolle, regeln.mjs zombieRolle; Soldaten haben keine).
// Solange er getroffen zuckt (ZA.treffer), steht dort stattdessen die Trefferstelle. Die 3 bleibt frei: das wäre die Rolle „Brecher“ (größere Trefferform).
export const TUN = Object.freeze({ nichts: 0, humpelt: 1, laedt: 2, rettung: 4, gebueckt: 5, klettert: 6 });
export const STELLE = Object.freeze({ brust: 0, links: 1, rechts: 2, ruecken: 4, bauch: 5, bein: 6 });
// Magazin und Zeit zum Wechseln (s) je Waffe der KI; ohne Eintrag (Panzerfaust, RPG) wird nicht gezählt
export const MAGAZINE = Object.freeze({ ak: [30, 3], akgp: [30, 3], gewehr: [30, 2.8], g28: [10, 3], scharf: [10, 3.2], pkm: [100, 6], mg3: [120, 6], mg5: [120, 6] });
export const HUMPELN_KI = Object.freeze({ tempo: 0.75, zeit: [45, 75] });   // m/s höchstens, s
// Verwundete der eigenen Seite (server/verwundete.mjs): Anteil der sonst Gefallenen, höchstens so viele zugleich, Reichweite des Kameraden, Zeiten in s, Zug in m und m/s
export const VERWUNDET = Object.freeze({ anteil: 0.45, zugleich: 2, kamerad: 18, warten: 40, verbinden: 4.6, zug: [9, 6, 4], tempo: 0.9, abstand: 1.0, lp: 0.45, schadenMax: 80, rueck: 0.85, auf: 2.0 });   // rueck: so weit hinter den Füßen liegt die Körpermitte (Sturz auf den Rücken), auf: s fürs Aufstehen
// Trefferstelle aus der Herkunft des Schusses: von = Richtung zum Schützen, blick = Richtung des Soldaten; saat 0…1 für den Bauch
export function trefferStelle(von, blick, bein, saat = 0) {
  if (bein) return STELLE.bein;
  const a = Math.atan2(Math.sin(von - blick), Math.cos(von - blick));
  if (Math.abs(a) > 2.2) return STELLE.ruecken; if (Math.abs(a) > 0.9) return a > 0 ? STELLE.links : STELLE.rechts;
  return saat < 0.3 ? STELLE.bauch : STELLE.brust;
}
