// 20.12. Gregor: „Die Zivilisten in Königsdorf sind fehl am Platz, verlege sie weit hinter die Front in ein Auffanglager.“
// Nur Welten mit gebauter Verteidigungslinie (verteidigung.json, Königsdorf-Wiesen). Ein Lager von 50 × 35 m, 450–500 m hinter der Linie (eigene Seite, Südwesten), auf freier,
// ebener Wiese (höchstens 0,2 m Höhenunterschied, gesucht am 20.12.): Bauzaun rundum mit offenem Tor nach Norden (zur Straße), sieben Gruppenzelte (client/feldlager.mjs),
// Feldküche mit Tischen, Nachschubkisten, Dixi-Klos, Wasserkanister, ein Rotkreuz-Schild, Rettungswagen und Unimog. Die Zivilisten (server/menschen.mjs) entstehen und bleiben hier.
// Server UND Client rechnen dieselben Hindernisse (gemeinsam/sperren.mjs ruft lagerHindernisse). Wird die Verteidigung neu erzeugt, muss die Fläche frei bleiben (tests/auffanglager.test.mjs).
export const LAGER = Object.freeze({ x: -548, z: 307, halbX: 25, halbZ: 17.5, tor: 3.5, zaunL: 3.5, zaunH: 2.0 });
export const lagerFuer = vtg => (vtg?.front?.length ? LAGER : null);
const ZAUN_B = 0.12;   // m Dicke eines Zaunfeldes (Kollision)

// Gruppenzelte: [u, v (m ab Lagermitte, v nach Süden), Gier, groß]; lange Achse entlang x. Die Reihenfolge bestimmt die Öffnung der Zeltplane (client/feldlager.mjs, Stufe = Nummer mod 4):
// 0 Nordseite offen (Gier +90°), 1 halb offen, 2 ganz offen auf der Gegenseite, 3 geschlossen
const R = Math.PI / 2;
export const ZELTE = Object.freeze([[-17, 7, R, 0], [-14, -9.5, R, 1], [14, -9.5, R, 1], [-8, 7, R, 0], [1, 7, R, 0], [9.5, 7, -R, 0], [18, 7, -R, 0]]);
export const TISCHE = Object.freeze([[8, -1.5, R], [8, 1.5, R]]);
export const KUECHE = Object.freeze([19, -2, R]);
export const KISTEN = Object.freeze([[-21.5, -2, 0, 0], [-21.5, 0.5, 0, 1], [-19.5, 1.5, 0.3, 0], [-5, -3, 0, 1], [-3.2, -3, 0.2, 0], [-5, -1.3, 0, 0]]);   // [u, v, Gier, Palette 1/Kiste 0]
export const KLOS = Object.freeze([[-23, 14.5], [-21, 14.5], [-19, 14.5]]);   // Dixi-Reihe an der Südwestecke, Türen nach Norden
export const KANISTER = Object.freeze([[17.5, -5.2], [18.1, -5.4], [18.8, -5.1], [17.8, -4.7], [18.5, -4.6], [19.2, -4.8]]);
export const SCHILD = Object.freeze({ u: -6.5, v: -LAGER.halbZ - 2.6, w: Math.PI });   // Rotkreuz-Tafel vor dem Tor, Vorderseite nach Norden
export const FAHRZEUGE_LAGER = Object.freeze([{ art: 'rtw', u: 10, v: -23, w: R }, { art: 'unimog', u: 20, v: 12.5, w: -R }]);
export const WEG_ZUR_STRASSE = Object.freeze([[0, -LAGER.halbZ - 1], [0, -26], [2, -34], [6, -44], [10, -60], [16, -80], [22, -95], [30, -104], [34, -107]]);   // Schotterweg zur Straße (u, v)

export const welt = (u, v) => [LAGER.x + u, LAGER.z + v];
export const imLager = (x, z, rand = 0) => Math.abs(x - LAGER.x) <= LAGER.halbX + rand && Math.abs(z - LAGER.z) <= LAGER.halbZ + rand;

