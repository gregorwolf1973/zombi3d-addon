// 13.12. Gregor: „Die Läden brauchen aber auch Banner, Schaufenster, Haupteingang, ggf. ausgestellte Ware davor, nicht nur ein Schild.“ – gemalte Ladenfronten
// für client/schilder.mjs (im selben Atlas, also ohne weiteren Zeichenaufruf): je Ladenart ein Schaufensterbild mit Glastür (Inhalt nach Art: Brotregale,
// Dönerspieß, Tische, Puppen, Bücher …), eine Markise und Dinge vor dem Laden (Bistrotisch, Kundenstopper, Blumenkübel …) als Ausschnitt-Bilder.
// Nur gemalt (Canvas 2D), keine Marken, keine Fotos. Je Laden ca. 10–24 Dreiecke.
import { ws } from '../gemeinsam/weltschrift.mjs';

export const FRONT_ZEILEN = 2;   // Schaufensterbild: 512 × 224 Punkte (zwei Atlaszeilen)
// Dinge vor dem Laden: eine Zelle aus 4 × STUECK_ZEILEN Bildern (je 128 × 112); h: Höhe in m (Breite = h · 128/112), kreuz: zwei gekreuzte Flächen, quer: quer zur Wand
export const STUECK_ZEILEN = 3;
export const STUECKE = {
  tisch: { i: 0, h: 1.15, kreuz: true }, aufsteller: { i: 1, h: 1.05 }, kuebel: { i: 2, h: 1.3, kreuz: true }, blumen: { i: 3, h: 0.95 },
  kleider: { i: 4, h: 1.55 }, zeitung: { i: 5, h: 1.25 }, rad: { i: 6, h: 1.35 }, obst: { i: 7, h: 1.05 }, schirm: { i: 8, h: 2.5, kreuz: true }, buchtisch: { i: 9, h: 1.0 }, schirmRot: { i: 10, h: 2.5, kreuz: true },
};
// je Art: innen (was hinter der Scheibe ist), markise, licht (warm/kalt), stuecke (vor dem Laden, reihum)
const STIL = {
  baecker: { innen: 'brot', markise: 'streifen', stuecke: ['aufsteller', 'tisch'] },
  metzger: { innen: 'theke', markise: 'streifen', licht: 'kalt', stuecke: ['aufsteller', 'kuebel', 'aufsteller'] },
  doener: { innen: 'doener', stuecke: ['tisch', 'aufsteller'] },
  imbiss: { innen: 'doener', stuecke: ['tisch'] },
  pizza: { innen: 'lokal', markise: 'voll', stuecke: ['tisch', 'kuebel'] },
  asia: { innen: 'lokal', laternen: true, stuecke: ['aufsteller'] },
  inder: { innen: 'lokal', gardine: true, stuecke: ['aufsteller', 'kuebel'] },
  gasthaus: { innen: 'lokal', gardine: true, stuecke: ['tisch', 'schirm', 'kuebel'] },
  kneipe: { innen: 'lokal', gardine: true, dunkel: true, stuecke: ['kuebel'] },
  cafe: { innen: 'cafe', markise: 'voll', stuecke: ['tisch', 'schirm', 'tisch'] },
  eis: { innen: 'eis', markise: 'streifen', stuecke: ['tisch', 'schirm', 'aufsteller'] },
  friseur: { innen: 'salon', licht: 'kalt', stuecke: ['aufsteller'] }, kosmetik: { innen: 'salon', licht: 'kalt', stuecke: ['kuebel'] },
  mode: { innen: 'mode', stuecke: ['kleider'] }, schuhe: { innen: 'schuhe' }, sport: { innen: 'sport', stuecke: ['rad'] },
  optiker: { innen: 'vitrine', licht: 'kalt' }, schmuck: { innen: 'vitrine' }, hoeren: { innen: 'vitrine', licht: 'kalt' },
  // buecher nach Street View: rote Markisen über jedem Fenster, Büchertische, roter Schirm
  buecher: { innen: 'buecher', markise: 'voll', stuecke: ['buchtisch', 'schirmRot', 'buchtisch'] }, blumen: { innen: 'blumen', markise: 'voll', stuecke: ['blumen', 'blumen', 'kuebel'] },
  elektro: { innen: 'technik', licht: 'kalt' }, fahrrad: { innen: 'fahrrad', stuecke: ['rad', 'rad'] },
  kiosk: { innen: 'kram', stuecke: ['zeitung'] }, lotto: { innen: 'kram', stuecke: ['zeitung'] }, laden2: { innen: 'kram', markise: 'streifen', stuecke: ['obst'] },
  laden: { innen: 'kram', markise: 'streifen', stuecke: ['obst', 'aufsteller'] }, markt: { innen: 'markt', stuecke: ['obst', 'obst'] },
  getraenke: { innen: 'markt' }, drogerie: { innen: 'markt', licht: 'kalt' }, apotheke: { innen: 'vitrine', licht: 'kalt', stuecke: ['aufsteller'] },
  leer: { innen: 'leer' },
};
export const stil = art => STIL[art] ?? { innen: 'plakat' };
export const hatMarkise = art => !!stil(art).markise;

