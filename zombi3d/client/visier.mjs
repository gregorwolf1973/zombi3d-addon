// 11.12. Zielfernrohre der Panzerfaust (nach dem Foto Zfpzf44) und der RPG-7 (nach dem Schema PGO-7). Alle Marken sind aus der Flugbahn gerechnet
// (gemeinsam/ballistik.mjs): Marke der Entfernung aufs Ziel legen, dann trifft das Geschoss dort. Maße in Bildpixeln aus dem Sichtfeld.
import { abfall, kugelFall } from '../gemeinsam/ballistik.mjs';
import { WAFFEN, ZIEL_VERGROESSERUNG, FOV_NORMAL } from '../gemeinsam/waffen.mjs';

export const VISIER_ARTEN = ['panzerfaust', 'rpg7', 'scharf', 'fernglas', 'mg5', 'g28'];   // 22.12. mg5 = Zieloptik ZO 4x30i   // 12.12.: auch das Fernglas   // 3b: auch das Zielfernrohr des Scharfschützengewehrs
const NS = 'http://www.w3.org/2000/svg';
let el = null, stand = '';

export function visierZeigen(art, fov) {
  const an = VISIER_ARTEN.includes(art), neu = an ? `${art} ${fov.toFixed(1)} ${innerWidth} ${innerHeight}` : '';
  if (neu === stand) return;
  stand = neu;
  if (!el) { el = document.createElementNS(NS, 'svg'); el.id = 'visier'; document.body.appendChild(el); }
  el.style.display = an ? '' : 'none'; el.style.filter = '';
  if (!an) return;
  const f = innerHeight / 2 / Math.tan(fov * Math.PI / 360), r = Math.min(innerWidth, innerHeight) * 0.34;
  el.setAttribute('viewBox', `${-innerWidth / 2} ${-innerHeight / 2} ${innerWidth} ${innerHeight}`);
  el.innerHTML = art === 'scharf' ? scharf(f, r) : art === 'g28' ? g28(f, r) : art === 'mg5' ? zo4x30(f, r) : art === 'fernglas' ? fernglasRand() + fernglas(f, r) : art === 'panzerfaust' ? pzf(f, WAFFEN[art].rakete.tempo, r) : rpg(f, WAFFEN[art].rakete.tempo, r);
}
// 12.12. zwei überlappende Okularkreise, außen schwarz, weicher Rand (ohne Bögen im Überlappungsfeld)
function fernglasRand() {
  const R = Math.min(innerWidth, innerHeight) * 0.4, d = R * 0.62, W = innerWidth, H = innerHeight;
  const loch = x => `<circle cx="${x}" cy="0" r="${R}" fill="#000" stroke="none" filter="url(#fg-weich)"/>`;   // Filter vor der Maske: so wird der Rand weich
  return `<defs><filter id="fg-weich" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${(R * 0.035).toFixed(1)}"/></filter>`
    + `<mask id="fg-loch" maskUnits="userSpaceOnUse" x="${-W}" y="${-H}" width="${2 * W}" height="${2 * H}"><rect x="${-W}" y="${-H}" width="${2 * W}" height="${2 * H}" fill="#fff" stroke="none"/>${loch(-d)}${loch(d)}</mask></defs>`
    + `<rect x="${-W}" y="${-H}" width="${2 * W}" height="${2 * H}" fill="#000" stroke="none" mask="url(#fg-loch)"/>`;
}

const z = n => n.toFixed(1);
const unter = (f, tempo, d) => f * abfall(d, tempo) / d;   // Pixel unter der Bildmitte
const linie = (...p) => `M${p.map(([x, y]) => `${z(x)} ${z(y)}`).join('L')}`;
const text = (x, y, t, g, anker = 'middle') => `<text x="${z(x)}" y="${z(y)}" font-size="${z(g)}" text-anchor="${anker}">${t}</text>`;

