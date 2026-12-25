// Gegenstände und Tragegrenzen (Server UND Client). Werte aus dem 2D-Vorbild (zombies-addon: client/welt.mjs DINGE, STAPEL_MAX 5, RUCKSACK_PLAETZE 8,
// Taschen 12/16 Plätze, MUNITION_PRO_FUND 12, Verband +45 LP, Messer/Schläger-Werte WAFFEN), Munition hier als eigene Gegenstände je Art.
// Ein Inventar-Platz = { id, n } (Waffen zusätzlich mag = Schuss im Magazin). typ: munition | heil | weste | trinken | essen | waffe | nahkampf | tasche | licht | aufsatz | funk | sonst.
export const TRAG_PLAETZE = 8;        // Grundausstattung (Vorbild RUCKSACK_PLAETZE), einstellbar (Option tragegrenze)
export const RUCKSACK_PLAETZE = 16;   // mit Rucksack (Vorbild: Trekkingrucksack 16 Plätze)
export const STAPEL_STANDARD = 5;     // Vorbild STAPEL_MAX

export const GEGENSTAENDE = {
  mun_pistole: { name: 'Pistolenmunition', typ: 'munition', art: 'pistole', stapel: 60, fund: 12 },   // 12 Schuss je Fund (Vorbild MUNITION_PRO_FUND)
  mun_gewehr: { name: 'Gewehrmunition', typ: 'munition', art: 'gewehr', stapel: 120, fund: 10 },
  mun_schrot: { name: 'Schrotpatronen', typ: 'munition', art: 'schrot', stapel: 30, fund: 6 },
  mun_armbrust: { name: 'Bolzen', typ: 'munition', art: 'armbrust', stapel: 20, fund: 4 },
  mun_rakete: { name: 'Panzerabwehr-Geschosse', typ: 'munition', art: 'rakete', stapel: 6, fund: 2 },
  mun_gl40: { name: '40-mm-Granaten', typ: 'munition', art: 'gl40', stapel: 12, fund: 3 },   // 21.12. Granatwerfer GL40
  mun_vog25: { name: 'VOG-25-Granaten (GP-30)', typ: 'munition', art: 'vog25', stapel: 10, fund: 2 },   // 25.12. nur für die GP-30
  verband: { name: 'Verband', typ: 'heil', heilen: 45, dauer: 1.5, stapel: 5 },                   // Vorbild: Verbandskasten +45 LP
  medikit: { name: 'Großes Medikit', typ: 'heil', heilen: 100, dauer: 3, stapel: 3 },                    // Vorbild „Rettungsspritze“, hier als großes Heilmittel
  spritze: { name: 'Spritze', typ: 'heil', heilen: 0, gegen: 'infektion', dauer: 2, stapel: 3 },          // Paket D (0.42.0): heilt die Infektion nach einem Zombiebiss (Vorbild 2D: Spritze), keine Lebenspunkte
  wasser: { name: 'Wasserflasche', typ: 'trinken', durst: 45, stapel: 5 },                         // Vorbild: Wasser +45, Konserve +45, Schokoriegel +20
  konserve: { name: 'Konservendose', typ: 'essen', hunger: 45, stapel: 5 },
  riegel: { name: 'Riegel', typ: 'essen', hunger: 20, stapel: 5 },
  bretter: { name: 'Bretter', typ: 'material', stapel: 10 },                                          // für die Barrikade am Safehouse (server/barrikaden.mjs)
  rucksack: { name: 'Rucksack', typ: 'tasche', plaetze: RUCKSACK_PLAETZE, stapel: 1 },
  taschenlampe: { name: 'Taschenlampe', typ: 'licht', stapel: 1 },
  fernglas: { name: 'Fernglas', typ: 'optik', stapel: 1 },   // 12.12. Gregor: Fernglas als Ausrüstung (7-fach, Strichplatte; Soldaten im Krieg haben es immer)
  schalldaempfer: { name: 'Schalldämpfer', typ: 'aufsatz', stapel: 1 },
  funkgeraet: { name: 'Funkgerät', typ: 'funk', stapel: 1 },                                        // Sprachfunk (Vorbild): tragen zwei Spieler eins, hören sie sich über jede Entfernung (gemeinsam/sprache_regeln.mjs)
  autoschluessel: { name: 'Autoschlüssel', typ: 'schluessel', stapel: 1 },                        // passt in jedes Auto und in den Polizeiwagen (Vorbild), bleibt nach dem Fahren im Inventar
  benzin: { name: 'Benzinkanister', typ: 'sonst', stapel: 2 },                                     // noch ohne Funktion
  pistole: { name: 'Pistole', typ: 'waffe', stapel: 1 },
  gewehr: { name: 'G95', typ: 'waffe', stapel: 1 },
  schrot: { name: 'Schrotflinte', typ: 'waffe', stapel: 1 },
  armbrust: { name: 'Armbrust', typ: 'waffe', stapel: 1 },
  ak: { name: 'AK-74', typ: 'waffe', stapel: 1 }, pkm: { name: 'PKM', typ: 'waffe', stapel: 1 }, mg3: { name: 'MG3', typ: 'waffe', stapel: 1 }, mg5: { name: 'MG5', typ: 'waffe', stapel: 1 }, g28: { name: 'G28', typ: 'waffe', stapel: 1 },
  scharf: { name: 'Scharfschützengewehr', typ: 'waffe', stapel: 1 }, rpg7: { name: 'RPG-7', typ: 'waffe', stapel: 1 }, panzerfaust: { name: 'Panzerfaust 3', typ: 'waffe', stapel: 1 },
  gl40: { name: 'Granatpistole 40 mm', typ: 'waffe', stapel: 1 },
  akgp: { name: 'AK-74 mit GP-30', typ: 'waffe', stapel: 1 },
  granate: { name: 'Handgranate', typ: 'wurf', stapel: 4, fund: 1 },
  molotow: { name: 'Molotowcocktail', typ: 'wurf', stapel: 4, fund: 1 },
  splitterweste: { name: 'Splitterschutzweste', typ: 'weste', stapel: 1 },                         // 0.75: Schutzwesten (gemeinsam/westen.mjs), werden angezogen; mag = Haltbarkeit
  schutzweste: { name: 'Schusssichere Weste (Klasse IV)', typ: 'weste', stapel: 1 },
  kampfheadset: { name: 'Kampf-Headset', typ: 'funk', stapel: 1 },                                  // 0.99.92 Gregor (Vorbild Gehörschutz-Headset mit Funk): zählt als Funkgerät, schützt vor dem Knalltrauma, dämpft laute und hebt leise Töne (client/ton.mjs)
  helm: { name: 'Gefechtshelm', typ: 'helm', stapel: 1 },                                         // 0.93.0: Kopfschutz (gemeinsam/westen.mjs HELM), wird aufgesetzt; mag = Haltbarkeit
  messer: { name: 'Messer', typ: 'nahkampf', stapel: 1 },
  schlaeger: { name: 'Baseballschläger', typ: 'nahkampf', stapel: 1 },
};
export const gegenstand = id => GEGENSTAENDE[id] ?? null;
export const stapelMax = id => GEGENSTAENDE[id]?.stapel ?? 1;
export const istWaffe = id => GEGENSTAENDE[id]?.typ === 'waffe';
// 0.99.22 Gregor: im Gefecht keine Hieb- und Stichwaffen außer Messer und Faust – diese Dinge gibt es dort nicht zu finden
export const GEFECHT_OHNE = new Set(['schlaeger']);
export const istNahkampf = id => GEGENSTAENDE[id]?.typ === 'nahkampf';
export const munitionsItem = art => 'mun_' + art;

