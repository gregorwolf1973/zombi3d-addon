// 25.12.2026 LVL3 Kertsch – Aussehen der Häuser (Gregor: „Die Häuser sind alt, teilweise kaputt, bunt bemalt“, „Die Hochhäuser haben teilweise Farbmuster“, „Die Balkone sind alle individuell
// gestaltet und haben kleine selbstgebaute Verschläge, Dächerchen oder Wäscheleinen“). Reine Rechnung (tests/krimhaus.test.mjs); gezeichnet im Wand- und Dach-Shader (client/haeuser.mjs,
// #define KRIM) und in client/fassaden.mjs. Die Wandfarben kommen fertig aus dem Weltbau (tools/haeuser.py KRIM_PUTZ) und bleiben stehen.
import { hash01 } from './front.mjs';

const mischen = n => { let h = Math.imul(n ^ (n >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return (h ^ (h >>> 16)) >>> 0; };
export const MAUER = { ziegel: 2, muschelkalk: 3, silikat: 4 };   // Werte in vStil.z (0 verputzt, 1 Klinkersockel)
// Zeichen in den oberen vier Bits von vStil.w: Bit 0 weiße Ecklisenen und Traufband, Bits 1–2 Farbe des Sockelanstrichs (0 grau, 1 blau, 2 rotbraun, 3 grün), Bit 3 stark abgeplatzt
export const krimZeichen = (ecken, sockel, kaputt) => (ecken ? 1 : 0) + 2 * sockel + (kaputt ? 8 : 0);
// (r, g, b) = Wandfarbe aus dem Weltbau (je Haus leicht gestreut) → { alter 0 alt … 2 neu, mauer, zeichen }; hoch: mehrgeschossig (keine Muschelkalk- oder Silikatwand, die kommt aus blockWert)
export function krimStil(r, g, b, hoch = false) {
  let s = mischen(((r << 16) | (g << 8) | b) ^ 0x4b52); const w = () => (s = mischen((s + 0x9e3779b9) | 0)) / 4294967296;
  const a = w(), alter = a < 0.74 ? 0 : a < 0.96 ? 1 : 2, m = w(), mauer = hoch ? 0 : m < 0.2 ? MAUER.muschelkalk : m < 0.29 ? MAUER.silikat : m < 0.34 ? MAUER.ziegel : 0;
  return { alter, mauer, zeichen: krimZeichen(w() < 0.4, Math.floor(w() * 4), alter === 0 && w() < 0.45) };
}

// Mehrgeschosser (Attribut aFa): Art 4 Plattenbau, 5 Ziegelbau aus weißem Silikatziegel mit rotem Muster; Zehner = Farbe 0–4 + 5 · Muster 0–3
// Muster: 0 gestrichene Plattenspalten, 1 Treppe (schräg versetzt), 2 Brüstungsbänder, 3 nur Mäander an den Giebeln (die haben alle)
export const PLATTE = 4, ZIEGELBAU = 5, MUSTERFARBEN = [[226, 178, 62], [206, 120, 66], [150, 196, 176], [122, 158, 190], [176, 92, 78]];
// Lukaskirche: glatter Putz ohne Muster; Hotel und Schulen (fn 31001_1098) ohne Ziegelmuster
const GLATT = new Set(['KRT_105939292', 'KRT_582318528', 'KRT_110899600']);
export const blockWert = z => { if (GLATT.has(z.h.id)) return 0; const platte = z.h.fn === '31001_1098' || z.h.etagen >= 7 || z.z(31) < 0.5; return (platte ? PLATTE : ZIEGELBAU) + 10 * (Math.floor(z.z(32) * MUSTERFARBEN.length) + 5 * Math.floor(z.z(33) * 4)); };
export const blockFarbe = z => MUSTERFARBEN[Math.floor(z.z(32) * MUSTERFARBEN.length)];

// Balkone: jeder für sich. gel: Brüstung 0 Beton (Farbe des Hauses), 1 Gitterstäbe, 2 Wellblech, 3 Bretter, 4 bunte Blechtafel; zu: 0 offen, 1 verglast (Holz), 2 verglast (Kunststoff), 3 halb mit Brettern zu;
// dach: 0 ohne, 1 Wellblech, 2 Wellasbest; dazu Wäsche, Schüssel, Kiste
export const BALKONTON = [[196, 190, 176], [120, 156, 182], [150, 176, 132], [206, 176, 96], [178, 110, 82], [226, 224, 214], [116, 128, 134], [140, 100, 70]];
export function krimBalkon(haus, i) {
  const w = k => hash01(haus * 64 + (i % 64), k + 7 * Math.floor(i / 64), 2512), g = w(1), v = w(2);
  const gel = g < 0.34 ? 0 : g < 0.56 ? 1 : g < 0.74 ? 2 : g < 0.86 ? 3 : 4, zu = v < 0.3 ? 0 : v < 0.62 ? 1 : v < 0.86 ? 2 : 3;
  return { gel, zu, dach: w(3) < (zu ? 0.3 : 0.5) ? 1 + Math.floor(w(4) * 2) : 0, waesche: zu !== 3 && w(5) < (zu ? 0.12 : 0.55), schuessel: w(6) < 0.16, kiste: !zu && w(7) < 0.3, ton: BALKONTON[Math.floor(w(8) * BALKONTON.length)], schraeg: (w(9) - 0.5) * 0.05, tief: 0.85 + w(10) * 0.3 };
}
