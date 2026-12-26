// Katalog der Level (gemeinsam für Server und Verwaltung; aus dem 2D-Vorbild zombies-addon/zombies/client/levelkatalog.mjs übernommen, ohne dessen Altlasten).
// Neues Level = ein Eintrag hier plus ein Ordner mit Weltdaten unter client/ (meta.json, hoehe.bin, haeuser*, baeume.json, behaelter.json, innen/ (index.json + k<Nr>.json je Weltkachel), luftbild_*, boden.bin, strassen.json, texturen/ –
// erzeugt von tools/welt_vorbereiten.py, behaelter_vorbereiten.py, innen_vorbereiten.mjs und boden_vorbereiten.py). Die Werte je Level (Zombiezahl, Arten …) stehen in den Einstellungen unter zombies.level[id].
//   id: Schlüssel des Levels (Einstellungen, Verwaltung)   nr: Levelnummer (Reihenfolge der Vorgabe)   name: Anzeigename   welt: Ordner der Weltdaten unter client/
//   jahr: Jahreszeit ('fruehling'; 'schnee' = Winter mit Schneedecke, client/schnee.mjs; ohne = Winter ohne Schnee, client/winterfarbe.mjs)
//   horizont: 'kertsch' = Krimbrücke und Mithridates-Hügel mit Obelisk in der Ferne (client/krimbauten.mjs Horizont)
//   wind: 'meer' = Seewind, 'bora' = Fallwind aus Nordost mit Schneestürmen (beides gemeinsam/wetter.mjs)
//   strasse: 'alt' = rissiger, geflickter Asphalt mit Schlaglöchern (client/altstrasse.mjs)
//   schrift: Sprache der Schilder in der Welt ('ru'; ohne = deutsch, gemeinsam/weltschrift.mjs)
//   front: Richtung zum Feind (gemeinsam/front.mjs FRONT_RICHTUNGEN)   weltstand: Datei der dauerhaften Schäden im Datenordner (server/weltstand.mjs; Geretsried behält welt.json)
// Sonderobjekte mit festen Geretsried-Koordinaten (Kulissen, Anhänger, Zusatzautos, Busse, Tiefgarage, Baustelle, Schießstand …) gibt es nur dort: gemeinsam/ortswelt.mjs.
export const LEVEL_KATALOG = [
  { id: 'geretsried', nr: 1, name: 'Geretsried', welt: 'welt', front: 'NORDOST', weltstand: 'welt.json' },
  // LVL2: 1,5 × 1,5 km um den Segelflugplatz Königsdorf (Bibisee, Egoldsee, Fiechtnersee, Weiler Wiesen). Der Platz liegt im Süden der Karte (z ≈ +250), nach Norden und Osten
  // liegen 1 km Wiesen, Wald und Seen – der Feind kommt wie in Geretsried aus Nordosten (damit passen auch die gesprochenen Funksprüche).
  { id: 'koenigsdorf', nr: 2, name: 'Königsdorf-Wiesen', welt: 'welt_koenigsdorf', front: 'NORDOST', weltstand: 'welt_koenigsdorf.json' },
  // LVL3 (24.12., seit 0.99.387 regulär): Kertsch, 1,5 × 1,5 km um den Fischereihafen (tools/lvl3_quelle.py, Bauanleitung zombi3d-quellen/lvl3-kertsch/werkzeug/bauen.sh); Feind im Osten.
  //   quelle: Quellenangabe unten links statt der bayerischen (client/spiel.mjs)
  { id: 'kertsch', nr: 3, name: 'Kertsch', welt: 'welt_kertsch', front: 'OST', schrift: 'ru', jahr: 'fruehling', strasse: 'alt', wind: 'meer', horizont: 'kertsch', quelle: 'Karte © OpenStreetMap-Mitwirkende (ODbL) · Höhen: Copernicus DEM © DLR, Airbus · enthält veränderte Copernicus-Sentinel-Daten 2022 · Modelle von Sketchfab-Urhebern (CC BY 4.0) u. a. · alle Namen:', weltstand: 'welt_kertsch.json' },
  // LVL4 (26.12.): Wetrowsk, eine erfundene Hafenstadt am Hang (Gelände, Straßen und Häuser nach Karten der Schwarzmeerküste, 1,5 × 1,5 km). Winter mit Schnee und Bora-Sturm; Basis auf der Kaizunge im Süden,
  // der Feind im Norden, oben am Hang der Bunker mit der Raketenstellung (Endkampf: server/raketenstellung.mjs). Bauanleitung zombi3d-quellen/lvl4-wetrowsk/werkzeug/bauen.sh
  { id: 'wetrowsk', nr: 4, name: 'Wetrowsk', welt: 'welt_wetrowsk', front: 'NORD', schrift: 'ru', jahr: 'schnee', strasse: 'alt', wind: 'bora', quelle: 'Karte © OpenStreetMap-Mitwirkende (ODbL) · Höhen: Copernicus DEM © DLR, Airbus · Modelle von Sketchfab-Urhebern (CC BY 4.0) u. a. · alle Namen:', weltstand: 'welt_wetrowsk.json' },
];
export const katalogEintrag = id => LEVEL_KATALOG.find(k => k.id === id) ?? null;
export const weltstandDatei = id => katalogEintrag(id)?.weltstand ?? `welt_${id}.json`;
export const folgeVorgabe = () => LEVEL_KATALOG.map(k => ({ karte: k.id, aktiv: true }));

// Reihenfolge der Level: [{ karte: id, aktiv }] – unbekannte und doppelte fallen weg, fehlende Level des Katalogs kommen hinten (aktiv) dazu,
// mindestens ein Level bleibt aktiv. roh = neue Eingabe, alt = bisherige Liste (wenn roh keine Liste ist)
export function bereinigeFolge(roh, alt) {
  const quelle = Array.isArray(roh) ? roh : Array.isArray(alt) ? alt : [];
  const gesehen = new Set(), aus = [];
  for (const x of quelle) {
    const id = typeof x === 'string' ? x : x?.karte;
    if (!katalogEintrag(id) || gesehen.has(id)) continue;
    gesehen.add(id);
    aus.push({ karte: id, aktiv: typeof x === 'object' && x !== null ? x.aktiv !== false : true });
  }
  for (const k of LEVEL_KATALOG) if (!gesehen.has(k.id)) aus.push({ karte: k.id, aktiv: true });
  if (!aus.some(x => x.aktiv)) aus[0].aktiv = true;
  return aus;
}
// aktive Level (Katalog-ids) in Reihenfolge; Position + 1 = Levelnummer
export const aktiveFolge = folge => bereinigeFolge(folge).filter(x => x.aktiv).map(x => x.karte);
// nächstes Level nach einem Level (am Ende wieder das erste); unbekanntes/abgeschaltetes Level → erstes aktives
export function naechsterEintrag(folge, karte) {
  const liste = aktiveFolge(folge), i = liste.indexOf(karte);
  return liste[i < 0 ? 0 : (i + 1) % liste.length];
}