// Teile der Platten als Gruppen (class m-…): Brandl lässt beim Erklären den Teil aufleuchten, über den er gerade spricht (client/pzaui.mjs)
const gruppe = (name, pfad, texte = '', extra = '') => `<g class="m-${name}"><path d="${pfad}"${extra}/>${texte}</g>`;
function pzf(f, tempo, r) {
  const vor = f * 2.8 / tempo, abst = unter(f, tempo, 200) - unter(f, tempo, 100);   // Vorhalt je 10 km/h (m/s ÷ Fluggeschwindigkeit); Abstand der Reihen
  const g = Math.min(r * 0.06, abst * 0.85), k = Math.min(r * 0.025, abst * 0.3, vor * 0.3);   // 18.12. schnellere Rakete (220 m/s): Reihen enger, Kreuze und Zahlen kleiner
  let kreuze = '', vorhalt = '', panzer = '', zahlen = text(r * 0.72, g * 0.35, '∞', g * 1.3);
  for (const m of [100, 200, 300, 400]) {
    const y = unter(f, tempo, m), b = f * 3.6 / m;   // Panzer von vorn (3,6 m) in dieser Entfernung
    for (const s of [-2, -1, 0, 1, 2]) { const kr = linie([s * vor - k, y], [s * vor + k, y]) + linie([s * vor, y - k], [s * vor, y + k]); if (s) vorhalt += kr; else kreuze += kr; }
    panzer += linie([-0.5 * b, y + 0.2 * b], [-0.5 * b, y - 0.05 * b], [-0.21 * b, y - 0.05 * b], [-0.21 * b, y - 0.2 * b], [0.21 * b, y - 0.2 * b], [0.21 * b, y - 0.05 * b], [0.5 * b, y - 0.05 * b], [0.5 * b, y + 0.2 * b]);
    zahlen += text(r * 0.72, y + g * 0.35, m, g);
  }
  const oben = -r * 0.22, p = r * 0.04;
  let pfeile = '', spitzen = '';
  for (const s of [-1, 1]) { pfeile += linie([s * r, oben], [s * r * 0.6, oben]); spitzen += `<path class="voll" d="${linie([s * r * 0.55, oben], [s * (r * 0.55 + p), oben - p / 3], [s * (r * 0.55 + p), oben + p / 3])}Z"/>`; }
  return `<g class="m-mitte"><circle cx="0" cy="0" r="${z(r * 0.018)}"/></g>` + gruppe('kreuze', kreuze) + gruppe('vorhalt', vorhalt) + gruppe('panzer', panzer)
    + `<g class="m-zahlen">${zahlen}</g>` + gruppe('pfeile', pfeile, spitzen);
}

function rpg(f, tempo, r) {
  const g = r * 0.055, mil = f * 0.01, k = r * 0.03, spalt = r * 0.008;   // Vorhaltraster: 10 Strich (1 %) je Spalte
  let kreuze = linie([-k, 0], [k, 0]) + linie([0, -k], [0, k]), vorhalt = '', zahlen = '', vzahlen = '', kurveD = '', kt = '';
  const ys = [200, 300, 400].map(m => unter(f, tempo, m)), oben = ys[0], unten = ys[2];
  const gz = Math.min(g, (ys[1] - ys[0]) * 0.95);   // 18.12. Zahlen nicht größer als der Abstand der Marken (sonst überlappen 2/3/4)
  for (const s of [-1, 1]) {
    for (const [i, y] of ys.entries()) { kreuze += linie([s * spalt, y], [s * 5 * mil, y]); if (s < 0) zahlen += text(-5 * mil - g * 0.7, y + gz * 0.35, i + 2, gz); }
    for (let n = 1; n <= 5; n++) { vorhalt += linie([s * n * mil, oben], [s * n * mil, unten]); vzahlen += text(s * n * mil, unten + g * 1.1, n, g * 0.85); }
    kreuze += linie([s * spalt, oben], [s * spalt, unten + r * 0.18]);
  }
  // Entfernungsschätzer: Fahrzeug von 2,7 m Höhe zwischen Grundlinie und Kurve einpassen
  const basis = (oben + unten) / 2 + r * 0.08, x0 = 5 * mil + g * 1.2, br = r * 0.42, kurve = [];
  for (let h = 2; h <= 10; h++) {
    const x = x0 + br * (h - 2) / 8, y = basis - f * 2.7 / (h * 100);
    kurve.push([x, y]); kurveD += linie([x, y], [x, y - r * (h % 2 ? 0.012 : 0.025)]);
    if (!(h % 2)) kt += text(x, y - r * 0.04, h, g * 0.85);
  }
  kurveD += linie(...kurve) + linie([x0, basis], [x0 + br, basis]);
  kt += text(x0 + g, basis + g * 1.1, '2,7', g * 0.85);
  return gruppe('kreuze', kreuze) + gruppe('vorhalt', vorhalt, vzahlen) + `<g class="m-zahlen">${zahlen}</g>` + gruppe('kurve', kurveD, kt);
}

