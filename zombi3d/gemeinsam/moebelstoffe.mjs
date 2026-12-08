// Oberflächen der Möbel (0.26.1): Stoffklassen, Farbpaletten und der Stil je Möbelstück. Reine Zahlen ohne THREE – das Bauwerkzeug (tools/innen_modelle.mjs)
// schreibt je Eckpunkt die Klasse ins Modell (_STOFF), gezeichnet wird in client/moebelmaterial.mjs (ein gemeinsames Material, ein Zeichenaufruf je Modell).
// Farbe eines Pixels = Eckfarbe (Helligkeit und gebackene Verdeckung bzw. Eigenfarbe) × Klassen- oder Palettenfarbe × Muster der Oberfläche − Gebrauchsspuren.
import { hashText } from './zufall.mjs';

// Kanal der Mustertextur (client/moebelstoff.mjs): 0 Holzmaserung, 1 Gewebe, 2 Kratzer/Rost, 3 Flecken
export const MUSTER = { holz: 0, gewebe: 1, kratzer: 2, flecken: 3 };
// farbe = sRGB-Hex (bei Palette bzw. Eigenfarbe nur ein Helligkeitsfaktor), rau/metall = Material, muster/je_m = Textur und Wiederholungen je Meter,
// stark = Kontrast des Musters, palette: 1 Holz, 2 Stoff, 3 Lack (je Möbelstück gewählt), schaden: 'holz' (Kratzer hell), 'rost', 'stoff' (Flecken), 'glatt'
const K = (name, farbe, rau, metall, muster, jeM, stark, extra = {}) => ({ name, farbe, rau, metall, muster: MUSTER[muster], jeM, stark, palette: 0, hell: 1, schaden: 'stoff', ...extra });
export const KLASSEN = [
  K('holz', 0xffffff, 0.62, 0, 'holz', 1.25, 0.85, { palette: 1, schaden: 'holz' }),
  K('holz_dunkel', 0xffffff, 0.66, 0, 'holz', 1.25, 0.85, { palette: 1, hell: 0.5, schaden: 'holz' }),
  K('stoff', 0xffffff, 0.96, 0, 'gewebe', 2.4, 0.75, { palette: 2 }),
  K('stoff_dunkel', 0xffffff, 0.96, 0, 'gewebe', 2.4, 0.75, { palette: 2, hell: 0.45 }),
  K('leinen', 0xb9b2a0, 0.92, 0, 'gewebe', 3.2, 0.45),
  K('lack', 0xffffff, 0.34, 0.05, 'flecken', 0.9, 0.22, { palette: 3, schaden: 'rost' }),
  K('metall', 0x8c9196, 0.36, 0.45, 'kratzer', 1.1, 0.55, { schaden: 'rost' }),
  K('metall_dunkel', 0x3a3d41, 0.45, 0.4, 'kratzer', 1.1, 0.6, { schaden: 'rost' }),
  K('rost', 0x6f6259, 0.7, 0.3, 'kratzer', 0.9, 0.9, { schaden: 'rost' }),
  K('keramik', 0xc9cabf, 0.16, 0, 'flecken', 0.7, 0.14, { schaden: 'glatt' }),
  K('kunststoff', 0x26282b, 0.42, 0, 'flecken', 1.6, 0.3, { schaden: 'glatt' }),
  K('kunststoff_hell', 0xa9a596, 0.4, 0, 'flecken', 1.6, 0.22, { schaden: 'glatt' }),
  K('glas', 0x1d2a2b, 0.07, 0.25, 'flecken', 0.8, 0.25, { schaden: 'glatt' }),
  K('pflanze', 0x3f5c2c, 0.8, 0, 'flecken', 5, 0.9),
  K('lampe', 0xb8a47c, 0.9, 0, 'gewebe', 4, 0.4),
  K('fell', 0x6d4a2e, 1, 0, 'flecken', 9, 1.1),
  K('pappe', 0x8a6a45, 0.95, 0, 'flecken', 2.2, 0.45),
  K('kokos', 0x6a4f2c, 1, 0, 'gewebe', 1.4, 1.3),
  K('eigen_matt', 0xffffff, 0.82, 0, 'flecken', 2, 0.4),
  K('eigen_stoff', 0xffffff, 0.95, 0, 'gewebe', 2.6, 0.7),
  K('eigen_glanz', 0xffffff, 0.15, 0.15, 'flecken', 3, 0.2, { schaden: 'glatt' }),
  K('eigen_lack', 0xffffff, 0.45, 0.15, 'kratzer', 1.2, 0.55, { schaden: 'rost' }),
];
export const KL = Object.fromEntries(KLASSEN.map((k, i) => [k.name, i]));
export const ECK_FAKTOR = 0.7;   // Eckfarben sind mit diesem Faktor gespeichert (Helligkeiten über 1 möglich); die Zeichnung teilt wieder

