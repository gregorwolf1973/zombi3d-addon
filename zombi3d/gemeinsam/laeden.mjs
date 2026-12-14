// 13.12. Gregor: „Es fehlen noch ganz viele Geschäfte, Bäcker, Dönerladen, Pizza, Gaststätten uvm.“ – Läden aus OpenStreetMap (nur Art und Lage, welt/laeden.json,
// tools/laeden_vorbereiten.py, © OpenStreetMap-Mitwirkende, ODbL) mit ERFUNDENEN Namen (keine echten Marken oder Geschäfte, keine Personennamen) als Fassadenschilder
// (client/schilder.mjs). Arten, die es als markanten Ort schon gibt (Markt, Apotheke, Arzt …), tragen dessen Schild (gemeinsam/orte.mjs ORT_ARTEN). Ohne three.js.
import { ORT_ARTEN } from './orte.mjs';

export const LADEN_ARTEN = {
  baecker: { namen: ['Backstube Kornfeld', 'Ofenfrisch Bäckerei', 'Brotzeit-Backhaus', 'Goldkruste Bäckerei', 'Bäckerei Sonnenlaib'], farbe: '#f3e3c3', schrift: '#6b3a12' },
  metzger: { namen: ['Metzgerei Saftig', 'Fleischerei Alpenrind'], farbe: '#8c1c22', schrift: '#fff' },
  doener: { namen: ['Anatolia Grill', 'Bosporus Döner', 'Kebabhaus Halbmond'], farbe: '#d23a1e', schrift: '#fff6d6' },
  pizza: { namen: ['Pizzeria Bella Luna', 'Trattoria Vesuvio'], farbe: '#1f6b34', schrift: '#fff' },
  asia: { namen: ['Lotus Asia Imbiss', 'Bambus Garten'], farbe: '#a3141b', schrift: '#ffd34d' },
  inder: { namen: ['Taj Curry Haus', 'Masala Palast'], farbe: '#e07a12', schrift: '#2b1406' },
  imbiss: { namen: ['Imbiss Schnellbiss', 'Brotzeitstüberl', 'Snackeck'], farbe: '#f2c522', schrift: '#1c1206' },
  gasthaus: { namen: ['Gasthof zur Linde', 'Wirtshaus Isarblick', 'Zum Goldenen Hirsch'], farbe: '#3d2a18', schrift: '#f2dfb0' },
  kneipe: { namen: ['Zum Krug', 'Bierstüberl Eck'], farbe: '#2b1a10', schrift: '#e9c46a' },
  cafe: { namen: ['Café Milchschaum', 'Kaffeehaus Bohne', 'Café am Platz'], farbe: '#6f4e37', schrift: '#fff' },
  eis: { namen: ['Eiscafé Gelato Mio', 'Eisdiele Venezia'], farbe: '#f7c6d9', schrift: '#7a1f4a' },
  friseur: { namen: ['Salon Schnittpunkt', 'Haarwerk', 'Friseur Kammzug', 'Scherenschnitt', 'Salon Lockenpracht', 'Haar & Mehr'], farbe: '#1b1b1f', schrift: '#f2f2f2' },
  kosmetik: { namen: ['Kosmetikstudio Rosenblatt', 'Nagelstudio Glanz', 'Beauty Lounge'], farbe: '#f4e1ea', schrift: '#7a2350' },
  mode: { namen: ['Modehaus Faden', 'Boutique Masche', 'Kleiderstange', 'Jeans & Co'], farbe: '#2a2a40', schrift: '#fff' },
  schuhe: { namen: ['Schuhhaus Leisten'], farbe: '#5a3b24', schrift: '#fff' },
  sport: { namen: ['Sporthaus Gipfelsturm', 'Bergsport Alpenhorn', 'Radl & Ski', 'Sport Flink'], farbe: '#0f5aa8', schrift: '#fff' },
  optiker: { namen: ['Optik Scharfblick', 'Brillenhaus Klarsicht'], farbe: '#1f3fc4', schrift: '#fff' },
  schmuck: { namen: ['Juwelier Goldfaden'], farbe: '#111', schrift: '#d9b45a' },
  buecher: { namen: ['Buchhandlung Seitenwind'], farbe: '#c62f36', schrift: '#fff' },
  blumen: { namen: ['Blumen Tausendschön'], farbe: '#3f8f3a', schrift: '#fff' },
  elektro: { namen: ['Elektro Funke', 'Technik-Eck'], farbe: '#ffd400', schrift: '#111' },
  fahrrad: { namen: ['Radl-Werkstatt Speiche', 'Zweirad Kurbel'], farbe: '#2f7d6d', schrift: '#fff' },
  autohaus: { namen: ['Autohaus Isartal', 'Autohaus Bergland'], farbe: '#e6e6e6', schrift: '#1d3d6b' },
  werkstatt: { namen: ['Kfz-Werkstatt Schraube', 'Auto-Service Ölwechsel'], farbe: '#2f3a44', schrift: '#ffb000' },
  kiosk: { namen: ['Kiosk am Eck'], farbe: '#c0392b', schrift: '#fff' },
  lotto: { namen: ['Lotto & Tabak Glückspfennig', 'Zeitschriften Blätterwald'], farbe: '#f2c522', schrift: '#b3261e' },
  drogerie: { namen: ['Drogerie Seifenblase'], farbe: '#e8eef6', schrift: '#1f4e9c' },
  moebel: { namen: ['Möbel Wohnglück'], farbe: '#7a5a3a', schrift: '#fff' },
  hoeren: { namen: ['Hörstudio Ohrwurm'], farbe: '#f4f4f0', schrift: '#2a6d3a' },
  reise: { namen: ['Reisebüro Fernweh'], farbe: '#1e88b5', schrift: '#fff' },
  schluessel: { namen: ['Schlüsseldienst Bartsicher'], farbe: '#444', schrift: '#ffcf3a' },
  bestatter: { namen: ['Bestattungen Ruhestatt'], farbe: '#222', schrift: '#cfcfcf' },
  fitness: { namen: ['Fitnessstudio Muskelkater'], farbe: '#111', schrift: '#7ed957' },
  bank: { namen: ['Kreisbank', 'Volksspar Bank', 'Alpenland Bank'], farbe: '#c4161c', schrift: '#fff' },
  post: { namen: ['Post & Paket', 'Paketshop'], farbe: '#ffcc00', schrift: '#111' },
  zahnarzt: { namen: ['Zahnarztpraxis Lächeln', 'Zahnarztpraxis Weißzahn'], farbe: '#f4f4f0', schrift: '#1f6fb0' },
  leer: { namen: ['Zu vermieten'], farbe: '#d9d6cf', schrift: '#555' },
  laden2: { namen: ['Kramladen', 'Geschenke Allerlei', 'Haushaltswaren Topf'], farbe: '#8a6d3b', schrift: '#fff' },
};
// Schild eines Ladens: { name, farbe, schrift, ort } – ort: Art aus ORT_ARTEN (dann gilt deren Schild); k: laufende Nummer je Art (Namen reihum)
export function ladenSchild(art, k = 0) {
  const L = LADEN_ARTEN[art]; if (L) return { name: L.namen[k % L.namen.length], farbe: L.farbe, schrift: L.schrift, ort: null };
  const O = ORT_ARTEN[art]; return O ? { name: O.schild, farbe: O.farbe, schrift: O.schrift, ort: art } : null;
}
// Liste [[art, x, z], …] → [{ art, x, z, schild }] mit Namen reihum je Art (gleiche Läden heißen verschieden, solange die Namen reichen)
export function laedenListe(roh) {
  const je = new Map();
  return (roh ?? []).flatMap(([art, x, z]) => { const k = je.get(art) ?? 0; je.set(art, k + 1); const schild = ladenSchild(art, k); return schild ? [{ art, x, z, schild }] : []; });
}
