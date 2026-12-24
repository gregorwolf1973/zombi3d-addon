// 17.12. Gregor: „wir können durch z.B. gartenhäuser laufen … gleiches beim savehaus mit den säulen usw.“ – dieselbe Lücke bei den großen Stücken, die nur der Client zeichnet:
// Litfaßsäulen und Großflächen (client/werbung.mjs), Schlauchturm und Vordachstützen der Feuerwache, Kübel und Würfel am Karl-Lederer-Platz, Einkaufswagen (client/einrichtungen.mjs).
// Feste Lagen, weil der Client sie aus Daten rechnet, die der Server nicht hat; tests/feste_dinge.test.mjs vergleicht sie mit der Zeichnung. Dünnes bleibt offen: Schilder, Laternen, Aufsteller, Plakate.
export const LITFASS = [[-294.6, 450.7], [-349.4, -390.4], [-25.1, 24.3], [-916.6, -398.9], [-676.2, -591.4]];
export const GROSSFLAECHEN = [[-4.05, 221.07, -0.63, 0.77], [48.97, 456.3, -0.78, 0.63], [-663.45, 289.68, 0.96, 0.29], [-615.5, 429.77, 1, 0.1], [-312.95, -359.46, -0.22, 0.98], [-113.16, -146.9, -0.2, 0.98], [-60.98, -63.41, 0.99, 0.11],
  [-11.01, 18.72, -0.85, 0.53], [-229.49, -242.61, 0.99, -0.13], [-491.44, -517.17, 0.04, 1], [-780.15, -61.07, 0.97, 0.26], [-872.43, -417.79, -0.17, -0.98], [-803.16, -507.65, 0.98, 0.2], [-734.43, -569.83, 0.94, 0.33], [58.1, 554.67, -0.73, 0.68]];
const rund = (x, z, d, h, o = {}) => [0, Math.PI / 4].map(w => ({ x, z, w, l: d * 0.9, b: d * 0.9, h, ...o }));   // runde Säule: zwei gedrehte Quadrate
const FEUERWACHE = [{ x: -334.18, z: -238.39, w: Math.atan2(-0.33, -0.94), l: 4, b: 4, h: 18 }, ...rund(-305.58, -254, 0.4, 3.7), ...rund(-311.62, -251.9, 0.4, 3.7)];
const PLATZ = [...[[-366, 467], [-336, 472], [-351, 500]].flatMap(([x, z]) => rund(x, z, 1.1, 1.2, { umfahr: true })),
  ...Array.from({ length: 20 }, (_, i) => ({ x: -355 + i * 1.5, z: 508, w: 0, l: 0.5, b: 0.5, h: 0.5, umfahr: true }))];
const WAGEN = [[-294.36, 445], [-278.19, 424.65]].map(([x, z]) => ({ x, z, w: Math.atan2(0.62, -0.78), l: 3, b: 0.56, h: 0.95, umfahr: true }));
// Einträge für gemeinsam/hindernisse.mjs; Panzer und Lkw bleiben an Werbung und Kübeln nicht hängen (umfahr)
export const kulissenHindernisse = () => [...LITFASS.flatMap(([x, z]) => rund(x, z, 1.4, 2.9, { umfahr: true })), ...GROSSFLAECHEN.map(([x, z, nx, nz]) => ({ x: x - nx * 0.08, z: z - nz * 0.08, w: Math.atan2(nx, nz), l: 0.3, b: 3.7, h: 3.6, umfahr: true })),
  ...FEUERWACHE, ...PLATZ, ...WAGEN].map(a => ({ ...a, kiste: true, kulisse: true }));
export const OHNE_KULISSE = { ohneKulisse: true };   // für die Platzsuche der Zeichnung: sich selbst nicht im Weg stehen
