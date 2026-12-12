// 0.99.152 Gregor 11.12.: Paket L1 – Straßenmöbel realistischer. Gebaut werden Altglascontainer (weiß/braun/grün), Briefkasten, Mülltonnenhäuschen, Streugutbehälter,
// Telefonzelle, Parkscheinautomat, Kotbeutelspender (und weiter Poller, Fahrradbügel) aus eigener Geometrie: abgerundete Profile, Aufdrucke und Holz über einen Atlas
// (ZELLEN, gezeichnet in client/strassenmoebel.mjs; Holz = grafik/bretter_atlas.jpg, Poly Haven CC0), Schmutz als Farbverlauf. Keine Markenzeichen (kein Posthorn, kein T).
import { Form } from './moebelformen.mjs';

export const ATLAS = 1024;
// Zellen im Atlas: [x, y, Breite, Höhe] in Pixeln von oben links
export const ZELLEN = {
  weiss: [0, 0, 64, 64], holz: [0, 512, 512, 512], streugut: [512, 0, 512, 128], leerung: [512, 128, 160, 200], glas0: [512, 336, 256, 96], glas1: [512, 440, 256, 96], glas2: [512, 544, 256, 96],
  display: [768, 128, 128, 96], pschild: [896, 128, 96, 96], telefon: [768, 232, 256, 64], pfote: [768, 304, 128, 128], hinweis: [896, 304, 128, 128],
};
// Rechteck in UV (unten links → oben rechts), halbes Pixel Rand gegen Bluten
export function zelle(name, dreh = false) {
  const [x, y, w, h] = ZELLEN[name], e = 0.6;
  const r = [(x + e) / ATLAS, 1 - (y + h - e) / ATLAS, (x + w - e) / ATLAS, 1 - (y + e) / ATLAS]; if (dreh) r.push(1); return r;
}
// Stück aus der Holzzelle (Maserung läuft in u): zufällig verschoben, Länge l, Breite b als Anteil der Zelle
function holzStueck(z, dreh = false) {
  const [x, y, w, h] = ZELLEN.holz, len = 0.55 + z() * 0.2, br = 0.1 + z() * 0.08, u0 = z() * (1 - len), v0 = z() * (1 - br);
  const r = [(x + u0 * w) / ATLAS, 1 - (y + (v0 + br) * h) / ATLAS, (x + (u0 + len) * w) / ATLAS, 1 - (y + v0 * h) / ATLAS]; if (dreh) r.push(1); return r;
}
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const mal = (f, k) => [f[0] * k, f[1] * k, f[2] * k];
// Farbe f mit Schmutz: unten dunkler und bräunlicher, mit senkrechten Streifen; st = Stärke, hoch = Höhe in m, bis zu der der Schmutz reicht
const schmutz = (f, st = 0.5, hoch = 0.4) => (x, y, z) => {
  const t = Math.max(0, 1 - y / hoch), s = (0.7 + 0.5 * hash(Math.round(x * 14), Math.round(z * 14))) * st, a = Math.min(0.9, t * t * s + 0.03 * hash(x * 9, y * 9));
  return [f[0] * (1 - a) + 0.07 * a, f[1] * (1 - a) + 0.05 * a, f[2] * (1 - a) + 0.03 * a];
};
const GRAU = [0.42, 0.44, 0.45], DUNKEL = [0.12, 0.13, 0.14], SCHWARZ = [0.02, 0.02, 0.02], WEISS = [0.85, 0.85, 0.82], HELL = [0.75, 0.76, 0.76];
const GELB = [0.95, 0.6, 0.01], STREU = [0.92, 0.66, 0.02], MAGENTA = [0.5, 0.02, 0.2];
export const ALTGLAS_FARBE = [[0.82, 0.83, 0.8], [0.32, 0.17, 0.07], [0.1, 0.32, 0.12]];   // Weißglas, Braunglas, Grünglas
// Tonnen im Mülltonnenhäuschen: lokal (x, z) und Farbe (Index in TONNEN_FARBEN); gezeichnet vom Modell client/muelltonne.mjs (Instanzen)
export const HAEUSCHEN_TONNEN = [[-0.8, -0.2, 0], [0, -0.2, 1], [0.8, -0.2, 2]];

