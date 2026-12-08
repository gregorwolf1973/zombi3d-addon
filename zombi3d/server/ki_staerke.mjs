// Gegner-Verhalten (P6): alle Werte je Stärke (Verwaltung → Gegner-Verhalten → Stärke). Die Schalter der einzelnen Verhalten stehen in einst.ki (server/einstellungen.mjs).
export const STAERKEN = ['leicht', 'normal', 'schwer'];
const T = (leicht, normal, schwer) => [leicht, normal, schwer];
const WERTE = {
  // Einkreisen
  ringNah: T(4, 8, 8),             // Angriffsplätze direkt am Ziel
  // Haken schlagen: Anteil der Zombies, die es können; Ausschlag (rad)
  hakenAnteil: T(0.15, 0.3, 0.45), hakenWinkel: T(0.35, 0.45, 0.55),
  // Sprungangriff: Ankündigung (s), Wahrscheinlichkeit je Sekunde in Sprungweite, Pause je Zombie (s), Abstand zwischen zwei Sprüngen auf dasselbe Ziel (s), Schadensfaktor
  sprungVorlauf: T(0.95, 0.75, 0.6), sprungChance: T(1, 2.2, 4), sprungPause: T(11, 8, 5.5), sprungFolge: T(3.5, 2.2, 1.4), sprungSchaden: T(1.1, 1.4, 1.6),
  // Trefferfolgen: Anteil der Lebenspunkte (Beinschaden bis zum Kriechen; Einzeltreffer zum Umwerfen), Liegezeit und Aufstehen (s)
  kriechAb: T(0.3, 0.4, 0.55), umwerfenAb: T(0.45, 0.55, 0.65), liegtS: T(2.2, 1.7, 1.2), aufstehS: T(1.4, 1.2, 0.9),
  // Rollen
  anteilF: T(0.6, 1, 1.3), lauerNah: T(3.2, 4, 5), schreiS: T(1.7, 1.3, 1.1), schreiPause: T(20, 15, 11), ruftWeit: T(32, 45, 55),
  // Suchen: Zeit (s), Zahl der Orte
  sucheS: T(14, 24, 38), sucheOrte: T(2, 4, 6),
  // Regie: Tempo der Phasen, Größe der Wellen
  regieTempo: T(0.75, 1, 1.3), regieGroesse: T(0.75, 1, 1.2),
};
// Wert `name` zur Stärke von einst.ki
export const wert = (ki, name) => WERTE[name][Math.max(0, STAERKEN.indexOf(ki?.staerke ?? 'normal'))];
// alles aus (alte Tests, fehlende Einstellungen)
export const KI_AUS = Object.freeze({ staerke: 'normal', einkreisen: false, haken: false, sprung: false, trefferfolgen: false, rollen: false, suchen: false, regie: false, schleicher: 0, kreischer: 0, brecher: 0, lauerer: 0 });
