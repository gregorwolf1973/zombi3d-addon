// 25.12.2026 Gregor: „in die Zäune und Betonwände möchte ich mit einer Grapi, Granate, PZF usw. ein Loch machen können, damit ich durch kann“ –
// aufgesprengte Zaunstücke (gemeinsam/zaeune.mjs LOCH): an beiden Enden stehen gezackte Reste, dazwischen eine Lücke von gut 1,5 m, am Boden liegen Trümmer.
// Hier die gemeinsame Form (saum, spalten, trumm, rute) und Latten, Stabmatten, Jägerzaun, Bauzaun, Maschendraht; Betonplatten und Bleche: client/krimzaun.mjs lochKrim.
// Mauern und Hecken bleiben beim Haufen wie umgeworfen (client/mauern.mjs, client/zaeune.mjs).
export const zz = (k, q) => { const s = Math.sin(k * 12.9898 + q * 78.233) * 43758.5453; return s - Math.floor(s); };

// Höhe des Rests je Spalte: { t0, t1, a, b } (a/b = Höhe links/rechts der Spalte). offen: [links, rechts] Nachbar fehlt auch → dort nur ein Stumpf.
// stufen: je Spalte eine eigene, gerade Höhe (Latten); sohle: [von, bis] m, was in der Mitte noch stehen bleibt
export function saum(l, H, k, { breite = 0.14, sohle = [0.04, 0.2], stufen = false, offen = [false, false], rest = 0.42 } = {}) {
  const n = Math.max(4, Math.round(l / breite)), R = [0, 1].map(e => Math.min(l * 0.3, rest * (0.7 + 0.6 * zz(k, 5 + e)))), h = i => {
    const t = l * i / n, e = t < l / 2 ? 0 : 1, u = e ? l - t : t, f = 1 - u / R[e], s = sohle[0] + (sohle[1] - sohle[0]) * zz(k, 20 + i);
    if (f <= 0) return s; if (offen[e]) return s + (sohle[1] * 1.6) * f * zz(k, 60 + i);
    return Math.max(s, Math.min(H, H * (0.22 + 0.95 * Math.pow(f, 0.75)) * (0.8 + 0.4 * zz(k, 90 + i)) + (f > 0.75 ? H * 0.3 : 0)));
  };
  return Array.from({ length: n }, (_, i) => { const a = h(i), b = h(i + 1), m = Math.max(sohle[0], (a + b) / 2 * (0.75 + 0.5 * zz(k, 120 + i))), g = Math.min(H, m); return { t0: l * i / n, t1: l * (i + 1) / n, a: stufen ? g : a, b: stufen ? g : b }; });
}
// Reste als Fläche(n): P(t, q, h) → Welt; uv(t, h) → Bildpunkt; quer: Lagen (m); licht: Helligkeit oder [r, g, b]
export function spalten(bau, P, S, uv, { quer = [0], unten = -0.05, licht = 1 } = {}) {
  for (const q of quer) for (const s of S) if (Math.max(s.a, s.b) > unten + 0.02) bau.viereck([P(s.t0, q, unten), P(s.t1, q, unten), P(s.t1, q, s.b), P(s.t0, q, s.a)], [uv(s.t0, unten), uv(s.t1, unten), uv(s.t1, s.b), uv(s.t0, s.a)], [licht, licht, licht, licht]);
}
// Brocken, Latte oder Blech am Boden: gedrehter Quader b × h × t um (x, z), liegt auf dem Gelände (Ecken einzeln, damit am Hang nichts schwebt), Stirnflächen etwas schräg
export function trumm(bau, boden, x, z, [b, h, t], saat, uv, licht = [1, 1, 1], kippt = 0.25) {
  const w = zz(saat, 1) * 6.283, c = Math.cos(w), s = Math.sin(w), kante = (zz(saat, 2) - 0.5) * kippt * b, ecke = (i, j, o) => { const ex = i * b / 2 * (0.8 + 0.4 * zz(saat, 3 + i + 2 * j + (o ? 9 : 0))), ez = j * t / 2 * (0.8 + 0.4 * zz(saat, 30 + i + 2 * j + (o ? 9 : 0))), px = x + c * ex + s * ez, pz = z - s * ex + c * ez; return [px, boden(px, pz) + (o ? h * (0.75 + 0.5 * zz(saat, 50 + i + 2 * j)) + Math.max(0, i * kante) : -0.05), pz]; };
  const E = [[-1, -1], [1, -1], [1, 1], [-1, 1]], u = [ecke(-1, -1, 0), ecke(1, -1, 0), ecke(1, 1, 0), ecke(-1, 1, 0)], o = [ecke(-1, -1, 1), ecke(1, -1, 1), ecke(1, 1, 1), ecke(-1, 1, 1)], L = f => Array(4).fill(licht.map(v => v * f));
  bau.viereck([o[3], o[2], o[1], o[0]], uv, L(1)); for (let i = 0; i < E.length; i++) { const j = (i + 1) % 4; bau.viereck([u[j], u[i], o[i], o[j]], uv, L(i % 2 ? 0.72 : 0.85)); }
}
// dünner Stab von p nach q: zwei gekreuzte Streifen (Werkstoff beidseitig)
export function rute(bau, p, q, dick, uv, licht = [1, 1, 1]) {
  for (const [dx, dy, dz] of [[0, dick, 0], [dick, 0, dick]]) bau.viereck([[p[0] - dx, p[1] - dy, p[2] - dz], [q[0] - dx, q[1] - dy, q[2] - dz], [q[0] + dx, q[1] + dy, q[2] + dz], [p[0] + dx, p[1] + dy, p[2] + dz]], uv, Array(4).fill(licht));
}
// ist das Nachbarstück am Ende (x, z) auch aufgesprengt?
export function offeneEnden(zaeune, k) {
  const s = zaeune.seg[k]; return [[s.x0, s.z0], [s.x1, s.z1]].map(([x, z]) => (zaeune.bei(x, z) ?? []).some(o => { const q = zaeune.seg[o]; return o !== k && zaeune.weg[o] === 2 && q.sub === s.sub && Math.min(Math.hypot(q.x0 - x, q.z0 - z), Math.hypot(q.x1 - x, q.z1 - z)) < 0.15; }));
}
// wo rund um das Stück etwas liegt: n Stellen, beidseits bis `weit` m, dichter an der Lücke
export function streuen(s, k, n, weit) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l;
  return Array.from({ length: n }, (_, i) => { const t = l * (0.12 + 0.76 * zz(k, 200 + i)), q = (zz(k, 240 + i) < 0.5 ? -1 : 1) * weit * (0.08 + 0.92 * zz(k, 280 + i) ** 1.7); return [s.x0 + ux * t - uz * q, s.z0 + uz * t + ux * q, k * 31 + i]; });
}

