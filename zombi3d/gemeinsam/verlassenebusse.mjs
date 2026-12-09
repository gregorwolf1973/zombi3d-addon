// Verlassene Linienbusse (Gregor 8.12.): vier feste, stehende Busse auf echten Straßen, an Weltdaten und Autoliste angehängt (Server UND Client gleich, ohne behaelter.json
// zu ändern; hinten angehängt, damit die Kofferraum-Indizes der übrigen Autos gleich bleiben). Lage: Mitte, w = Fahrtrichtung. Prüfung: tests/verlassenebusse.test.mjs
// WICHTIG: am Straßenrand, nie mitten auf der Fahrbahn – das Fahrnetz der KI (server/strassennetz.mjs) streicht jede Kante, auf der kein Fahrzeug mehr durchpasst.
// Mitten auf der Straße trennten die Busse das Netz am Startplatz: der Zivilverkehr fand keine Route und der Server rechnete beim Spielstart ≈ 83 000 Wegsuchen (6–12 s).
export const VERLASSENE_BUSSE = [
  { x: 35.3, z: -3.7, w: -1.022 },   // Zentrum, Sperlingstraße bei der Haltestelle (23, 3)
  { x: -36.6, z: -40.4, w: 0.346 },   // Böhmerwaldstraße Richtung Kaufland-Lager, Haltestelle (-28, -43)
  { x: 325.1, z: -59.1, w: -1.129 },   // Wohngebiet Ost, Sperlingstraße, Haltestelle (348, -58)
  { x: -471.0, z: -340.1, w: -0.75 },   // Wohngebiet West, schräg an der Haltestelle (-483, -336)
];
export const mitVerlassenenBussen = autos => [...autos, ...VERLASSENE_BUSSE.map(b => ({ x: b.x, z: b.z, w: b.w, typ: 2, art: 'bus' }))];