// 12.12. Fernglas (7-fach, Strichplatte in Strich = mrad): waagrechte Skala ±40 Strich, Striche je 5, Zahlen je 10; senkrechte Skala darunter bis 20 Strich
export const FERNGLAS_VERGR = 7;
function fernglas(f, r) {
  const m = f / 1000, g = Math.max(10, r * 0.05);
  let d = '', t = '';
  for (let i = -40; i <= 40; i += 5) { const x = i * m, h = i % 10 ? r * 0.02 : r * 0.04; d += linie([x, 0], [x, -h]); if (i && !(i % 10)) t += text(x, -h - g * 0.4, Math.abs(i), g * 0.8); }
  d += linie([-40 * m, 0], [40 * m, 0]);
  for (let i = 5; i <= 20; i += 5) { const y = i * m; d += linie([0, y], [i % 10 ? r * 0.02 : r * 0.04, y]); if (!(i % 10)) t += text(r * 0.05, y + g * 0.3, i, g * 0.8, 'start'); }
  d += linie([0, 0], [0, 20 * m]);
  return gruppe('skala', d, t, ' stroke-width="1.2"');
}

// Standbild einer Platte für Brandls Fenster: art 'panzerfaust' | 'rpg7' | 'fernglas', px Kantenlänge; f wie im Spiel bei dieser Vergrößerung (Bildhöhe = px)
export function visierBild(art, px, fovNormal = FOV_NORMAL) {
  const vergr = art === 'fernglas' ? FERNGLAS_VERGR : ZIEL_VERGROESSERUNG[art] ?? 3, fov = Math.atan(Math.tan(fovNormal * Math.PI / 360) / vergr) * 360 / Math.PI;
  const f = px / 2 / Math.tan(fov * Math.PI / 360), r = px * 0.46;
  const inhalt = art === 'fernglas' ? fernglas(f, r) : art === 'panzerfaust' ? pzf(f, WAFFEN[art].rakete.tempo, r) : rpg(f, WAFFEN[art].rakete.tempo, r);
  return `<svg class="visierbild" viewBox="${-px / 2} ${-px / 2} ${px} ${px}" width="${px}" height="${px}"><circle class="rund" cx="0" cy="0" r="${z(px * 0.49)}"/>${inhalt}</svg>`;
}

// 3b Strichplatte des Scharfschützengewehrs (Fleckschuss 100 m): Fadenkreuz mit dicken Balken außen, auf der Waagrechten Striche je 1 mrad (Strich;
// 1 Strich = 10 cm auf 100 m) zum Vorhalten bei Wind, darunter Haltemarken 200/300/400 m (G22, seit 0.99.177 bis 400 m) aus dem Geschossfall (gemeinsam/ballistik.mjs kugelFall)
export const SCHARF_MARKEN = [200, 300, 400];
function scharf(f, r) {
  const m = f / 1000, g = Math.max(9, r * 0.035), innen = r * 0.5, dick = Math.max(2.5, r * 0.012);
  let d = linie([-innen, 0], [innen, 0]) + linie([0, -innen], [0, innen]), t = '', balken = '';
  for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) balken += linie([x * innen, y * innen], [x * r, y * r]);
  // 12.12. Zoomstufen ×3/×6/×12: bei schwacher Vergrößerung liegen die mrad-Striche eng – Zahlen nur alle 5/10/20 mrad, feine Striche erst ab 3 px Abstand
  const zahl = [5, 10, 20].find(k => k * m >= g * 2.4) ?? 20, fein = m >= 3;
  for (let i = 1; i * m < innen * 0.9; i++) { if (!fein && i % 5) continue; const h = i % 5 ? 2.5 : 5; for (const s of [-1, 1]) d += linie([s * i * m, -h], [s * i * m, h]); if (i % zahl === 0) t += text(i * m, -h - 3, i, g * 0.8) + text(-i * m, -h - 3, i, g * 0.8); }
  // Haltemarken liegen bei 8-fach nur wenige Pixel unter der Mitte: kurze Striche rechts am senkrechten Faden, die Zahlen mit Führungslinie schräg darunter
  const lx = Math.max(34, r * 0.16);
  SCHARF_MARKEN.forEach((e, i) => {
    const y = f * kugelFall('scharf', e) / e, b = 4 + i * 2, yl = Math.max(y, (i + 1.6) * g);
    d += linie([0, y], [b, y]) + linie([b + 2, y], [lx - 3, yl]); t += text(lx, yl + g * 0.3, e + ' m', Math.max(10, g * 0.8), 'start');
  });
  return `<path d="${d}" stroke-width="1"/><path d="${balken}" stroke-width="${z(dick)}"/>${t}`;
}

