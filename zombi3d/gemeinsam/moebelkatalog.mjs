// Möbelkatalog der begehbaren Häuser (M4a): Maße in Metern (b = Breite entlang der Wand, t = Tiefe, h = Höhe), Modell (Kenney Furniture Kit, CC0,
// client/modelle/innen/<modell>.glb), Behälterart (null = nur Deko) und ob es niedrig/flach ist.
// behaelter: steht beim Erzeugen von innen.json im Plan (verändert Aufstellung und Ids). such: ebenfalls durchsuchbar, aber erst zur Laufzeit aus den
// fertigen Plänen abgeleitet (gemeinsam/innenwelt.mjs suchMoebel) – innen.json bleibt dabei unberührt. Möbel über 0,6 m stehen nie vor Fenstern,
// außer mit vorFenster (Betten: unter dem Fensterbrett). Die Vorderseite zeigt in Blickrichtung `w` (Vorwärts = (sin w, cos w)).
// Raumtypen und Möbel je Raum nach dem 2D-Vorbild (zombies-addon client/innen_fein.mjs MOEBEL_JE_RAUM): wohnzimmer sofa/couchtisch/schrank/regal, kueche herd/kuehlschrank/spuele/esstisch,
// schlafzimmer bett/schrank/kommode, bad badewanne/waschbecken/klo, flur garderobe/kommode, abstellraum regal/kiste.
export const MOEBEL = {
  kuehlschrank: { modell: 'kitchenFridge', varianten: ['kitchenFridge', 'kitchenFridgeLarge'], b: 0.6, t: 0.68, h: 1.85, behaelter: 'kuehlschrank' },
  herd: { modell: 'kitchenStoveElectric', varianten: ['kitchenStoveElectric', 'kitchenStove'], b: 0.6, t: 0.62, h: 0.92, behaelter: 'herd' },
  spuele: { modell: 'kitchenSink', b: 0.6, t: 0.62, h: 0.95, behaelter: 'herd' },
  kschrank: { modell: 'kitchenCabinetDrawer', varianten: ['kitchenCabinetDrawer', 'kitchenCabinet'], b: 0.6, t: 0.62, h: 0.92, behaelter: 'kschrank' },
  esstisch: { modell: 'table', varianten: ['table', 'tableCloth', 'tableCross'], b: 1.3, t: 0.8, h: 0.75, frei: true },
  stuhl: { modell: 'chair', varianten: ['chair', 'chairCushion', 'chairRounded', 'chairModernCushion'], b: 0.42, t: 0.42, h: 0.9, frei: true, klein: true },
  muelleimer: { modell: 'trashcan', b: 0.4, t: 0.4, h: 0.7, klein: true, such: 'muelleimer' },
  sofa: { modell: 'loungeSofaLong', varianten: ['loungeSofaLong', 'loungeSofa', 'loungeDesignSofa'], b: 2.0, t: 0.9, h: 0.85 },
  sessel: { modell: 'loungeChair', varianten: ['loungeChair', 'loungeChairRelax', 'loungeDesignChair'], b: 0.9, t: 0.9, h: 0.85 },
  couchtisch: { modell: 'tableCoffee', varianten: ['tableCoffee', 'tableCoffeeSquare', 'tableCoffeeGlass'], b: 1.0, t: 0.55, h: 0.4, frei: true, niedrig: true },
  buecherschrank: { modell: 'bookcaseClosedWide', varianten: ['bookcaseClosedWide', 'bookcaseClosed'], b: 0.9, t: 0.32, h: 1.75, behaelter: 'schrank' },
  fernsehschrank: { modell: 'cabinetTelevision', b: 1.2, t: 0.4, h: 0.5, niedrig: true, such: 'fernsehschrank' },
  fernseher: { modell: 'televisionModern', varianten: ['televisionModern', 'televisionVintage'], b: 0.8, t: 0.1, h: 0.5, deko: true },
  pflanze: { modell: 'pottedPlant', b: 0.35, t: 0.35, h: 1.0, klein: true },
  teppich: { modell: 'rugRectangle', varianten: ['rugRectangle', 'rugRounded', 'rugSquare'], b: 1.8, t: 1.1, h: 0.02, frei: true, flach: true },
  kommode: { modell: 'sideTableDrawers', b: 0.8, t: 0.45, h: 0.85, behaelter: 'kommode' },
  garderobe: { modell: 'coatRack', b: 0.9, t: 0.2, h: 1.7, deko: true, klein: true },
  bett: { modell: 'bedDouble', b: 1.6, t: 2.05, h: 0.72, vorFenster: true },
  kleiderschrank: { modell: 'bookcaseClosedWide', b: 1.2, t: 0.55, h: 2.0, behaelter: 'spind' },
  nachttisch: { modell: 'sideTableDrawers', b: 0.5, t: 0.4, h: 0.55, behaelter: 'kommode' },
  badewanne: { modell: 'bathtub', b: 1.7, t: 0.75, h: 0.6 },
  klo: { modell: 'toilet', varianten: ['toilet', 'toiletSquare'], b: 0.4, t: 0.7, h: 0.8 },
  waschbecken: { modell: 'bathroomSink', varianten: ['bathroomSink', 'bathroomSinkSquare'], b: 0.55, t: 0.45, h: 0.9 },
  badschrank: { modell: 'bathroomCabinet', b: 0.6, t: 0.3, h: 0.9, behaelter: 'badschrank' },
  waschmaschine: { modell: 'washer', varianten: ['washer', 'dryer'], b: 0.6, t: 0.6, h: 0.85, such: 'waschmaschine' },
  regal: { modell: 'bookcaseOpen', b: 0.9, t: 0.35, h: 1.8, behaelter: 'spind' },
  karton: { modell: 'cardboardBoxClosed', varianten: ['cardboardBoxClosed', 'cardboardBoxOpen'], b: 0.5, t: 0.5, h: 0.5, klein: true, such: 'karton' },
  // Lager in der Kirche (Safehouse): Kenney Survival Kit + Quaternius Zombie Apocalypse Kit (CC0)
  feldbett: { modell: 'feldbett', b: 0.8, t: 1.9, h: 0.45, frei: true },
  schlafsack: { modell: 'schlafsack', b: 0.8, t: 1.9, h: 0.12, frei: true, flach: true },
  lagerkiste: { modell: 'lagerkiste', b: 0.6, t: 1.2, h: 0.6, frei: true },
  lagerkiste_klein: { modell: 'lagerkiste_klein', b: 0.6, t: 0.6, h: 0.6, frei: true, klein: true },
  fass: { modell: 'fass', b: 0.6, t: 0.6, h: 0.85, frei: true, klein: true },
  barrikade_bretter: { modell: 'barrikade_bretter', b: 2.4, t: 0.24, h: 1.25, frei: true },
  bretterstapel: { modell: 'bretterstapel', b: 0.9, t: 1.5, h: 0.4, frei: true },
  lagerpalette: { modell: 'lagerpalette', b: 1.0, t: 1.2, h: 0.15, frei: true, flach: true },
  absperrung: { modell: 'absperrung', b: 2.0, t: 0.6, h: 1.1, frei: true },
  // P7: mehr Abwechslung (Kenney Furniture Kit + Survival Kit, CC0; tools/innen_modelle.mjs)
  einzelbett: { modell: 'bedSingle', b: 1.0, t: 2.05, h: 0.72, vorFenster: true },
  stehlampe: { modell: 'lampSquareFloor', varianten: ['lampSquareFloor', 'lampRoundFloor'], b: 0.35, t: 0.35, h: 1.6, klein: true },
  schreibtisch: { modell: 'desk', b: 1.25, t: 0.65, h: 0.76, such: 'schreibtisch' },
  buerostuhl: { modell: 'chairDesk', b: 0.5, t: 0.5, h: 1.0, frei: true, klein: true, deko: true },   // ohne Kollision: sonst klemmt man in kleinen Zimmern
  bank: { modell: 'bench', varianten: ['bench', 'benchCushion'], b: 0.95, t: 0.45, h: 0.9 },
  hocker: { modell: 'stoolBar', b: 0.38, t: 0.36, h: 0.72, klein: true },
  dusche: { modell: 'shower', b: 0.9, t: 0.9, h: 1.95 },
  lautsprecher: { modell: 'speaker', b: 0.26, t: 0.26, h: 0.95, klein: true },
  werkbank: { modell: 'workbench', b: 1.05, t: 0.6, h: 0.9, such: 'werkbank' },
  truhe: { modell: 'chest', b: 0.75, t: 0.5, h: 0.55, such: 'truhe' },
  eimer: { modell: 'bucket', b: 0.32, t: 0.32, h: 0.36, klein: true },
  kiste_offen: { modell: 'box-open', b: 0.55, t: 0.55, h: 0.6, klein: true, such: 'kiste_offen' },
  fussmatte: { modell: 'rugDoormat', b: 0.85, t: 0.5, h: 0.02, frei: true, flach: true },
  versteckschrank: { modell: 'bookcaseClosedDoors', b: 1.0, t: 0.6, h: 2.05 },   // leerer Wandschrank zum Verstecken (P7)
  geheimregal: { modell: 'bookcaseOpenLow', b: 0.95, t: 0.4, h: 1.15 },   // dahinter liegt manchmal ein Vorrat (P7)
  // Deckung und Engstellen (P7): Barrieren in Häusern, Lagerhallen im Gewerbegebiet
  barrikade_klein: { modell: 'barrikade_bretter', b: 1.2, t: 0.24, h: 1.15, frei: true },
  absperrung_klein: { modell: 'absperrung', b: 1.2, t: 0.45, h: 1.0, frei: true },
  kistenstapel: { modell: 'lagerkiste', b: 1.2, t: 1.2, h: 0.75, frei: true },
  kiste_oben: { modell: 'lagerkiste_klein', b: 0.75, t: 0.75, h: 0.6, deko: true, frei: true },
  lagerregal: { modell: 'bookcaseOpen', b: 2.0, t: 0.65, h: 2.2, frei: true, behaelter: 'spind' },
  ladenregal: { modell: 'bookcaseOpen', b: 1.6, t: 0.5, h: 1.9, frei: true, behaelter: 'laden' },   // 0.37.0: Warenregal in Läden (Gewerbehalle mit Thema)
  // Kleinkram und Trümmer: ohne Kollision
  tischlampe: { modell: 'lampRoundTable', varianten: ['lampRoundTable', 'lampSquareTable'], b: 0.26, t: 0.26, h: 0.45, deko: true, frei: true },
  radio: { modell: 'radio', b: 0.38, t: 0.13, h: 0.26, deko: true, frei: true },
  buecher: { modell: 'books', b: 0.28, t: 0.18, h: 0.18, deko: true, frei: true },
  laptop: { modell: 'laptop', b: 0.36, t: 0.32, h: 0.24, deko: true, frei: true },
  bildschirm: { modell: 'computerScreen', b: 0.55, t: 0.16, h: 0.42, deko: true, frei: true },
  toaster: { modell: 'toaster', b: 0.28, t: 0.16, h: 0.2, deko: true, frei: true },
  kaffeemaschine: { modell: 'kitchenCoffeeMachine', b: 0.24, t: 0.3, h: 0.32, deko: true, frei: true },
  mikrowelle: { modell: 'kitchenMicrowave', b: 0.46, t: 0.36, h: 0.28, deko: true, frei: true },
  flasche: { modell: 'bottle', varianten: ['bottle', 'bottle-large'], b: 0.1, t: 0.1, h: 0.3, deko: true, frei: true },
  teddy: { modell: 'bear', b: 0.34, t: 0.24, h: 0.4, deko: true, frei: true },
  bretter: { modell: 'resource-planks', b: 0.7, t: 1.15, h: 0.14, deko: true, frei: true },
  karton_leer: { modell: 'cardboardBoxOpen', b: 0.5, t: 0.35, h: 0.3, deko: true, frei: true },
};
export const RAUM_NAMEN = { flur: 'Flur', wohnzimmer: 'Wohnzimmer', kueche: 'Küche', bad: 'Bad', schlafzimmer: 'Schlafzimmer', kinderzimmer: 'Kinderzimmer', abstell: 'Abstellraum', wohnkueche: 'Wohnküche', halle: 'Kirche', lagerhalle: 'Halle' };
// Bodenbelag je Raumtyp: fliese (Küche, Bad, Flur) oder holz
export const BODEN_ART = { flur: 'fliese', wohnzimmer: 'holz', kueche: 'fliese', bad: 'fliese', schlafzimmer: 'holz', kinderzimmer: 'holz', abstell: 'fliese', wohnkueche: 'fliese', halle: 'holz', lagerhalle: 'fliese' };
export const MODELLE = [...new Set(Object.values(MOEBEL).flatMap(m => m.varianten ?? [m.modell]))];