// fester Zufall je Name (gleiche Art sieht überall gleich aus, verschiedene Arten verschieden)
function zufall(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return () => (h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296; }
const rr = (g, x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
const kreis = (g, x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const oval = (g, x, y, rx, ry, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
const BUNT = ['#c0392b', '#2e86c1', '#f1c40f', '#27ae60', '#8e44ad', '#e67e22', '#ecf0f1', '#34495e', '#d35400', '#16a085'];

// ---------------------------------------------------------------- Schaufenster
// g: Zeichenfläche (schon auf die Zelle verschoben), W × H Punkte; farbe/schrift: Farben des Ladenschilds
export function frontMalen(g, art, farbe, schrift, W = 512, H = 224) {
  const S = stil(art), z = zufall(art), rahmen = z() < 0.5 ? '#3a3d42' : '#9aa0a5', sockel = 16, oben = 10;
  rr(g, 0, 0, W, H, rahmen);
  rr(g, 0, H - sockel, W, sockel, '#6d6a64'); rr(g, 0, H - sockel, W, 3, '#57544f');   // Sockel aus Stein
  const tuerL = z() < 0.5, tb = 78, tx = tuerL ? 10 : W - 10 - tb;   // Tür links oder rechts
  const fx0 = tuerL ? tx + tb + 8 : 8, fx1 = tuerL ? W - 8 : tx - 8, fy0 = oben, fy1 = H - sockel - 4;
  // Innenraum hinter der Scheibe
  const warm = S.licht !== 'kalt', dunkel = S.dunkel;
  const innen = (x0, x1) => {
    const v = g.createLinearGradient(0, fy0, 0, fy1);
    v.addColorStop(0, dunkel ? '#2a1d14' : warm ? '#6b5440' : '#55606a'); v.addColorStop(1, dunkel ? '#3b2a1c' : warm ? '#b89670' : '#aeb7bf');
    rr(g, x0, fy0, x1 - x0, fy1 - fy0, v);
  };
  innen(fx0, fx1);
  g.save(); g.beginPath(); g.rect(fx0, fy0, fx1 - fx0, fy1 - fy0); g.clip();
  INHALT[S.innen]?.(g, { x0: fx0, x1: fx1, y0: fy0, y1: fy1, farbe, schrift, z, S });
  g.restore();
  // Sprossen: 2–3 Scheiben
  const n = fx1 - fx0 > 300 ? 3 : 2;
  for (let i = 1; i < n; i++) rr(g, fx0 + (fx1 - fx0) * i / n - 3, fy0, 6, fy1 - fy0, rahmen);
  // Glastür mit Oberlicht, Griffstange und Öffnungszeiten
  innen(tx, tx + tb); g.save(); g.beginPath(); g.rect(tx, fy0, tb, fy1 - fy0); g.clip();
  if (S.innen !== 'leer') { rr(g, tx, fy0 + 70, tb, fy1 - fy0 - 70, warm ? '#8a6c50' : '#7d8890'); rr(g, tx + 6, fy0 + 92, tb - 12, 50, 'rgba(0,0,0,0.18)'); }
  g.restore();
  rr(g, tx - 4, fy0 + 34, tb + 8, 5, rahmen); rr(g, tx + tb / 2 - 2, fy0 + 38, 4, fy1 - fy0 - 38, rahmen);   // Oberlicht-Kämpfer, Mittelfuge
  rr(g, tx + tb / 2 - 12, fy0 + 90, 4, 46, '#c9ccd0'); rr(g, tx + tb / 2 + 8, fy0 + 90, 4, 46, '#c9ccd0');      // Griffstangen
  if (S.innen !== 'leer') { rr(g, tx + 8, fy0 + 48, 24, 30, 'rgba(255,255,255,0.85)'); for (let i = 0; i < 5; i++) rr(g, tx + 11, fy0 + 53 + i * 5, 18, 1.5, '#555'); }
  // Werbestreifen in Ladenfarbe unten auf der Scheibe (Folie), bei manchen
  if (!['leer', 'lokal'].includes(S.innen) && z() < 0.6) { rr(g, fx0, fy1 - 16, fx1 - fx0, 10, farbe); rr(g, fx0, fy1 - 16, fx1 - fx0, 2, schrift); }
  // Spiegelung: Himmel oben, schräge helle Streifen
  for (const [x0, x1] of [[fx0, fx1], [tx, tx + tb]]) {
    g.save(); g.beginPath(); g.rect(x0, fy0, x1 - x0, fy1 - fy0); g.clip();
    const s = g.createLinearGradient(0, fy0, 0, fy1); s.addColorStop(0, 'rgba(190,215,235,0.42)'); s.addColorStop(0.45, 'rgba(190,215,235,0.08)'); s.addColorStop(1, 'rgba(255,255,255,0)'); rr(g, x0, fy0, x1 - x0, fy1 - fy0, s);
    g.fillStyle = 'rgba(255,255,255,0.13)'; for (let x = x0 - 120 + z() * 60; x < x1; x += 150) { g.beginPath(); g.moveTo(x, fy1); g.lineTo(x + 40, fy1); g.lineTo(x + 140, fy0); g.lineTo(x + 100, fy0); g.fill(); }
    g.restore();
  }
}

const INHALT = {
  plakat(g, a) { plakate(g, a, 2); milchglas(g, a); },
};
// Regalbretter mit Waren (malen(x, y, i)) und Theke unten
function bretter(g, { x0, x1, y0, y1 }, reihen, malen, brett = '#5b4330') {
  const h = (y1 - y0 - 60) / reihen;
  for (let r = 0; r < reihen; r++) { const y = y0 + 12 + (r + 1) * h; rr(g, x0, y, x1 - x0, 4, brett); for (let x = x0 + 10, i = 0; x < x1 - 10; x += 20, i++) malen(x, y, i, r); }
}
function theke(g, { x0, x1, y1 }, front, deckel = '#d9d4c8', glas = true) {
  rr(g, x0, y1 - 48, x1 - x0, 48, front); rr(g, x0, y1 - 50, x1 - x0, 5, deckel);
  if (glas) rr(g, x0, y1 - 74, x1 - x0, 24, 'rgba(220,235,240,0.35)');
}
function plakate(g, { x0, x1, y0, farbe, schrift, z }, n) {
  for (let i = 0; i < n; i++) {
    const w = 64, x = x0 + (x1 - x0) * (i + 0.5) / n - w / 2 + (z() - 0.5) * 30, y = y0 + 18 + z() * 20;
    rr(g, x, y, w, 88, '#f4f1ea'); rr(g, x + 4, y + 4, w - 8, 50, i % 2 ? farbe : BUNT[Math.floor(z() * BUNT.length)]); rr(g, x + 8, y + 60, w - 16, 6, schrift === '#fff' ? '#333' : schrift); rr(g, x + 8, y + 72, w - 26, 4, '#999');
  }
}
function milchglas(g, { x0, x1, y1, farbe }) { rr(g, x0, y1 - 62, x1 - x0, 34, 'rgba(235,238,240,0.8)'); rr(g, x0, y1 - 46, x1 - x0, 3, farbe); }
function tische(g, { x0, x1, y1, z }, n, decke = '#f4f1ea', stuhl = '#3b2a1c') {
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / n + (z() - 0.5) * 20, y = y1 - 44;
    rr(g, x - 22, y - 30, 6, 44, stuhl); rr(g, x + 16, y - 30, 6, 44, stuhl);   // Stuhllehnen
    rr(g, x - 20, y, 40, 6, decke); rr(g, x - 2, y + 6, 4, 34, '#333'); rr(g, x - 12, y + 38, 24, 3, '#333');
    kreis(g, x, y - 4, 4, '#e6e1d0');
  }
}
Object.assign(INHALT, {
  brot(g, a) {   // Brotregale an der Rückwand, Theke mit Gebäck
    rr(g, a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0, 'rgba(255,214,150,0.25)');
    bretter(g, a, 3, (x, y, i, r) => r < 2 ? oval(g, x, y - 9, 9, 8, ['#a8682c', '#c4863e', '#8a5223'][(i + r) % 3]) : oval(g, x, y - 6, 8, 5, ['#d9a35b', '#b97a36'][i % 2]));
    theke(g, a, '#e8dcc4'); for (let x = a.x0 + 14; x < a.x1 - 10; x += 18) oval(g, x, a.y1 - 56, 7, 4, '#c98d45');
  },
  theke(g, a) {   // Metzger: weiße Fliesen, Theke mit Fleisch, roter Streifen
    rr(g, a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0, '#e9ecec');
    for (let x = a.x0; x < a.x1; x += 14) rr(g, x, a.y0, 1, a.y1 - a.y0, '#cfd4d4'); for (let y = a.y0; y < a.y1; y += 14) rr(g, a.x0, y, a.x1 - a.x0, 1, '#cfd4d4');
    for (let x = a.x0 + 20; x < a.x1 - 20; x += 34) { rr(g, x, a.y0 + 20, 3, 30, '#999'); oval(g, x + 1, a.y0 + 58, 9, 14, '#b5473c'); }   // Würste am Haken
    theke(g, a, '#f4f4f0'); rr(g, a.x0, a.y1 - 30, a.x1 - a.x0, 8, a.farbe);
    for (let x = a.x0 + 12; x < a.x1 - 10; x += 22) oval(g, x, a.y1 - 58, 9, 5, ['#c0504a', '#e08a7a', '#9b3b30'][Math.floor(x / 22) % 3]);
  },
  doener(g, a) {   // Menütafeln mit Bildern oben, Spieß, Edelstahltheke
    const n = Math.max(3, Math.floor((a.x1 - a.x0) / 70));
    for (let i = 0; i < n; i++) { const x = a.x0 + 8 + i * (a.x1 - a.x0 - 16) / n, w = (a.x1 - a.x0 - 16) / n - 6; rr(g, x, a.y0 + 8, w, 46, '#111'); rr(g, x + 4, a.y0 + 12, w - 8, 26, ['#c4883e', '#7aa33a', '#d24a2a', '#e0b04a'][i % 4]); rr(g, x + 4, a.y0 + 42, w - 18, 4, a.schrift); }
    const sx = a.x0 + (a.x1 - a.x0) * 0.3; rr(g, sx - 26, a.y0 + 62, 52, 70, '#555'); g.fillStyle = '#9b5a2a'; g.beginPath(); g.moveTo(sx - 16, a.y0 + 66); g.lineTo(sx + 16, a.y0 + 66); g.lineTo(sx + 9, a.y0 + 128); g.lineTo(sx - 9, a.y0 + 128); g.fill();
    rr(g, sx - 1, a.y0 + 60, 2, 74, '#ccc'); theke(g, a, '#b8bec4', '#dfe3e6');
    for (let x = a.x0 + (a.x1 - a.x0) * 0.5; x < a.x1 - 14; x += 20) rr(g, x, a.y1 - 62, 16, 10, BUNT[Math.floor(x) % 5]);
  },
  lokal(g, a) {   // Gastraum: Tische, Bilder an der Wand, ggf. Laternen oder Scheibengardine
    if (a.S.laternen) for (let x = a.x0 + 30; x < a.x1; x += 60) { rr(g, x - 1, a.y0, 2, 16, '#222'); oval(g, x, a.y0 + 30, 13, 16, '#c0281e'); rr(g, x - 9, a.y0 + 14, 18, 3, '#e8b030'); }
    else for (let x = a.x0 + 26; x < a.x1 - 30; x += 90) { rr(g, x, a.y0 + 22, 44, 32, '#6d4c2f'); rr(g, x + 4, a.y0 + 26, 36, 24, BUNT[Math.floor(a.z() * BUNT.length)]); }
    if (a.farbe && art3(a)) { rr(g, a.x0, a.y0 + 66, a.x1 - a.x0, 4, '#1f6b34'); rr(g, a.x0, a.y0 + 70, a.x1 - a.x0, 4, '#f4f4f0'); rr(g, a.x0, a.y0 + 74, a.x1 - a.x0, 4, '#b3261e'); }
    tische(g, a, Math.max(2, Math.floor((a.x1 - a.x0) / 110)), a.S.dunkel ? '#7a5a3a' : '#f4f1ea');
    if (a.S.gardine) { rr(g, a.x0, a.y1 - 84, a.x1 - a.x0, 84, 'rgba(242,236,222,0.86)'); g.fillStyle = 'rgba(200,190,170,0.6)'; for (let x = a.x0; x < a.x1; x += 10) g.fillRect(x, a.y1 - 84, 2, 84); rr(g, a.x0, a.y1 - 88, a.x1 - a.x0, 4, '#8a7a5a'); }
  },
  cafe(g, a) {   // Kuchentheke links, Tische rechts, Tafel an der Wand
    rr(g, a.x0 + 14, a.y0 + 16, 60, 40, '#1e2a22'); for (let i = 0; i < 4; i++) rr(g, a.x0 + 20, a.y0 + 24 + i * 8, 40 - i * 6, 2, '#e8e8e0');
    const mx = a.x0 + (a.x1 - a.x0) * 0.42; theke(g, { ...a, x1: mx }, '#6f4e37');
    for (let x = a.x0 + 12; x < mx - 10; x += 22) { rr(g, x - 8, a.y1 - 64, 16, 10, ['#f2e6d0', '#7a3b22', '#e8b4c0'][Math.floor(x / 22) % 3]); rr(g, x - 8, a.y1 - 66, 16, 2, '#fff'); }
    tische(g, { ...a, x0: mx + 10 }, 2, '#f4f1ea', '#222');
  },
  eis(g, a) {   // Eistheke mit bunten Wannen, Waffeltüten an der Wand
    for (let x = a.x0 + 20; x < a.x1 - 20; x += 26) { g.fillStyle = '#d9a35b'; g.beginPath(); g.moveTo(x - 7, a.y0 + 30); g.lineTo(x + 7, a.y0 + 30); g.lineTo(x, a.y0 + 54); g.fill(); kreis(g, x, a.y0 + 27, 8, ['#f7c6d9', '#fff3c4', '#8b5a2b', '#c9e7b5'][Math.floor(x / 26) % 4]); }
    theke(g, a, '#f4f1ea'); rr(g, a.x0, a.y1 - 30, a.x1 - a.x0, 6, a.farbe);
    for (let x = a.x0 + 8, i = 0; x < a.x1 - 20; x += 24, i++) rr(g, x, a.y1 - 64, 20, 12, ['#f7c6d9', '#fff3c4', '#7a4a2a', '#c9e7b5', '#f2a25a', '#e9e2f5', '#d94a5a'][i % 7]);
  },
  salon(g, a) {   // Spiegel mit Lampen, schwarze Stühle
    const n = Math.max(2, Math.floor((a.x1 - a.x0) / 90));
    for (let i = 0; i < n; i++) { const x = a.x0 + (a.x1 - a.x0) * (i + 0.5) / n; rr(g, x - 26, a.y0 + 18, 52, 70, '#c8d6dc'); rr(g, x - 26, a.y0 + 14, 52, 4, '#fff7d0'); rr(g, x - 30, a.y0 + 92, 60, 6, '#eee'); rr(g, x - 16, a.y1 - 70, 32, 40, '#111'); rr(g, x - 20, a.y1 - 38, 40, 10, '#111'); rr(g, x - 2, a.y1 - 28, 4, 20, '#888'); }
    rr(g, a.x0, a.y1 - 8, a.x1 - a.x0, 8, '#ddd');
  },
  mode(g, a) {   // Schaufensterpuppen in bunter Kleidung, Kleiderstange dahinter
    rr(g, a.x0, a.y0 + 40, a.x1 - a.x0, 3, '#aaa'); for (let x = a.x0 + 8; x < a.x1; x += 12) rr(g, x, a.y0 + 44, 9, 50, BUNT[Math.floor(x / 12) % BUNT.length]);
    const n = Math.max(2, Math.floor((a.x1 - a.x0) / 80));
    for (let i = 0; i < n; i++) { const x = a.x0 + (a.x1 - a.x0) * (i + 0.5) / n, f = BUNT[(i * 3 + 1) % BUNT.length]; kreis(g, x, a.y0 + 58, 9, '#e8e2da'); rr(g, x - 3, a.y0 + 66, 6, 8, '#e8e2da'); rr(g, x - 16, a.y0 + 74, 32, 50, f); rr(g, x - 14, a.y0 + 124, 12, 50, i % 2 ? '#2b3a55' : f); rr(g, x + 2, a.y0 + 124, 12, 50, i % 2 ? '#2b3a55' : f); rr(g, x - 20, a.y1 - 8, 40, 5, '#888'); }
  },
  schuhe(g, a) { bretter(g, a, 4, (x, y, i) => { rr(g, x - 8, y - 9, 16, 9, ['#3b2a1c', '#111', '#8a5a2a', '#c0392b', '#ecf0f1'][i % 5]); rr(g, x + 2, y - 15, 6, 6, '#222'); }, '#d8d3c8'); },
  sport(g, a) {   // Puppen in Funktionskleidung, Ski/Schläger, Bälle
    INHALT.mode(g, { ...a, x1: a.x0 + (a.x1 - a.x0) * 0.6 });
    for (let x = a.x0 + (a.x1 - a.x0) * 0.64; x < a.x1 - 6; x += 16) rr(g, x, a.y0 + 20, 6, 140, BUNT[Math.floor(x / 16) % 6]);
    for (let x = a.x0 + 20; x < a.x1; x += 40) kreis(g, x, a.y1 - 14, 9, x % 80 < 40 ? '#fff' : '#e67e22');
  },
  vitrine(g, a) {   // helle Wände, kleine beleuchtete Vitrinen mit Brillen/Schmuck, großes Gesichtsplakat
    rr(g, a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0, 'rgba(250,250,250,0.55)');
    const px = a.x0 + 16; rr(g, px, a.y0 + 14, 80, 110, '#e6ddd2'); kreis(g, px + 40, a.y0 + 60, 24, '#d9b8a0'); rr(g, px + 22, a.y0 + 54, 36, 6, '#222'); rr(g, px + 10, a.y0 + 92, 60, 32, a.farbe);
    for (let x = px + 110; x < a.x1 - 30; x += 70) { rr(g, x, a.y1 - 90, 56, 70, '#f7f7f4'); for (let k = 0; k < 3; k++) { rr(g, x + 4, a.y1 - 84 + k * 22, 48, 2, '#bbb'); for (let j = 0; j < 3; j++) { kreis(g, x + 12 + j * 16, a.y1 - 89 + k * 22, 3.5, '#333'); kreis(g, x + 19 + j * 16, a.y1 - 89 + k * 22, 3.5, '#333'); } } }
  },
  buecher(g, a) { bretter(g, a, 4, (x, y, i, r) => { for (let k = 0; k < 4; k++) rr(g, x - 9 + k * 5, y - 22 + ((i + k + r) % 3) * 2, 4, 22 - ((i + k + r) % 3) * 2, BUNT[(i * 4 + k + r) % BUNT.length]); }, '#7a5a3a'); rr(g, a.x0 + 30, a.y1 - 40, a.x1 - a.x0 - 60, 36, '#5b4330'); },
  blumen(g, a) {   // grünes Gewächshausinnere, Eimer mit Sträußen
    rr(g, a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0, 'rgba(70,120,60,0.55)');
    for (let i = 0; i < 40; i++) oval(g, a.x0 + a.z() * (a.x1 - a.x0), a.y0 + a.z() * (a.y1 - a.y0 - 50), 14, 10, ['#3f8f3a', '#2d6b2a', '#5aa54a'][i % 3]);
    for (let x = a.x0 + 16; x < a.x1 - 10; x += 28) { rr(g, x - 10, a.y1 - 34, 20, 30, '#777'); for (let k = 0; k < 5; k++) kreis(g, x - 8 + k * 4, a.y1 - 42 - (k % 2) * 6, 5, ['#e74c3c', '#f1c40f', '#ecf0f1', '#e84393', '#8e44ad'][(k + Math.floor(x / 28)) % 5]); }
  },
  technik(g, a) { for (let x = a.x0 + 14, i = 0; x < a.x1 - 60; x += 74, i++) { rr(g, x, a.y0 + 30, 64, 40, '#111'); const v = g.createLinearGradient(x, 0, x + 64, 0); v.addColorStop(0, BUNT[i % 10]); v.addColorStop(1, BUNT[(i + 3) % 10]); rr(g, x + 3, a.y0 + 33, 58, 34, v); rr(g, x + 28, a.y0 + 70, 8, 12, '#333'); } theke(g, a, '#e8e8e8', '#ccc', false); plakate(g, { ...a, y0: a.y0 + 90 }, 0); },
  fahrrad(g, a) { for (let x = a.x0 + 40, i = 0; x < a.x1 - 30; x += 64, i++) fahrradMalen(g, x, a.y1 - 26, 26, BUNT[i % 6]); for (let x = a.x0 + 10; x < a.x1; x += 30) kreis(g, x, a.y0 + 30, 10, '#222'); },
  kram(g, a) { plakate(g, a, Math.max(2, Math.floor((a.x1 - a.x0) / 100))); bretter(g, { ...a, y0: a.y0 + 60 }, 2, (x, y, i) => rr(g, x - 7, y - 14, 14, 14, BUNT[i % BUNT.length])); },
  markt(g, a) { bretter(g, a, 4, (x, y, i, r) => rr(g, x - 8, y - 16, 16, 16, BUNT[(i + r * 3) % BUNT.length]), '#ccc'); plakate(g, { ...a, y0: a.y0 - 6 }, 2); },
  leer(g, a) {   // Leerstand: Scheiben mit Papier abgeklebt, Plakat „ZU VERMIETEN“
    rr(g, a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0, '#d8d2c4');
    g.fillStyle = 'rgba(120,110,90,0.18)'; for (let i = 0; i < 30; i++) g.fillRect(a.x0 + a.z() * (a.x1 - a.x0), a.y0 + a.z() * (a.y1 - a.y0), 40 + a.z() * 60, 3);
    const n = a.x1 - a.x0 > 300 ? 3 : 2, w = Math.min(150, (a.x1 - a.x0) / n - 16), x = a.x0 + (a.x1 - a.x0) / n / 2 - w / 2, y = a.y0 + 40;   // in die Mitte der ersten Scheibe (nicht über eine Sprosse)
    rr(g, x, y, w, 70, '#fff'); rr(g, x + 4, y + 4, w - 8, 62, '#c0392b');
    g.fillStyle = '#fff'; g.font = `700 ${Math.min(24, w / 6.4)}px system-ui, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ws('ZU'), x + w / 2, y + 22); g.fillText(ws('VERMIETEN'), x + w / 2, y + 48);
  },
});
const art3 = a => a.S === STIL.pizza;   // Pizzeria: grün-weiß-roter Streifen

function fahrradMalen(g, x, y, r, f) {
  g.strokeStyle = '#222'; g.lineWidth = 3; for (const dx of [-r * 1.1, r * 1.1]) { g.beginPath(); g.arc(x + dx, y, r * 0.75, 0, Math.PI * 2); g.stroke(); }
  g.strokeStyle = f; g.lineWidth = 4; g.beginPath(); g.moveTo(x - r * 1.1, y); g.lineTo(x - r * 0.2, y - r * 0.9); g.lineTo(x + r * 0.7, y - r * 0.9); g.lineTo(x + r * 1.1, y); g.moveTo(x - r * 0.2, y - r * 0.9); g.lineTo(x, y); g.lineTo(x - r * 1.1, y); g.moveTo(x, y); g.lineTo(x + r * 0.7, y - r * 0.9); g.stroke();
  rr(g, x - r * 0.35, y - r * 1.15, r * 0.4, 4, '#111'); rr(g, x + r * 0.6, y - r * 1.2, 4, r * 0.3, '#444'); rr(g, x + r * 0.45, y - r * 1.22, r * 0.4, 3, '#444');
}

// ---------------------------------------------------------------- Markise: oben Stoff (Streifen oder einfarbig), unten 22 Punkte Volant mit Bogenkante (durchsichtig ausgeschnitten)
export const MARKISE_VOLANT = 26 / 112;   // Anteil des Volants an der Zellenhöhe
export function markiseMalen(g, art, farbe, W = 512, H = 112) {
  const S = stil(art), hell = '#f4f1ea', v = Math.round(H * MARKISE_VOLANT);
  g.clearRect(0, 0, W, H);
  const streifen = (y0, h) => { if (S.markise === 'voll') return rr(g, 0, y0, W, h, farbe); for (let x = 0, i = 0; x < W; x += 32, i++) rr(g, x, y0, 32, h, i % 2 ? hell : farbe); };
  streifen(0, H - v);
  const sch = g.createLinearGradient(0, 0, 0, H - v); sch.addColorStop(0, 'rgba(0,0,0,0.22)'); sch.addColorStop(1, 'rgba(255,255,255,0.08)'); rr(g, 0, 0, W, H - v, sch);
  g.save(); g.beginPath(); g.rect(0, H - v, W, v - 10); for (let x = 0; x < W; x += 32) { g.moveTo(x, H - 10); g.arc(x + 16, H - 10, 16, Math.PI, 0, true); } g.clip(); streifen(H - v, v); g.restore();
}

// ---------------------------------------------------------------- Dinge vor dem Laden: 4 × 3 Bilder je 128 × 112, Rest durchsichtig, Boden = Unterkante
export function stueckeMalen(g, W = 512, H = 336) {
  g.clearRect(0, 0, W, H);
  const zelle = (i, f) => { g.save(); g.translate((i % 4) * 128, Math.floor(i / 4) * 112); g.beginPath(); g.rect(0, 0, 128, 112); g.clip(); f(); g.restore(); };
  zelle(0, () => {   // Bistrotisch mit zwei Stühlen
    for (const x of [14, 90]) { rr(g, x, 40, 6, 72, '#2b2b2b'); rr(g, x + 18, 40, 6, 72, '#2b2b2b'); rr(g, x, 70, 24, 5, '#2b2b2b'); rr(g, x, 40, 24, 4, '#2b2b2b'); }
    oval(g, 64, 58, 30, 5, '#d8d8d8'); rr(g, 61, 60, 6, 48, '#333'); oval(g, 64, 110, 16, 3, '#333'); kreis(g, 58, 52, 4, '#fff');
  });
  zelle(1, () => {   // Kundenstopper (Tafel)
    g.fillStyle = '#5b4330'; g.beginPath(); g.moveTo(42, 112); g.lineTo(54, 6); g.lineTo(74, 6); g.lineTo(86, 112); g.lineTo(80, 112); g.lineTo(70, 14); g.lineTo(58, 14); g.lineTo(48, 112); g.fill();
    g.fillStyle = '#1e2a22'; g.beginPath(); g.moveTo(52, 92); g.lineTo(58, 16); g.lineTo(70, 16); g.lineTo(76, 92); g.fill();
    for (let i = 0; i < 6; i++) rr(g, 58 + (i % 2) * 2, 26 + i * 10, 10 - (i % 3) * 2, 2, '#f2f2e8');
  });
  zelle(2, () => {   // Pflanzkübel mit Buchskugel
    rr(g, 38, 70, 52, 42, '#7a7570'); rr(g, 34, 66, 60, 8, '#8a857f'); kreis(g, 64, 40, 32, '#3d6e2e'); kreis(g, 54, 32, 14, '#4d8a3a'); kreis(g, 76, 44, 12, '#2f5a24');
  });
  zelle(3, () => {   // Blumeneimer auf Stufen
    rr(g, 6, 92, 116, 20, '#8a8a84'); rr(g, 16, 70, 96, 22, '#9a9a94');
    for (let i = 0; i < 7; i++) { const x = 14 + i * 16, y = i % 2 ? 56 : 78; rr(g, x - 6, y, 12, 14, '#555'); for (let k = 0; k < 4; k++) kreis(g, x - 5 + k * 3.5, y - 6 - (k % 2) * 5, 5, ['#e74c3c', '#f1c40f', '#ecf0f1', '#e84393', '#8e44ad', '#ff7f50'][(i + k) % 6]); rr(g, x - 1, y - 4, 2, 6, '#2d6b2a'); }
  });
  zelle(4, () => {   // Kleiderständer
    rr(g, 10, 6, 108, 5, '#aaa'); rr(g, 10, 6, 5, 106, '#aaa'); rr(g, 113, 6, 5, 106, '#aaa'); rr(g, 4, 106, 120, 4, '#888');
    for (let x = 18, i = 0; x < 108; x += 11, i++) { g.fillStyle = BUNT[i % BUNT.length]; g.beginPath(); g.moveTo(x, 14); g.lineTo(x + 9, 14); g.lineTo(x + 11, 70 + (i % 3) * 8); g.lineTo(x - 2, 70 + (i % 3) * 8); g.fill(); }
  });
  zelle(5, () => {   // Zeitungsständer
    rr(g, 34, 10, 60, 102, '#3a3d42'); for (let k = 0; k < 4; k++) { rr(g, 38, 16 + k * 24, 52, 4, '#555'); rr(g, 40, 2 + k * 24 + 6, 48, 14, ['#f2f2ea', '#e8d8a0', '#f2f2ea', '#d8e2ea'][k]); rr(g, 42, 10 + k * 24, 30, 3, k % 2 ? '#b3261e' : '#111'); }
  });
  zelle(6, () => fahrradMalen(g, 64, 86, 26, '#c0392b'));
  const schirm = (i, stoff, saum) => zelle(i, () => {   // Sonnenschirm (Street View: cremefarben vor Cafés am Karl-Lederer-Platz, rot vor dem Buchladen)
    rr(g, 62, 20, 4, 88, '#5a5550'); rr(g, 50, 106, 28, 6, '#444');
    g.fillStyle = stoff; g.beginPath(); g.moveTo(64, 4); g.lineTo(124, 34); g.lineTo(4, 34); g.fill();
    g.fillStyle = saum; for (const x of [4, 34, 64, 94]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x + 30, 34); g.lineTo(x + 15, 42); g.fill(); }
    rr(g, 62, 0, 4, 6, '#5a5550');
  });
  schirm(8, '#ece3cc', '#d8ccb0'); schirm(10, '#d23a3f', '#b02a30');
  zelle(9, () => {   // Büchertisch: Gestell mit schräger Auslage, bunte Bücher
    rr(g, 10, 70, 4, 42, '#666'); rr(g, 114, 70, 4, 42, '#666'); rr(g, 8, 104, 112, 3, '#666');
    g.fillStyle = '#c8c4bc'; g.beginPath(); g.moveTo(6, 76); g.lineTo(122, 76); g.lineTo(118, 56); g.lineTo(10, 56); g.fill();
    for (let x = 12, i = 0; x < 114; x += 13, i++) { rr(g, x, 60 + (i % 2) * 3, 11, 14 - (i % 2) * 3, BUNT[i % BUNT.length]); rr(g, x + 2, 63 + (i % 2) * 3, 7, 2, '#fff'); }
  });
  zelle(7, () => {   // Obst- und Gemüsestand: Holzkisten auf Gestell
    rr(g, 6, 60, 4, 52, '#6d4c2f'); rr(g, 118, 60, 4, 52, '#6d4c2f'); rr(g, 4, 96, 120, 4, '#6d4c2f');
    for (const [x, y, f] of [[8, 54, '#c0392b'], [48, 54, '#f1c40f'], [88, 54, '#27ae60'], [8, 84, '#e67e22'], [48, 84, '#8e44ad'], [88, 84, '#d35400']]) {
      for (let k = 0; k < 7; k++) kreis(g, x + 5 + (k % 4) * 9, y - 4 - Math.floor(k / 4) * 6, 5.5, f);
      rr(g, x, y, 32, 12, '#a7804f'); rr(g, x, y + 5, 32, 2, '#8a6a40');
    }
  });
}
