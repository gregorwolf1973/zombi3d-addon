// 24.12. Autokennzeichen je Ort: Geretsried und Königsdorf deutsch, Kertsch russisch (Gebiet 82). Alle erfunden. Octavia und Passat bringen im Modell ein fremdes Schild mit, das hier überdeckt wird.
// Ohne three.js und DOM, prüfbar in Node (tests/kennzeichen.test.mjs); gezeichnet und angebracht in client/kennzeichen.mjs.
export const KZ_SPALTEN = 4, KZ_ZEILEN = 8, KZ_ZAHL = KZ_SPALTEN * KZ_ZEILEN;
// Mitte des Schilds in m (Boden y = 0, Fahrzeugmitte z = 0, vorn +z); z: knapp vor der äußersten Stelle der Karosserie hinter dem Schild (tools/_auto_ansicht.mjs)
export const KZ_LAGE = {
  opel: { h: [0.44, 2.195], v: [0.435, 2.2] }, limousine: { h: [0.77, 2.19], v: [0.44, 2.24] }, octavia: { h: [0.795, 2.29], v: [0.4, 2.365] }, sprinter: { h: [0.8, 2.95], v: [0.42, 2.965] },
  golf: { h: [0.475, 2.085], v: [0.435, 2.085] }, passat: { h: [0.545, 2.375], v: [0.495, 2.395] }, stufenheck: { h: [0.52, 2.43], v: [0.5, 2.435] },
  lada: { h: [0.72, 1.99], v: [0.45, 2.085] }, buchanka: { h: [0.66, 2.195], v: [0.66, 2.195] }, wolga: { h: [0.72, 2.32], v: [0.5, 2.385] }, wolgabock: { h: [0.72, 2.32], v: [0.5, 2.385] },
};
export const KZ_B = 0.54, KZ_H = 0.122;   // etwas größer als echt (520 × 110 mm): deckt die Schilder der Modelle ab
const KREIS = ['TÖL', 'TÖL', 'TÖL', 'WOR', 'WOR', 'M', 'M', 'STA'], AB = 'ABCDEFGHKLMNPRTUVWXZ', KYR = 'АВЕКМНОРСТУХ', NICHT = new Set(['HJ', 'KZ', 'NS', 'SA', 'SS']);
const w = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const aus = (abc, i, k) => abc[Math.floor(w(i, k) * abc.length)];
export function kennzeichenText(i, sprache = null) {
  if (sprache === 'ru') return { ru: true, text: `${aus(KYR, i, 1)} ${String(1 + Math.floor(w(i, 2) * 998)).padStart(3, '0')} ${aus(KYR, i, 3)}${aus(KYR, i, 4)}`, gebiet: i % 5 === 4 ? '123' : '82' };
  let b = aus(AB, i, 5) + aus(AB, i, 6); if (NICHT.has(b)) b = 'WG';
  return { ru: false, kreis: KREIS[i % KREIS.length], text: `${b} ${10 + Math.floor(w(i, 7) * 980)}` };
}
export const kennzeichenNr = k => ((k * 13 + 5) % KZ_ZAHL + KZ_ZAHL) % KZ_ZAHL;   // Nummer des Autos → Feld der Tafel; geparkt und gefahren dasselbe