// Bogen aus Punkten: Mittelpunkt (cx, cy), Radien, Winkel a0 → a1 (Grad), k Schritte (ohne Endpunkt a1 wenn ohneEnde)
const bogen = (cx, cy, rx, ry, a0, a1, k) => Array.from({ length: k + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / k) * Math.PI / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const rundRechteck = (x0, y0, x1, y1, r) => [...bogen(x1 - r, y0 + r, r, r, -90, 0, 2), ...bogen(x1 - r, y1 - r, r, r, 0, 90, 2), ...bogen(x0 + r, y1 - r, r, r, 90, 180, 2), ...bogen(x0 + r, y0 + r, r, r, 180, 270, 2)];

// F: undurchsichtiges Netz (Atlas + Farbe je Ecke), G: Glas; beide vorher mit stell() auf den Ort gesetzt. farbe: Glasart des Altglascontainers. Gibt { tonnen } zurück (nur Häuschen).
export function moebelBauen(art, F, G, farbe = 0, id = 0) {
  const z = (() => { let a = 4711 + id * 977; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  switch (art) {
    case 'poller': F.rohr([0, 0, 0], [0, 0.95, 0], 0.08, DUNKEL, 8); F.rohr([0, 0.72, 0], [0, 0.8, 0], 0.083, WEISS, 8); F.rohr([0, 0.84, 0], [0, 0.89, 0], 0.083, WEISS, 8); break;
    case 'fahrradstaender': for (const x of [-0.8, 0, 0.8]) { F.rohr([x, 0, -0.3], [x, 0.82, -0.3], 0.025, GRAU, 6); F.rohr([x, 0, 0.3], [x, 0.82, 0.3], 0.025, GRAU, 6); F.box(x, 0.82, 0, 0.05, 0.05, 0.65, GRAU); } break;
    case 'altglas': altglas(F, farbe, z); break;
    case 'briefkasten': briefkasten(F); break;
    case 'streugut': streugut(F); break;
    case 'muellhaus': muellhaus(F, z); return { tonnen: HAEUSCHEN_TONNEN };
    case 'telefonzelle': telefonzelle(F, G); break;
    case 'parkautomat': parkautomat(F); break;
    case 'kotbeutel': kotbeutel(F); break;
    default: return null;
  }
  return {};
}

// Altglascontainer: Körper mit gerundeten Ecken und Kanten (Profil + Fase), Sockelkufen, zwei Einwurflöcher mit Gummikranz, Beschriftungsschild, Kranöse oben, Schmutz unten
function altglas(F, farbe, z) {
  const f0 = ALTGLAS_FARBE[farbe] ?? ALTGLAS_FARBE[0], R = 0.3, X = 0.73;
  const pts = [[-X, 0.1], [X, 0.1], ...bogen(X - R, 1.12, R, R, 0, 90, 4), ...bogen(-X + R, 1.12, R, R, 90, 180, 4)];
  F.box(0, 0.05, 0, 1.3, 0.1, 1.1, DUNKEL);   // Kufen
  F.profil(pts, -0.64, 0.64, schmutz(f0, 1.7, 0.7), { fase: 0.07, teil: 0.35 });
  F.box(0, 0.55, 0.646, 0.56, 0.21, 0.008, DUNKEL); F.quad([[-0.26, 0.46, 0.651], [0.26, 0.46, 0.651], [0.26, 0.64, 0.651], [-0.26, 0.64, 0.651]], [0.93, 0.93, 0.9], zelle('glas' + farbe));
  for (const x of [-0.34, 0.34]) {   // Einwurfloch: Gummikranz, Innenwand, dunkler Grund
    F.scheibe(x, 0.98, 0.675, 0.18, 0.115, [0.05, 0.05, 0.055], 12);
    F.rohr([x, 0.98, 0.64], [x, 0.98, 0.675], 0.18, [0.05, 0.05, 0.055], 12, { kappen: false });
    F.rohr([x, 0.98, 0.675], [x, 0.98, 0.645], 0.115, [0.03, 0.03, 0.03], 12, { innen: true, kappen: false }); F.scheibe(x, 0.98, 0.647, 0.115, 0, SCHWARZ, 12);
  }
  F.box(0, 1.46, 0, 0.5, 0.06, 0.34, GRAU);   // Kranplatte und Öse
  for (const x of [-0.04, 0.04]) F.box(x, 1.54, 0, 0.012, 0.12, 0.2, GRAU);
  const ring = Array.from({ length: 7 }, (_, i) => { const a = i / 7 * Math.PI * 2; return [Math.cos(a) * 0.085, 1.66 + Math.sin(a) * 0.085, 0]; });
  for (let i = 0; i < 7; i++) F.rohr(ring[i], ring[(i + 1) % 7], 0.014, [0.3, 0.3, 0.3], 3, { kappen: false });
  void z;
}

// Briefkasten (Säulenkasten): gelber Körper mit gewölbtem Dach, Einwurfhaube mit Schlitz, Leerungsschild, Fuß; kein Logo
function briefkasten(F) {
  const pts = [[-0.23, 0.32], [0.23, 0.32], ...bogen(0, 1.05, 0.23, 0.24, 0, 180, 8)];
  F.box(0, 0.16, 0, 0.16, 0.32, 0.16, GRAU); F.box(0, 0.02, 0, 0.34, 0.04, 0.3, DUNKEL);
  F.profil(pts, -0.18, 0.18, schmutz(GELB, 0.5, 0.55), { fase: 0.02, teil: 0.3 });
  F.profil([[0.16, 1.03], [0.27, 0.95], [0.27, 0.9], [0.16, 0.9]], -0.17, 0.17, GELB, { achse: 'x', fase: 0.01 });   // Haube über dem Schlitz
  F.box(0, 0.925, 0.272, 0.3, 0.024, 0.006, SCHWARZ);
  F.box(0, 0.6, 0.184, 0.19, 0.24, 0.008, DUNKEL); F.quad([[-0.08, 0.5, 0.189], [0.08, 0.5, 0.189], [0.08, 0.7, 0.189], [-0.08, 0.7, 0.189]], [0.93, 0.93, 0.9], zelle('leerung'));
  F.box(0, 0.8, 0.184, 0.2, 0.05, 0.006, [0.3, 0.3, 0.3]); F.box(0, 1.15, 0.18, 0.12, 0.014, 0.006, DUNKEL);
}

// Streugutbehälter: gelbe Kunststoffkiste mit Rippen, gewölbter Klappdeckel mit Griffmulde, Scharniere, Aufschrift
function streugut(F) {
  const s = schmutz(STREU, 0.6, 0.3);
  F.box(0, 0.02, 0, 1.06, 0.04, 0.56, DUNKEL);
  F.profil(rundRechteck(-0.55, 0.04, 0.55, 0.54, 0.04), -0.31, 0.31, s, { fase: 0.012, teil: 0.25 });
  F.profil(bogen(0, 0.54, 0.34, 0.25, 0, 180, 6), -0.56, 0.56, s, { achse: 'x', fase: 0.025, teil: 0.4 });
  F.box(0, 0.575, 0.345, 0.34, 0.05, 0.03, DUNKEL);   // Griffmulde
  for (const x of [-0.42, 0.42]) F.box(x, 0.54, -0.32, 0.12, 0.05, 0.03, DUNKEL);
  for (const y of [0.1, 0.46]) F.box(0, y, 0.312, 1.0, 0.012, 0.004, [0.45, 0.3, 0.02]);
  F.quad([[-0.4, 0.17, 0.314], [0.4, 0.17, 0.314], [0.4, 0.38, 0.314], [-0.4, 0.38, 0.314]], [1, 1, 1], zelle('streugut'));
}

// Mülltonnenhäuschen: Holzlatten mit Maserung (Atlas), Eckpfosten, Blende, zwei Klappdeckel mit Griff; vorn offen, die Tonnen stehen als Modell darin
function muellhaus(F, z) {
  const holz = (k = 1) => { const t = 2.0 + 0.8 * z(); return [0.8 * t * k, 0.78 * t * k, 0.66 * t * k]; };
  const latte = (cx, cy, cz, sx, sy, sz, dreh, nur) => F.box(cx, cy, cz, sx, sy, sz, holz(), { nur, uv: () => holzStueck(z, dreh) });
  F.box(0, 0.03, 0, 2.5, 0.06, 1.3, [0.34, 0.34, 0.33]);   // Betonplatte
  for (const x of [-1.25, 1.25]) for (const zz of [-0.64, 0.64]) latte(x, 0.68, zz, 0.1, 1.28, 0.1, true);
  for (let i = 0; i < 9; i++) latte(-1.1 + i * 0.275, 0.62, -0.66, 0.255, 1.2, 0.05, true, ['vorn', 'links', 'rechts', 'oben']);   // Rückwand, senkrechte Latten
  for (const x of [-1.25, 1.25]) for (let j = 0; j < 6; j++) latte(x, 0.15 + j * 0.2, 0, 0.05, 0.18, 1.18, false, ['vorn', 'hinten', 'rechts', 'links', 'oben']);   // Seitenwände, waagrechte Latten
  for (const y of [1.11, 1.22]) latte(0, y, 0.66, 2.4, 0.11, 0.05, false, ['vorn', 'oben', 'unten']);
  const deckel = (x0, x1) => {
    const f = holz(1.1);
    F.profil([[-0.7, 1.26], [0.78, 1.34], [0.78, 1.4], [-0.7, 1.32]], x0, x1, f, { achse: 'x', fase: 0.012, uv: (x, y, zz) => { const r = zelle('holz'); return [r[0] + (x * 0.2 + 0.5) * (r[2] - r[0]) * 0.5, r[1] + (zz * 0.3 + 0.5) * (r[3] - r[1]) * 0.5]; }, kappeUv: () => [zelle('holz')[0] + 0.1, zelle('holz')[1] + 0.2] });
    F.box((x0 + x1) / 2, 1.38, 0.77, 0.4, 0.03, 0.04, DUNKEL); F.box((x0 + x1) / 2, 1.33, -0.72, 0.5, 0.04, 0.03, DUNKEL);
  };
  deckel(-1.3, -0.02); deckel(0.02, 1.3);
}

// Telefonzelle: Rahmen (Pfosten, Riegel, Sprossen), Glasscheiben (G, durchsichtig), Dach mit Schild, innen Apparat mit Display, Tastatur, Hörer an Schnur, Ablage
function telefonzelle(F, G) {
  const H = 0.5, TOP = 2.12;
  for (const [x, zz] of [[-H, -H], [H, -H], [-H, H], [H, H]]) F.box(x, TOP / 2, zz, 0.06, TOP, 0.06, MAGENTA);
  F.box(0, 0.08, 0, 1.04, 0.16, 1.04, mal(MAGENTA, 0.8), { nur: ['vorn', 'hinten', 'rechts', 'links', 'oben'] });
  for (const [n, t] of [[[0, 1], [1, 0]], [[0, -1], [-1, 0]], [[1, 0], [0, -1]], [[-1, 0], [0, 1]]]) {   // je Seite: Riegel unten/Mitte/oben, zwei Sprossen, Scheibe
    const bk = (s, y, L, h, th) => F.box(n[0] * H + t[0] * s, y, n[1] * H + t[1] * s, Math.abs(t[0]) * L + Math.abs(n[0]) * th, h, Math.abs(t[1]) * L + Math.abs(n[1]) * th, MAGENTA);
    bk(0, 0.19, 0.96, 0.06, 0.04); bk(0, 1.1, 0.96, 0.04, 0.03); bk(0, 2.08, 0.96, 0.07, 0.05);
    for (const s of [-0.16, 0.16]) bk(s, 1.12, 0.03, 1.8, 0.03);
    const e = (a, y) => [n[0] * H + t[0] * a, y, n[1] * H + t[1] * a];
    G.quad([e(-0.47, 0.22), e(0.47, 0.22), e(0.47, 2.06), e(-0.47, 2.06)], [0.7, 0.85, 0.9], null, true, [n[0], 0, n[1]]);
  }
  F.rohr([0.32, 0.85, 0.54], [0.32, 1.3, 0.54], 0.012, [0.7, 0.7, 0.72], 5);   // Türgriff
  F.box(0, 2.2, 0, 1.1, 0.1, 1.1, [0.3, 0.3, 0.31]); F.box(0, 2.27, 0, 1.0, 0.04, 1.0, [0.35, 0.35, 0.36]);
  F.box(0, 2.2, 0.553, 0.86, 0.12, 0.008, [0.9, 0.9, 0.9]); F.quad([[-0.4, 2.15, 0.558], [0.4, 2.15, 0.558], [0.4, 2.25, 0.558], [-0.4, 2.25, 0.558]], [1, 1, 1], zelle('telefon'));
  // Innenleben an der Rückwand
  F.box(0, 1.15, -0.475, 0.7, 0.95, 0.025, [0.32, 0.33, 0.34]);
  F.box(0, 1.28, -0.4, 0.32, 0.5, 0.15, [0.14, 0.15, 0.17]);
  F.quad([[-0.11, 1.41, -0.323], [0.11, 1.41, -0.323], [0.11, 1.5, -0.323], [-0.11, 1.5, -0.323]], [1, 1, 1], zelle('display'));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) F.box(-0.07 + c * 0.07, 1.33 - r * 0.055, -0.321, 0.05, 0.04, 0.008, HELL);
  F.box(0.1, 1.12, -0.32, 0.06, 0.04, 0.008, HELL);   // Münz-/Kartenschlitz
  F.rohr([-0.24, 1.18, -0.33], [-0.24, 1.4, -0.33], 0.016, SCHWARZ, 5); F.box(-0.24, 1.43, -0.33, 0.06, 0.09, 0.06, SCHWARZ); F.box(-0.24, 1.17, -0.33, 0.06, 0.07, 0.06, SCHWARZ);   // Hörer
  F.rohr([-0.24, 1.14, -0.33], [-0.1, 1.08, -0.32], 0.006, SCHWARZ, 3, { kappen: false });   // Schnur
  F.box(0, 0.88, -0.36, 0.55, 0.03, 0.22, DUNKEL);   // Ablage
}

// Parkscheinautomat: schmale Säule mit breiterem Kopf (Profil, gerundet), Display, Tasten, Münzschlitz, Ausgabefach, blaues P, Solarzelle
function parkautomat(F) {
  const K = [0.16, 0.2, 0.25], pts = [[-0.14, 0.05], [0.14, 0.05], [0.14, 1.24], [0.205, 1.3], ...bogen(0.17, 1.5, 0.035, 0.055, 0, 90, 3).map(p => [p[0] + 0.0, p[1]]), ...bogen(-0.17, 1.5, 0.035, 0.055, 90, 180, 3), [-0.205, 1.3], [-0.14, 1.24]];
  F.box(0, 0.025, 0, 0.34, 0.05, 0.28, DUNKEL);
  F.profil(pts, -0.12, 0.12, schmutz(K, 0.4, 0.3), { fase: 0.02, teil: 0.4 });
  F.profil([[-0.14, 1.555], [0.14, 1.555], [0.14, 1.61], [-0.14, 1.6]], -0.1, 0.11, [0.08, 0.1, 0.25], { achse: 'x', fase: 0.0 });   // Solarzelle (kippt leicht)
  F.quad([[-0.13, 1.4, 0.146], [0.13, 1.4, 0.146], [0.13, 1.5, 0.146], [-0.13, 1.5, 0.146]], [1, 1, 1], zelle('display'));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) F.quad([[-0.1 + c * 0.075, 1.2 + r * 0.045, 0.1305], [-0.06 + c * 0.075, 1.2 + r * 0.045, 0.1305], [-0.06 + c * 0.075, 1.235 + r * 0.045, 0.1305], [-0.1 + c * 0.075, 1.235 + r * 0.045, 0.1305]], HELL);
  F.box(0, 1.12, 0.122, 0.22, 0.05, 0.01, DUNKEL); F.box(0, 1.12, 0.128, 0.1, 0.014, 0.004, SCHWARZ);   // Münzeinwurf
  F.box(0, 0.98, 0.122, 0.2, 0.07, 0.012, SCHWARZ);   // Ausgabefach
  F.quad([[-0.09, 0.55, 0.125], [0.09, 0.55, 0.125], [0.09, 0.73, 0.125], [-0.09, 0.73, 0.125]], [1, 1, 1], zelle('pschild'));
}

// Kotbeutelspender („Hundestation“): Pfosten, grüner Beutelspender mit Schild und Entnahmeschlitz, darunter kleiner Abfallbehälter
function kotbeutel(F) {
  const GRUEN = [0.06, 0.34, 0.13];
  F.rohr([0, 0, -0.06], [0, 1.36, -0.06], 0.035, GRAU, 7);
  F.profil([[-0.13, 0.98], [0.13, 0.98], ...bogen(0.1, 1.27, 0.03, 0.03, 0, 90, 2), ...bogen(-0.1, 1.27, 0.03, 0.03, 90, 180, 2)], -0.05, 0.07, schmutz(GRUEN, 0.2, 1.0), { fase: 0.012 });
  F.quad([[-0.1, 1.07, 0.0815], [0.1, 1.07, 0.0815], [0.1, 1.27, 0.0815], [-0.1, 1.27, 0.0815]], [1, 1, 1], zelle('pfote'));
  F.box(0, 1.01, 0.075, 0.16, 0.03, 0.02, SCHWARZ); F.box(0.03, 0.995, 0.085, 0.05, 0.05, 0.004, [0.9, 0.9, 0.88]);   // Schlitz, herausschauender Beutel
  F.rohr([0, 0.42, 0.03], [0, 0.8, 0.03], 0.105, [0.05, 0.27, 0.1], 10); F.oben(0, 0.802, 0.03, 0.09, SCHWARZ, 10);
  F.rohr([0, 0.8, 0.03], [0, 0.82, 0.03], 0.11, DUNKEL, 10, { kappen: false });
  F.box(0, 0.44, -0.035, 0.05, 0.05, 0.03, GRAU);   // Halter am Pfosten
}
