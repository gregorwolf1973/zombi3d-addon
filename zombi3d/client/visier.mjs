// 11.12. Zielfernrohre der Panzerfaust (nach dem Foto Zfpzf44) und der RPG-7 (nach dem Schema PGO-7). Alle Marken sind aus der Flugbahn gerechnet
// (gemeinsam/ballistik.mjs): Marke der Entfernung aufs Ziel legen, dann trifft das Geschoss dort. Maße in Bildpixeln aus dem Sichtfeld.
import { abfall } from '../gemeinsam/ballistik.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';

export const VISIER_ARTEN = ['panzerfaust', 'rpg7'];
const NS = 'http://www.w3.org/2000/svg';
let el = null, stand = '';

export function visierZeigen(art, fov) {
  const an = VISIER_ARTEN.includes(art), neu = an ? `${art} ${fov.toFixed(1)} ${innerWidth} ${innerHeight}` : '';
  if (neu === stand) return;
  stand = neu;
  if (!el) { el = document.createElementNS(NS, 'svg'); el.id = 'visier'; document.body.appendChild(el); }
  el.style.display = an ? '' : 'none';
  if (!an) return;
  const f = innerHeight / 2 / Math.tan(fov * Math.PI / 360), tempo = WAFFEN[art].rakete.tempo, r = Math.min(innerWidth, innerHeight) * 0.34;
  el.setAttribute('viewBox', `${-innerWidth / 2} ${-innerHeight / 2} ${innerWidth} ${innerHeight}`);
  el.innerHTML = art === 'panzerfaust' ? pzf(f, tempo, r) : rpg(f, tempo, r);
}

const z = n => n.toFixed(1);
const unter = (f, tempo, d) => f * abfall(d, tempo) / d;   // Pixel unter der Bildmitte
const linie = (...p) => `M${p.map(([x, y]) => `${z(x)} ${z(y)}`).join('L')}`;
const text = (x, y, t, g, anker = 'middle') => `<text x="${z(x)}" y="${z(y)}" font-size="${z(g)}" text-anchor="${anker}">${t}</text>`;

function pzf(f, tempo, r) {
  const g = r * 0.06, k = r * 0.025, vor = f * 2.8 / tempo;   // Vorhalt je 10 km/h (m/s ÷ Fluggeschwindigkeit)
  let d = '', t = text(r * 0.72, g * 0.35, '∞', g * 1.3);
  for (const m of [100, 200, 300, 400]) {
    const y = unter(f, tempo, m), b = f * 3.6 / m;   // Panzer von vorn (3,6 m) in dieser Entfernung
    for (const s of [-2, -1, 0, 1, 2]) d += linie([s * vor - k, y], [s * vor + k, y]) + linie([s * vor, y - k], [s * vor, y + k]);
    d += linie([-0.5 * b, y + 0.2 * b], [-0.5 * b, y - 0.05 * b], [-0.21 * b, y - 0.05 * b], [-0.21 * b, y - 0.2 * b], [0.21 * b, y - 0.2 * b], [0.21 * b, y - 0.05 * b], [0.5 * b, y - 0.05 * b], [0.5 * b, y + 0.2 * b]);
    t += text(r * 0.72, y + g * 0.35, m, g);
  }
  const oben = -r * 0.22, p = r * 0.04;
  for (const s of [-1, 1]) { d += linie([s * r, oben], [s * r * 0.6, oben]); t += `<path class="voll" d="${linie([s * r * 0.55, oben], [s * (r * 0.55 + p), oben - p / 3], [s * (r * 0.55 + p), oben + p / 3])}Z"/>`; }
  return `<circle cx="0" cy="0" r="${z(r * 0.018)}"/><path d="${d}"/>${t}`;
}

function rpg(f, tempo, r) {
  const g = r * 0.055, mil = f * 0.01, k = r * 0.03, spalt = r * 0.008;   // Vorhaltraster: 10 Strich (1 %) je Spalte
  let d = linie([-k, 0], [k, 0]) + linie([0, -k], [0, k]), t = '';
  const ys = [200, 300, 400].map(m => unter(f, tempo, m)), oben = ys[0], unten = ys[2];
  for (const s of [-1, 1]) {
    for (const [i, y] of ys.entries()) { d += linie([s * spalt, y], [s * 5 * mil, y]); if (s < 0) t += text(-5 * mil - g * 0.7, y + g * 0.35, i + 2, g); }
    for (let n = 1; n <= 5; n++) { d += linie([s * n * mil, oben], [s * n * mil, unten]); t += text(s * n * mil, unten + g * 1.1, n, g * 0.85); }
    d += linie([s * spalt, oben], [s * spalt, unten + r * 0.18]);
  }
  // Entfernungsschätzer: Fahrzeug von 2,7 m Höhe zwischen Grundlinie und Kurve einpassen
  const basis = (oben + unten) / 2 + r * 0.08, x0 = 5 * mil + g * 1.2, br = r * 0.42, kurve = [];
  for (let h = 2; h <= 10; h++) {
    const x = x0 + br * (h - 2) / 8, y = basis - f * 2.7 / (h * 100);
    kurve.push([x, y]); d += linie([x, y], [x, y - r * (h % 2 ? 0.012 : 0.025)]);
    if (!(h % 2)) t += text(x, y - r * 0.04, h, g * 0.85);
  }
  d += linie(...kurve) + linie([x0, basis], [x0 + br, basis]);
  t += text(x0 + g, basis + g * 1.1, '2,7', g * 0.85);
  return `<path d="${d}"/>${t}`;
}