// 25.12. Strichplatte des G28 (erste Bildebene, wächst mit ×3/×8/×20): offene Mitte mit Punkt, feiner Faden mit Teilung je 1 Strich (halbe ab genug Platz) auf beiden
// Achsen, dicke Balken links, rechts und unten; rechts am senkrechten Faden Haltemarken 200/300/350 m aus dem Geschossfall (Fleckschuss 100 m)
export const G28_MARKEN = [200, 300, 350];
function g28(f, r) {
  const m = f / 1000, g = Math.max(9, r * 0.033), innen = r * 0.62, dick = Math.max(3, r * 0.018), luecke = Math.max(5, 0.5 * m), lx = Math.max(38, r * 0.2);
  let d = linie([-innen, 0], [-luecke, 0]) + linie([luecke, 0], [innen, 0]) + linie([0, luecke], [0, innen]) + linie([0, -innen], [0, -luecke]), t = '', balken = '';
  for (const [x, y] of [[-1, 0], [1, 0], [0, 1]]) balken += linie([x * innen, y * innen], [x * r, y * r]);
  const zahl = [2, 5, 10, 20].find(k => k * m >= g * 2.6) ?? 20, schritt = m >= 12 ? 0.5 : m >= 3 ? 1 : 5;
  for (let i = schritt; i * m < innen * 0.94; i += schritt) { if (i * m < luecke) continue; const h = i % 5 === 0 ? 6 : i % 1 ? 1.8 : 3.4; for (const s of [-1, 1]) d += linie([s * i * m, -h], [s * i * m, h]); d += linie([-h, i * m], [h, i * m]); if (i % zahl === 0) t += text(i * m, -h - 4, i, g * 0.8) + text(-i * m, -h - 4, i, g * 0.8); }
  G28_MARKEN.forEach((e, i) => { const y = f * kugelFall('g28', e) / e, yl = Math.max(y, (i + 1.6) * g); d += linie([0, y], [9, y]) + linie([11, y], [lx - 3, yl]); t += text(lx, yl + g * 0.3, e + ' m', Math.max(10, g * 0.8), 'start'); });
  return `<path d="${d}" stroke-width="1"/><path d="${balken}" stroke-width="${z(dick)}"/><circle cx="0" cy="0" r="${z(Math.max(1.3, 0.06 * m))}" fill="#ff2a14" stroke="none"/>${t}`;
}

// 22.12. Gregor: „Visier Zieloptik 4x30i RD – wenn du kein Bild findest, entwirf eine ähnlich wie beim Scharfschützengewehr“. Nach der Beschreibung des
// Bundeswehr-Absehens (Hensoldt ZO 4x30i, Sehfeld 8°): dicke Balken links, rechts und unten, feine Fäden nach innen, oben offen; in der Mitte ein dicker Kreis
// (Nahkampf, 12 Strich), darin der beleuchtete rote Punkt; am Faden unter dem Kreis Haltemarken je 2 Strich. Fleckschuss 100 m, für das MG reicht das bis 180 m.
export const ZO_KREIS = 6;   // Strich (mrad) Halbmesser
function zo4x30(f, r) {
  const m = f / 1000, innen = r * 0.55, dick = Math.max(3, r * 0.016), kr = ZO_KREIS * m;
  let d = linie([-innen, 0], [-kr, 0]) + linie([kr, 0], [innen, 0]) + linie([0, kr], [0, innen]), balken = '';
  for (const [x, y] of [[-1, 0], [1, 0], [0, 1]]) balken += linie([x * innen, y * innen], [x * r, y * r]);
  for (let i = 2; i * m < innen * 0.9; i += 2) { const b = i % 4 ? 3 : 6; d += linie([-b, kr + i * m], [b, kr + i * m]); }
  const kreis = `<circle cx="0" cy="0" r="${z(kr)}" stroke-width="${z(Math.max(2, dick * 0.7))}"/>`;
  const punkt = `<circle cx="0" cy="0" r="${z(Math.max(1.6, 0.5 * m))}" fill="#ff2a14" stroke="none" style="filter: drop-shadow(0 0 3px #ff4020)"/>`;
  return `<path d="${d}" stroke-width="1.1"/><path d="${balken}" stroke-width="${z(dick)}"/>${kreis}${punkt}`;
}
