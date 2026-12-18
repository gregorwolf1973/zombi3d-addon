// 17.12. Gregor: „die Mauern bitte verbessern“ – Gartenmauern (gemeinsam/zaeune.mjs art 2) waren glatte Kästen mit aufgemalten Steinen, papierdünner Oberseite und offener Fuge am Knick.
// Jetzt je Mauer (zusammenhängende Stücke) eine Art: Naturstein mit einzeln vorstehenden Steinen, Klinker oder Putz mit Sockel; dazu dicke Abdeckplatten mit Überstand, an Knicken
// auf Gehrung, Pfeiler an freien Enden hoher Mauern. Oberflächen aus dem Trümmerblatt (client/truemmerformen.mjs), also kein weiteres Bild.
import { ZA_MAUER, HALB } from '../gemeinsam/zaeune.mjs';
import { FELD, feldUV, zz } from './truemmerformen.mjs';

export const STEIN = 0, KLINKER = 1, PUTZ = 2, PLATTE = 0.055, UEBERSTAND = 0.045;
const TIEF = 0.35, B = HALB[ZA_MAUER], PUTZTON = [[1.12, 1.06, 0.94], [1.1, 1.1, 1.08], [1.12, 0.98, 0.78]], STEINTON = [[1.12, 1.04, 0.9], [0.98, 0.98, 1], [1.1, 0.95, 0.76]];

// Nachbarn bestimmen: je Stück { kette, enden: [{ q: [x, z] (Querrichtung auf Gehrung), frei }] × 2 }
export function mauernOrdnen(seg) {
  const l = seg.map((s, k) => [s, k]).filter(([s]) => s.art === ZA_MAUER), je = new Map(), ort = (x, z) => Math.round(x * 5) + ',' + Math.round(z * 5), aus = new Map();
  for (const e of l) for (const [x, z] of [[e[0].x0, e[0].z0], [e[0].x1, e[0].z1]]) { const o = ort(x, z); (je.get(o) ?? je.set(o, []).get(o)).push(e); }
  const quer = s => { const d = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) || 1; return [-(s.z1 - s.z0) / d, (s.x1 - s.x0) / d]; };
  for (const [s, k] of l) aus.set(k, { kette: k, enden: [[s.x0, s.z0], [s.x1, s.z1]].map(([x, z]) => {
    const n = quer(s), nb = je.get(ort(x, z)).filter(e => e[0] !== s); if (nb.length !== 1) return { q: n, frei: !nb.length, nb };
    let m = quer(nb[0][0]); const c = n[0] * m[0] + n[1] * m[1], dreht = ort(nb[0][0].x0, nb[0][0].z0) === ort(x, z) === (ort(s.x0, s.z0) === ort(x, z)); if (dreht) m = m.map(v => -v);
    const g = [n[0] + m[0], n[1] + m[1]], L = Math.hypot(...g); if (L < 0.9 || Math.abs(c) < 0.2) return { q: n, frei: false, nb };   // fast rechter oder spitzer Winkel: Stücke stoßen stumpf aneinander
    const f = 1 / Math.max(0.5, (g[0] * n[0] + g[1] * n[1]) / L); return { q: [g[0] / L * f, g[1] / L * f], frei: false, nb };
  }) });
  for (let neu = true; neu;) { neu = false; for (const m of aus.values()) for (const e of m.enden) for (const [, j] of e.nb) if (aus.get(j).kette < m.kette) { m.kette = aus.get(j).kette; neu = true; } }
  for (const m of aus.values()) { const z = zz(m.kette, 5); m.art = z < 0.5 ? STEIN : z < 0.72 ? KLINKER : PUTZ; }
  return aus;
}