// Nahkampfwaffen (Vorbild WAFFEN: Schläger 40 Schaden/0,6 s, Messer 30/0,45 s; Reichweiten in m vom Spielermittelpunkt, Faust 1,6 m/25/0,6 s)
export const NAHKAMPF = {
  faust: { schaden: 25, reichweite: 1.6, abkling: 0.6, laerm: 12 },
  messer: { schaden: 30, reichweite: 1.9, abkling: 0.45, laerm: 6 },
  schlaeger: { schaden: 40, reichweite: 2.2, abkling: 0.6, laerm: 14 },
};
export const WAFFEN_ID_ERWEITERT = ['faust', 'pistole', 'gewehr', 'schrot', 'messer', 'schlaeger', 'armbrust', 'ak', 'pkm', 'mg3', 'scharf', 'rpg7', 'panzerfaust', 'gl40', 'mg5', 'g28', 'akgp', 'gp30'];   // Netz: Index in Spieler.waffe (0–3 wie M2)

// Behälterarten: Anzeigename, Durchsuchdauer (s), Reichweite zur Behältermitte (m). Dauer Vorbild: 0,8 s, Auto/Bus 1,2 s; Haus/Garage/Kiste hier länger.
// 19.12. Gregor „dauert so lange, auf mich wird geschossen“: alles kürzer (Haus 4,5 → 2,5 s, Garage 3 → 2 s, Schränke/Regale/Kisten ≤ 1 s).
export const BEHAELTER_ARTEN = {
  haus: { name: 'Haus durchsuchen', dauer: 2.5, reichweite: 2.4 },
  garage: { name: 'Garage durchsuchen', dauer: 2, reichweite: 2.6 },
  tonne: { name: 'Mülltonne', dauer: 0.8, reichweite: 1.9 },
  kiste: { name: 'Kisten', dauer: 1.0, reichweite: 2.2 },
  streugut: { name: 'Streugutbehälter', dauer: 0.9, reichweite: 1.8 },   // 13.12. Straßenmöbel (gemeinsam/strassenmoebel.mjs, strassenBehaelter)
  kotbeutel: { name: 'Hundebeutelspender', dauer: 0.7, reichweite: 1.5 },
  auto: { name: 'Kofferraum', dauer: 0.8, reichweite: 3.4 },
  plane: { name: 'Unter der Plane', dauer: 0.9, reichweite: 2.6 },   // 13.12. Planenanhänger (gemeinsam/anhaenger.mjs)
  safekiste: { name: 'Waffenkiste', dauer: 0.8, reichweite: 2.5 },
  // M4a: Möbel in begehbaren Häusern (Reichweite zur Möbelmitte, zusätzlich muss die Sichtlinie frei sein: keine Wand dazwischen). Dauer Vorbild 0,8 s, Schränke etwas länger
  kuehlschrank: { name: 'Kühlschrank', dauer: 1.0, reichweite: 1.6, innen: true },
  herd: { name: 'Herd / Spüle', dauer: 1.0, reichweite: 1.6, innen: true },
  kschrank: { name: 'Küchenschrank', dauer: 0.8, reichweite: 1.6, innen: true },
  schrank: { name: 'Schrank', dauer: 0.9, reichweite: 1.7, innen: true },
  spind: { name: 'Kleiderschrank / Regal', dauer: 1.0, reichweite: 1.8, innen: true },
  laden: { name: 'Warenregal', dauer: 0.9, reichweite: 1.8, innen: true },   // 0.37.0: Läden, Märkte, Tankstellen (begehbare Gewerbehallen mit Thema)
  badschrank: { name: 'Badschrank', dauer: 1.0, reichweite: 1.6, innen: true },
  kommode: { name: 'Kommode', dauer: 1.2, reichweite: 1.6, innen: true },
  geheimvorrat: { name: 'Geheimer Vorrat', dauer: 1.5, reichweite: 1.5, innen: true },   // P7: hinter Regalen, unter Dielen, in abgeschlossenen Zimmern (füllt sich nie nach)
  // Weitere Einrichtung (Katalogfeld such, zusatz): magere Funde, kurz zu durchwühlen; Medikit-Nachschub liegt nie hier
  truhe: { name: 'Truhe', dauer: 1.4, reichweite: 1.6, innen: true, zusatz: true },
  waschmaschine: { name: 'Waschmaschine', dauer: 1.0, reichweite: 1.6, innen: true, zusatz: true },
  fernsehschrank: { name: 'Fernsehschrank', dauer: 1.0, reichweite: 1.6, innen: true, zusatz: true },
  muelleimer: { name: 'Mülleimer', dauer: 0.8, reichweite: 1.5, innen: true, zusatz: true },
  schreibtisch: { name: 'Schreibtisch', dauer: 1.2, reichweite: 1.7, innen: true, zusatz: true },
  stahlschrank: { name: 'Stahlschrank', dauer: 1.4, reichweite: 1.7, innen: true, zusatz: true },   // 0.99.49 Hallen
  waffenschrank: { name: 'Waffenschrank', dauer: 2.0, reichweite: 1.7, innen: true, zusatz: true },
  gitterbox: { name: 'Gitterbox', dauer: 1.2, reichweite: 1.6, innen: true, zusatz: true },
  munkiste: { name: 'Munitionskisten', dauer: 1.2, reichweite: 1.6, innen: true, zusatz: true },
  werkbank: { name: 'Werkbank', dauer: 1.4, reichweite: 1.7, innen: true, zusatz: true },
  karton: { name: 'Karton', dauer: 1.0, reichweite: 1.5, innen: true, zusatz: true },
  kiste_offen: { name: 'Offene Kiste', dauer: 1.0, reichweite: 1.5, innen: true, zusatz: true },
};
export const DURCHSUCH_LAERM = 150 / 8;   // m (Vorbild: 150 px alle 1 s während des Durchsuchens)
export const BODEN_REICHWEITE = 1.8;      // m zum Aufheben
export const BODEN_DAUER = 180;           // s: weggeworfene Gegenstände bleiben liegen (Vorbild BODEN_DAUER 3 Minuten)