// gedeckte Farben (sRGB)
export const PALETTE_HOLZ = [0x9a6c42, 0x6a462e, 0xb58f5c, 0x5a3428, 0x877660, 0xae8a64, 0xbab39f, 0x76846f];   // Eiche, Nussbaum, Kiefer, Mahagoni, grau gebeizt, Buche, weiß lackiert, graugrün lackiert
export const PALETTE_STOFF = [0x7a2f28, 0x6a6a38, 0x9a7a30, 0x3f5568, 0x6b5242, 0x55565a, 0x8d8470, 0x2f5a52, 0x6e3f58, 0x31407a];
export const PALETTE_LACK = [0xc4c5bd, 0xbcb292, 0x8d9a8c, 0x7f8f9c, 0x9a3a30, 0x3c3e42];

// Holzfarben je Möbelart: Küchenfronten oft lackiert, Betten/Schränke eher dunkel
const KUECHE = new Set(['kschrank', 'spuele', 'herd', 'badschrank']), KUECHE_HOLZ = [0, 2, 5, 6, 7];
// Abnutzung je Hauszustand: 0 = neu … 1 = heruntergekommen; 2 = ausgebrannt (verkohlt)
export const ABNUTZUNG = { lager: 0.45, bewohnt: 0.3, gepluendert: 0.75, verbarrikadiert: 0.55, ausgebrannt: 2 };

const LAGER_STOFF = [0, 1, 4, 5, 6, 7];
// Stil eines Möbelstücks: [Holz, Stoff, Lack, Abnutzung] – fest je Haus (alle Spieler gleich). Gleiche Möbelart im selben Haus = gleiche Farbe (Stühle am Tisch),
// Holzton und Geräte-Lack sind je Haus abgestimmt; im Lager der Kirche hat jedes Stück seine eigene Decke. haus = Kennung des Hauses, kaputt = Möbel steht schief,
// nr = beliebige feste Kennung des Stücks (z. B. sein Ort)
export function moebelStil(haus, art, zustand, kaputt = false, nr = 0) {
  const h = hashText(String(haus) + '#holz'), a = hashText(String(haus) + '#' + art), grund = h % 6;
  const holz = KUECHE.has(art) ? KUECHE_HOLZ[hashText(String(haus) + '#kueche') % KUECHE_HOLZ.length] : (a % 5 === 0 ? (a >>> 4) % 6 : grund);
  const stoff = zustand === 'lager' ? LAGER_STOFF[(hashText(art + '#' + nr) >>> 3) % LAGER_STOFF.length] : (a >>> 7) % PALETTE_STOFF.length;
  const l = hashText(String(haus) + '#lack'), lack = l % 10 < 6 ? 0 : 1 + (l >>> 8) % (PALETTE_LACK.length - 1);   // meist weiß
  const w = ABNUTZUNG[zustand] ?? ABNUTZUNG.bewohnt;
  return [holz, stoff, lack, w >= 2 ? 2 : Math.min(1, w + (kaputt ? 0.25 : 0) + ((a >>> 13) % 100) / 1000)];
}