// Viereck, Vorderseite zeigt nach `nach`; ton je Ecke [r, g, b]
function flaeche(bau, e, uv, ton, nach) {
  const a = e[0], b = e[1], c = e[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (n[0] * nach[0] + n[1] * nach[1] + n[2] * nach[2] < 0) bau.viereck([e[0], e[3], e[2], e[1]], [uv[0], uv[3], uv[2], uv[1]], [ton[0], ton[3], ton[2], ton[1]]); else bau.viereck(e, uv, ton);
}
const mal = (t, f) => t.map(v => v * f), dunkel = (h, H) => Math.min(1, 0.5 + Math.max(0, h) * 1.5) * (h > H - 0.1 ? 0.8 : 1);   // unten feucht, oben im Schatten der Deckplatte

// Wandfläche mit P(u, h, d) → Ort (u 0…L, h Höhe, d nach außen): Grundfläche in Feldern zu m Metern, jedes zweite gespiegelt (nahtlos)
function grund(bau, P, L, h0, h1, d, feld, m, ton, nach, H) {
  const nu = Math.max(1, Math.round(L / m)), nh = Math.max(1, Math.ceil((h1 - h0) / m));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nh; j++) {
    const ua = L * i / nu, ub = L * (i + 1) / nu, ya = h0 + j * m, yb = Math.min(h1, ya + m), v = (yb - ya) / m, f = (a, b) => feldUV(feld, i % 2 ? 1 - a : a, j % 2 ? 1 - b : b);
    flaeche(bau, [P(ua, ya, d), P(ub, ya, d), P(ub, yb, d), P(ua, yb, d)], [f(0, 0), f(1, 0), f(1, v), f(0, v)], [ya, ya, yb, yb].map(h => mal(ton, dunkel(h, H))), nach);
  }
}
// Natursteine: Lagen verschiedener Höhe (je Mauer gleich), Steine verschiedener Breite, vorn gewölbt mit schrägen Kanten
function steine(bau, P, L, H, d, kette, saat, grundton, nach, seite) {
  let y = -TIEF + 0.05; for (let lage = 0; y < H - 0.02; lage++) {
    let hoch = 0.14 + 0.1 * zz(kette, 20 + lage); if (H - y - hoch < 0.09) hoch = H - y; const yb = Math.min(H, y + hoch);
    let u = 0; for (let i = 0; u < L - 0.01; i++) {
      const z = q => zz(saat * 3.7 + lage * 41 + i * 7, q + seite * 50); let b = 0.2 + 0.32 * z(1); if (L - u - b < 0.16) b = L - u;
      const F = 0.007, ua = u + F, ub = u + b - F, ha = y + F, hb = yb - F, vor = d + 0.018 + 0.028 * z(2), k = () => 0.012 + 0.014 * z(3), j = q => (z(q) - 0.5) * 0.014;
      const hinten = [P(ua, ha, d - 0.01), P(ub, ha, d - 0.01), P(ub, hb, d - 0.01), P(ua, hb, d - 0.01)], vorn = [P(ua + k() + j(4), ha + k() + j(5), vor + j(6)), P(ub - k() + j(7), ha + k() + j(8), vor + j(9)), P(ub - k() + j(10), hb - k() + j(11), vor + j(12)), P(ua + k() + j(13), hb - k() + j(14), vor + j(15))];
      const hell = 0.8 + 0.45 * z(16), ton = [grundton[0] * hell * (0.96 + 0.08 * z(17)), grundton[1] * hell, grundton[2] * hell * (0.94 + 0.12 * z(18))], feld = z(19) < 0.62 ? FELD.beton : FELD.kies, su = 0.4 * z(20), sv = 0.6 * z(21), uv = [[su, sv], [su + 0.58, sv], [su + 0.58, sv + 0.38], [su, sv + 0.38]].map(q => feldUV(feld, q[0], q[1]));
      const farbe = [ha, ha, hb, hb].map(h => mal(ton, dunkel(h, H)));
      flaeche(bau, vorn, uv, farbe, nach);
      for (let a = 0; a < 4; a++) { const c = (a + 1) % 4, r = a === 0 ? 0.6 : a === 2 ? 1.1 : 0.85, m = vorn[a].map((v, q) => v + hinten[c][q]), M = vorn[0].map((v, q) => v + vorn[2][q]); flaeche(bau, [vorn[a], hinten[a], hinten[c], vorn[c]], [uv[a], uv[a], uv[c], uv[c]], [farbe[a], farbe[a], farbe[c], farbe[c]].map(t => mal(t, r)), [m[0] - M[0] + nach[0] * 1e-3, m[1] - M[1], m[2] - M[2] + nach[2] * 1e-3]); }
      u += b;
    }
    y = yb;
  }
}
// Quader im Verlauf der Mauer: u ua…ub, h ha…hb, quer ±d
function platte(bau, P, ua, ub, ha, hb, d, ton, laengs, m = 0.6) {
  const n = [-laengs[1], 0, laengs[0]], z = q => zz(ua * 7.1 + P(ua, 0, 0)[0] * 1.3, q), su = 0.35 * z(1), sv = 0.35 * z(2), U = Math.min(1 - su, (ub - ua) / m), V = Math.min(1 - sv, 2 * d / m), f = (a, b) => feldUV(FELD.beton, su + a, sv + b), t = (f2) => Array(4).fill(mal(ton, f2)), K = Math.min(0.2, (hb - ha) / m);
  flaeche(bau, [P(ua, hb, -d), P(ub, hb, -d), P(ub, hb, d), P(ua, hb, d)], [f(0, 0), f(U, 0), f(U, V), f(0, V)], t(1), [0, 1, 0]);
  flaeche(bau, [P(ua, ha, -d), P(ub, ha, -d), P(ub, ha, d), P(ua, ha, d)], [f(0, 0), f(U, 0), f(U, V), f(0, V)], t(0.4), [0, -1, 0]);
  for (const w of [1, -1]) flaeche(bau, [P(ua, ha, w * d), P(ub, ha, w * d), P(ub, hb, w * d), P(ua, hb, w * d)], [f(0, 0), f(U, 0), f(U, K), f(0, K)], t(0.82), mal(n, w));
  for (const [u, w] of [[ua, -1], [ub, 1]]) flaeche(bau, [P(u, ha, -d), P(u, ha, d), P(u, hb, d), P(u, hb, -d)], [f(0, 0), f(V, 0), f(V, K), f(0, K)], t(0.78), [laengs[0] * w, 0, laengs[1] * w]);
}

