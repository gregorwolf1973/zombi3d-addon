// 24.12. Feldzug (Gregor: „1. Geretsried, der Feind drängt uns zurück 2. in Königsdorf müssen wir die Stellung halten 3. … Kertsch“): Lage und Texte je Level.
// Ablauf im Server (server/feldzug.mjs, server/einsatz.mjs): Aufträge → Runden → Endkampf → nächstes Gebiet. Hier nur Texte und die Regel für die Front, damit
// Startseite (client/feldzugklient.mjs) und Server dieselben benutzen. Ein Level ohne Eintrag bekommt ALLGEMEIN.
//   zurueck: true = je Runde rückt die Demarkationslinie näher ans Safehouse (der Feind drängt uns zurück)
//   vor: m = je Runde rückt die Linie weiter zum Feind vor, in der letzten Runde steht sie so weit vom Safehouse (wir drängen ihn zurück)
//   basis: m = so weit steht die Linie in Runde 1 mindestens weg (Kertsch: Platz für den Landestreifen)
//   funk, zeile: Beginn des Endkampfs und Zeile der Auftragsliste; sieg: Abschlussbild, wenn der Endkampf gewonnen ist (zerschlagen / Zeit gehalten)
const ALLGEMEIN = {
  titel: 'Einsatz', lage: 'Erfüllt die Aufträge und haltet die Linie.', zurueck: false,
  funk: 'Alle Aufträge erfüllt. Aufklärung meldet: Der Feind zieht alles zusammen, was er hat, zum letzten Großangriff. Haltet die Linie! Ende.',
  zeile: 'Endkampf: letzten Großangriff abwehren', sieg: { titel: '🎖️ Sieg!', zerschlagen: 'Der letzte Großangriff ist zerschlagen.', gehalten: 'Ihr habt die Linie gehalten, bis die Verstärkung eintraf.' },
};
const TEXTE = {
  geretsried: {
    rueck: 'Der Feind kam aus dem Osten und stand mitten in Deutschland. Hier habt ihr ihn aufgehalten, Straße um Straße, bis die nächste Stellung stand.',
    titel: 'Geretsried: Rückzugsgefecht', lage: 'Der Feind drängt uns zurück. Haltet ihn auf, bis die Stellung bei Königsdorf steht.', zurueck: true,
    funk: 'Alle Aufträge erfüllt. Der Feind setzt zum Durchbruch an, er ist weit in der Überzahl. Haltet ihn auf, bis die Stellung bei Königsdorf steht! Ende.',
    zeile: 'Rückzugsgefecht: Durchbruch aufhalten',
    sieg: { titel: '↩️ Rückzug nach Königsdorf', zerschlagen: 'Der Durchbruch ist abgewehrt, aber der Feind führt immer neue Kräfte heran. Wir geben Geretsried auf und beziehen die Stellung bei Königsdorf.', gehalten: 'Ihr habt den Feind lange genug aufgehalten. Die Stellung bei Königsdorf steht, wir weichen dorthin aus.' },
  },
  koenigsdorf: {
    rueck: 'Hier war Schluss mit dem Rückzug. Der Feind griff mit allem an, was er hatte, und kam nicht durch.',
    titel: 'Königsdorf: Stellung halten', lage: 'Hier weichen wir nicht mehr zurück. Haltet die Stellung.', zurueck: false,
    funk: 'Alle Aufträge erfüllt. Der Feind greift die Stellung mit allem an, was er hat. Hier weichen wir nicht zurück. Haltet die Stellung! Ende.',
    zeile: 'Stellung halten: letzten Großangriff abwehren',
    sieg: { titel: '🎖️ Stellung gehalten!', zerschlagen: 'Der Großangriff auf Königsdorf ist zerschlagen. Hier kommt der Feind nicht durch.', gehalten: 'Ihr habt die Stellung gehalten, bis die Verstärkung eintraf. Hier kommt der Feind nicht durch.' },
  },
  // Monate später: Gegenoffensive. Endkampf am Frachter: server/schiff.mjs
  kertsch: {
    rueck: 'Monate später kamt ihr mit den Transportflugzeugen. Block um Block bis zum Hafen, dann sank das letzte Schiff.',
    titel: 'Kertsch: Gegenoffensive', lage: 'Monate später: Wir drängen den Feind zurück, bis in den Hafen. Dort liegt sein letztes Schiff.', zurueck: false, vor: 760, basis: 200,
    funk: 'Alle Aufträge erfüllt. Der Feind ist am Hafen eingekesselt und will mit dem Frachter über See entkommen. Geht an Bord, bringt Sprengladungen an und versenkt ihn, bevor er ausläuft! Ende.',
    zeile: 'Versenkt das Schiff',
    sieg: { titel: '🚢 Schiff versenkt!', zerschlagen: 'Der Frachter liegt auf Grund. Dem Feind ist der letzte Fluchtweg genommen, Kertsch ist frei.', gehalten: 'Kertsch ist frei.' },
  },
  // Im Winter danach: Landung im Hafen, den Hang hinauf. Endkampf an der Raketenstellung: server/raketenstellung.mjs
  wetrowsk: {
    rueck: 'Im Winter ging es über das Meer. Durch Schnee und Sturm den Hang hinauf, dann brannte die letzte Raketenstellung.',
    titel: 'Wetrowsk: Winterschlacht', lage: 'Winter. Aus dem Bunker über der Stadt schießt der Feind Raketen auf unsere Städte. Kämpft euch vom Hafen den Hang hinauf. Im Schneesturm sieht keiner weit, nutzt das!', zurueck: false, vor: 900, basis: 250,
    funk: 'Alle Aufträge erfüllt. Der Feind macht in seinem Bunker über der Stadt die letzten Raketen startklar. Geht hinauf, bringt Sprengladungen an und zerstört die Stellung, bevor er schießt! Ende.',
    zeile: 'Zerstört die Raketenstellung',
    sieg: { titel: '🚀 Raketenstellung zerstört!', zerschlagen: 'Die Raketen sind zerstört, der Bunker brennt. Von hier fällt kein Schuss mehr auf unsere Städte.', gehalten: 'Wetrowsk ist frei.' },
  },
};
export const feldzugText = level => TEXTE[level] ?? ALLGEMEIN;
// 25.12. Schluss des Feldzugs: nach dem Endkampf im letzten Gebiet ein Rückblick statt gleich wieder von vorn (server/feldzug.mjs rueckblick, client/feldzugklient.mjs schlussBauen).
// `rueck` oben = Satz je Gebiet; Bilder client/feldzug/<level>.webp (eigene Aufnahmen aus dem Spiel); zeit: so lange steht das Schlussbild mindestens
export const SCHLUSS = { titel: '🎖️ Der Feldzug ist gewonnen', text: 'Rückzug, Stellung, Gegenschlag: Der Feind ist geschlagen.', zeit: 180 };
export const ZAHLEN = ['zeit', 'auftraege', 'feinde', 'fahrzeuge', 'amBoden', 'niederlagen'];   // je Gebiet gezählt, solange dort gespielt wird (feldzug.json)

export const FRONT_MAX = 600;   // m, wie die Obergrenze der Einstellung „Demarkationslinie“
// Abstand der Linie in Runde `runde` von `runden`: in der letzten Runde der eingestellte Wert, davor je Runde `schritt` m weiter weg
// … und beim Vorrücken: von `basis` in Runde 1 gleichmäßig bis `ziel` in der letzten Runde
export const frontVor = (basis, runde, runden, ziel) => Math.round(basis + (Math.max(basis, ziel) - basis) * (runden > 1 ? Math.min(1, Math.max(0, runde - 1) / (runden - 1)) : 1));
export const frontAbstand = (basis, runde, runden, schritt) => Math.max(basis, Math.min(FRONT_MAX, Math.round(basis + Math.max(0, runden - runde) * Math.max(0, schritt))));