// Holz- und Metallzäune des normalen Bestands. B: { blatt: Netz des Zaunbilds, holz, hell }, art: 'latten' | 'matte' | 'maschen', P0: m je Bildbreite
const VOLL = [[0, 0], [1, 0], [1, 1], [0, 1]];
export function lochZaun(B, s, k, y0, y1, boden, { art, P0 = 1, offen }) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, H = s.h, holz = art === 'latten' || art === 'jaeger', beule = t => (art === 'latten' ? 0 : Math.sin(Math.min(t, l - t) / l * Math.PI) * 0.35 * (zz(k, 4) < 0.5 ? 1 : -1));   // Matten und Geflecht sind zur Lücke hin ausgebeult
  const P = (t, q, h) => { const b = q + beule(t) * Math.min(1, h / H); return [s.x0 + ux * t - uz * b, y0 + (y1 - y0) * t / l + h, s.z0 + uz * t + ux * b]; }, S = saum(l, H, k, { breite: art === 'latten' ? 1 / 6 : 0.12, stufen: art === 'latten', sohle: holz ? [0.03, 0.26] : [0.02, 0.08], offen, rest: 0.45 });
  const u0 = art === 'latten' ? zz(k, 8) : 0, uv = art === 'maschen' ? (t, h) => [t, h] : (t, h) => [u0 + t / P0, Math.max(0, h) / H];
  spalten(B.blatt, P, S, uv, { quer: art === 'latten' ? [-0.018, 0.018] : [0] });
  const stange = holz ? B.holz : B.hell, f = holz ? [0.8, 0.8, 0.8] : [0.6, 0.6, 0.6], dick = holz ? 0.045 : 0.025;
  for (const [e, t] of [[0, 0.02], [1, l - 0.02]]) {   // Pfosten stehen noch, einer lehnt; Riegel und Spanndrähte enden abgerissen
    const w = (zz(k, 11 + e) - 0.5) * 0.3, a = P(t, 0, -0.1), b = P(t, w, offen[e] ? H * 0.45 : H + 0.05); for (const v of [0, 1]) rute(stange, a, b, dick * (v ? 0.7 : 1), VOLL, f);
    if (!offen[e]) for (const h of [0.3, 0.75]) { const L = (0.3 + 0.35 * zz(k, 14 + e + h * 10)) * (e ? -1 : 1); rute(stange, P(t, -0.05, H * h), P(t + L, -0.05 + w, H * h - 0.12 * zz(k, 17 + e)), holz ? 0.03 : 0.008, VOLL, f); }
  }
  for (const [x, z, n] of streuen(s, k, art === 'latten' ? 7 : 3, 1.3)) { if (holz) trumm(B.holz, boden, x, z, [0.35 + 0.6 * zz(n, 70), 0.02 + 0.03 * zz(n, 71), 0.09], n, [[0, 0], [0, 1.4], [1, 1.4], [1, 0]], [0.85, 0.85, 0.85].map(v => v * (0.7 + 0.5 * zz(n, 72))), 0.12); else { const y = boden(x, z), w = zz(n, 73) * 6.283, r = 0.25 + 0.3 * zz(n, 74); rute(stange, [x - Math.cos(w) * r, boden(x - Math.cos(w) * r, z - Math.sin(w) * r) + 0.02, z - Math.sin(w) * r], [x + Math.cos(w) * r, y + 0.03 + 0.12 * zz(n, 75), z + Math.sin(w) * r], 0.012, VOLL, f); } }
}