// Zaunfelder (Bauzaun, 3,5 m): Mitte und Länge in Weltmaßen, w = Richtung entlang des Feldes. Das Tor (7 m) bleibt offen, die Flügel stehen nach innen.
export function zaunFelder() {
  const L = LAGER, aus = [], strecke = (a, b, hell) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / L.zaunL)), l = len / n, w = Math.atan2(b[0] - a[0], b[1] - a[1]);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; aus.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, w, l, hell: !!hell }); }
  };
  const [x0, z0, x1, z1] = [L.x - L.halbX, L.z - L.halbZ, L.x + L.halbX, L.z + L.halbZ], t = L.tor;
  strecke([x0, z0], [L.x - t, z0]); strecke([L.x + t, z0], [x1, z0]);   // Nord (mit Tor)
  strecke([x0, z1], [x1, z1]); strecke([x0, z0], [x0, z1]); strecke([x1, z0], [x1, z1]);
  return aus;
}
// Torflügel: nach innen aufgeschwenkt (Scharnier am Zaunende, Flügel zeigt nach Süden und ein wenig vom Durchgang weg)
export function torFluegel() {
  const L = LAGER, a = 0.2, aus = [];
  for (const s of [-1, 1]) {
    const dx = s * Math.sin(a), dz = Math.cos(a);
    aus.push({ x: L.x + s * L.tor + dx * L.zaunL / 2, z: L.z - L.halbZ + dz * L.zaunL / 2, w: Math.atan2(dx, dz), l: L.zaunL, hell: true });
  }
  return aus;
}

// feste Hindernisse (Form wie gemeinsam/sperren.mjs): { x, z, w, l (entlang w), b, h }
export function lagerHindernisse(vtg) {
  const L = lagerFuer(vtg); if (!L) return [];
  const aus = [];
  for (const f of [...zaunFelder(), ...torFluegel()]) aus.push({ x: f.x, z: f.z, w: f.w, l: f.l, b: ZAUN_B, h: L.zaunH, sperre: 'lager' });
  for (const [u, v, w, gross] of ZELTE) { const [x, z] = welt(u, v); aus.push({ x, z, w, l: (gross ? 8.4 : 6.2) - 0.3, b: (gross ? 5.0 : 3.8) - 0.3, h: gross ? 3.0 : 2.4, sperre: 'lager' }); }
  for (const [u, v, w] of TISCHE) { const [x, z] = welt(u, v); aus.push({ x, z, w, l: 3.3, b: 1.9, h: 0.8, sperre: 'lager' }); }
  { const [x, z] = welt(KUECHE[0], KUECHE[1]); aus.push({ x, z, w: KUECHE[2], l: 2.4, b: 1.3, h: 1.6, sperre: 'lager' }); }
  for (const [u, v, w, pal] of KISTEN) { const [x, z] = welt(u, v); aus.push({ x, z, w, l: pal ? 1.4 : 1.2, b: pal ? 1.3 : 0.6, h: 0.5, kiste: true, sperre: 'lager' }); }
  for (const [u, v] of KLOS) { const [x, z] = welt(u, v); aus.push({ x, z, w: 0, l: 1.2, b: 1.2, h: 2.4, sperre: 'lager' }); }
  { const [x, z] = welt(SCHILD.u, SCHILD.v); aus.push({ x, z, w: 0, l: 2.6, b: 0.25, h: 2.6, sperre: 'lager' }); }
  const mass = { rtw: [6.0, 2.2, 2.7], unimog: [5.5, 2.3, 2.8] };
  for (const f of FAHRZEUGE_LAGER) { const [x, z] = welt(f.u, f.v), [l, b, h] = mass[f.art]; aus.push({ x, z, w: f.w, l: l - 0.3, b: b - 0.2, h, sperre: 'lager' }); }
  return aus;
}
