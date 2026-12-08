// Große Büsche als Hindernisse (0.33.0, Server UND Client): aus client/welt/pflanzen.json. Sie halten Spieler, Zombies, Bots und Menschen auf (auch im
// Wegfeld); Schüsse und Blicke gehen hindurch, Fahrzeuge fahren ohne Halt darüber. Büsche, die im Weg stünden (Straßen, Türen, Startplätze …),
// sind aus der Datei entfernt (tools/hindernisse_pruefen.mjs). Alles andere (Blumen, Farne, Gras, Steine) bleibt reine Zierde.
export const BUSCH_NAMEN = Object.freeze(['Bush_Common', 'Bush_Common_Flowers']);
export const BUSCH_RADIUS = 0.65;   // m bei Skala 1 (Skalen 0,7–1,3, also 0,45–0,85 m): etwas weniger als das Laub breit ist (≈ 0,85 m)

export const istBusch = (daten, e) => BUSCH_NAMEN.includes(daten.arten[e[2]]);
export const buschKreis = e => ({ x: e[0], z: e[1], r: +(BUSCH_RADIUS * e[3]).toFixed(3) });
// pflanzen.json → [{ x, z, r }]
export const buschKreise = daten => (daten?.p ?? []).filter(e => istBusch(daten, e)).map(buschKreis);