// ein Mauerstück s (Nummer k) ins Netz; m aus mauernOrdnen, y0/y1 Boden an den Enden
// weg: Liste umgefallener Stücke (zaeune.weg) – liegt der einzige Nachbar am Boden, ist das Ende offen: gerade abgeschnitten mit Stirnseite statt Gehrung
// (18.12. Gregor „durchsichtige Mauern“: neben einem umgestürzten Stück sah man von der Seite in die hohle Mauer)
export function mauerBauen(bau, s, k, m, y0, y1, liegt = false, weg = null) {
  const L = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) || 1, l = [(s.x1 - s.x0) / L, (s.z1 - s.z0) / L], n = [-l[1], l[0]];
  m = { ...m, enden: m.enden.map(e => (weg && e.nb.length === 1 && weg[e.nb[0][1]] ? { q: n, frei: true, bruch: true, nb: [] } : e)) };
  const [q0, q1] = m.enden.map(e => e.q), H = s.h - PLATTE, T = Math.floor(zz(m.kette, 6) * 3);
  const P = (u, h, d) => { const t = u / L, a = q0[0] + (q1[0] - q0[0]) * t, b = q0[1] + (q1[1] - q0[1]) * t; return [s.x0 + l[0] * u + a * d, y0 + (y1 - y0) * t + h, s.z0 + l[1] * u + b * d]; };
  const ton = m.art === STEIN ? STEINTON[T] : m.art === PUTZ ? PUTZTON[T] : [0.95, 0.9, 0.86], plattenton = mal([1.12, 1.1, 1.05], 0.9 + 0.2 * zz(m.kette, 7));
  if (liegt) {   // umgestürzt: Steine und Plattenstücke auf einem niedrigen Haufen
    for (let i = 0; i < Math.round(L * 9); i++) { const z = q => zz(k * 13 + i, q), u = L * z(1), d = (z(2) - 0.5) * 1.3, hoch = 0.1 * z(3) * (1 - Math.abs(d)), b = 0.1 + 0.14 * z(4); platte(bau, P, Math.min(u, L - b), Math.min(u, L - b) + b, hoch - 0.03, hoch + 0.07 + 0.07 * z(5), 0.06 + 0.06 * z(6), mal(i % 4 ? ton : plattenton, 0.7 + 0.3 * z(7)), l); }
    return;
  }
  const wand = (Q, B1, d, nach, seite) => {
    if (m.art === STEIN) { grund(bau, Q, B1, -TIEF, H, d, FELD.kies, 0.6, [0.62, 0.6, 0.56], nach, H); steine(bau, Q, B1, H, d, m.kette, k, ton, nach, seite); }
    else if (m.art === KLINKER) grund(bau, Q, B1, -0.52, H, d + 0.015, FELD.mauer, 0.52, ton, nach, H);
    else { grund(bau, Q, B1, 0.2, H, d + 0.01, FELD.lack, 1.1, ton, nach, H); grund(bau, Q, B1, -TIEF, 0.22, d + 0.026, FELD.beton, 0.57, [0.74, 0.74, 0.74], nach, H); flaeche(bau, [Q(0, 0.22, d), Q(B1, 0.22, d), Q(B1, 0.22, d + 0.026), Q(0, 0.22, d + 0.026)], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]].map(q => feldUV(FELD.beton, q[0], q[1])), Array(4).fill([0.8, 0.8, 0.8]), [0, 1, 0]); }
  };
  for (const w of [1, -1]) wand((u, h, d) => P(u, h, w * d), L, B, [n[0] * w, 0, n[1] * w], w > 0 ? 0 : 1);
  m.enden.forEach((e, i) => {   // Stirnseiten: freie Enden und stumpfe Stöße
    const w = i ? 1 : -1, ax = i ? s.x1 : s.x0, az = i ? s.z1 : s.z0, y = i ? y1 : y0; if (!e.frei && e.nb.length === 1 && (e.q[0] !== n[0] || e.q[1] !== n[1])) return;
    wand((u, h, d) => [ax + n[0] * (u - B) + l[0] * w * (d - B), y + h, az + n[1] * (u - B) + l[1] * w * (d - B)], 2 * B, B, [l[0] * w, 0, l[1] * w], 2 + i);
    if (e.frei && !e.bruch && s.h > 1.25) {   // Pfeiler: etwas breiter und höher als die Mauer, eigene Deckplatte
      const r = B + 0.07, h1 = s.h + 0.05, Q = (u, h, d) => [ax + l[0] * (u - w * r) + n[0] * d, y + h, az + l[1] * (u - w * r) + n[1] * d], feld = m.art === KLINKER ? FELD.mauer : m.art === PUTZ ? FELD.lack : FELD.beton, t = m.art === KLINKER ? ton : mal(ton, 0.9);
      for (const q of [1, -1]) { grund(bau, (u, h, d) => Q(u - r, h, q * d), 2 * r, -0.52, h1, r, feld, 0.52, t, [n[0] * q, 0, n[1] * q], h1); grund(bau, (u, h, d) => Q(q * d, h, u - r), 2 * r, -0.52, h1, r, feld, 0.52, t, [l[0] * q, 0, l[1] * q], h1); }
      platte(bau, Q, -r - UEBERSTAND, r + UEBERSTAND, h1, h1 + 0.07, r + UEBERSTAND, plattenton, l, 0.75);
    }
  });
  const zahl = Math.max(1, Math.round(L / 0.55)), vor = i => (m.enden[i].frei ? UEBERSTAND : 0);   // Deckplatten: kleine Fugen, jede ein wenig anders hoch und hell
  for (let i = 0; i < zahl; i++) { const z = q => zz(k * 17 + i, 60 + q), a = i ? L * i / zahl + 0.004 : -vor(0), b = i < zahl - 1 ? L * (i + 1) / zahl - 0.004 : L + vor(1), h = H + 0.007 * z(1); platte(bau, P, a, b, h - 0.004, h + PLATTE, B + UEBERSTAND + 0.006 * z(2), mal(plattenton, 0.88 + 0.24 * z(3)), l); }
}
