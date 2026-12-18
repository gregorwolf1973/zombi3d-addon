// 16.12.2026 Gregor: „da sind Tennisplätze nicht dargestellt, Hochzäune usw.“ – Sportplätze von Geretsried nach amtlichem Luftbild und OpenStreetMap (ODbL): Tennisanlage am Isardamm,
// Schulsportplatz, Fußballplatz mit Nebenfeld, Bolzplatz, Dirtpark, Reitplätze. Hier die Lage (Server UND Client gleich): Beläge, Linien und alles, was darauf steht, als Zaunstücke
// (gemeinsam/zaeune.mjs, Unterarten ZS) – Panzer walzen es nieder, Explosionen reißen Löcher. Darstellung: client/sportplaetze.mjs (Boden), client/sportdinge.mjs (Zäune, Netze, Tore …).
import { ZA_ZAUN, ZS } from './zaeune.mjs';
import { kmNummern } from './kaufmarkt.mjs';

const r2 = v => Math.round(v * 100) / 100;
// Achsensystem: O Ursprung, L = Längsachse (Einheitsvektor), W = quer dazu → (l, w) ⇒ [x, z]
const achsen = (O, l) => { const n = Math.hypot(l[0], l[1]), L = [l[0] / n, l[1] / n], W = [L[1], -L[0]]; return { L, W, p: (a, b) => [O[0] + L[0] * a + W[0] * b, O[1] + L[1] * a + W[1] * b] }; };
const rechteck = (A, l0, w0, l1, w1) => [A.p(l0, w0), A.p(l1, w0), A.p(l1, w1), A.p(l0, w1)];
const strich = (A, l0, w0, l1, w1, b) => { const d = Math.hypot(l1 - l0, w1 - w0), dl = (l1 - l0) / d, dw = (w1 - w0) / d, h = b / 2; return [A.p(l0 - dw * h, w0 + dl * h), A.p(l1 - dw * h, w1 + dl * h), A.p(l1 + dw * h, w1 - dl * h), A.p(l0 + dw * h, w0 - dl * h)]; };
const bogen = (A, l, w, r, a0, a1, b, n = 32) => Array.from({ length: n }, (_, i) => { const u = a0 + (a1 - a0) * i / n, v = a0 + (a1 - a0) * (i + 1) / n, P = (q, s) => A.p(l + Math.cos(q) * s, w + Math.sin(q) * s); return [P(u, r - b / 2), P(v, r - b / 2), P(v, r + b / 2), P(u, r + b / 2)]; });
const kreis = (x, z, r, n = 28) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 2 * Math.PI) * r, z + Math.sin(i / n * 2 * Math.PI) * r]);

let FERTIG = null;
function bauen() {
  const boden = [], l = []; let grp = 0;   // boden: { ort, art, flaechen, achse }; l: Zaunstücke [art, h, x0, z0, x1, z1, 0, Unterart, Gruppe]
  const stueck = (sub, h, p, q, g) => l.push([ZA_ZAUN, h, r2(p[0]), r2(p[1]), r2(q[0]), r2(q[1]), 0, sub, g]);
  // Zaunzug entlang der Punkte; tore: Stellen, an denen `frei` m offen bleiben (mit offen stehendem Torflügel)
  const zug = (sub, h, punkte, { zu = false, tore = [], frei = 3, fluegel = true } = {}) => {
    const P = zu ? [...punkte, punkte[0]] : punkte;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], an = t => [a[0] + u[0] * t, a[1] + u[1] * t];
      const luecken = tore.map(([x, z]) => ({ t: (x - a[0]) * u[0] + (z - a[1]) * u[1], d: Math.abs((x - a[0]) * u[1] - (z - a[1]) * u[0]) })).filter(q => q.d < 1.3 && q.t > 0 && q.t < len).sort((p, q) => p.t - q.t); let t0 = 0;
      for (const e of [...luecken.map(q => [Math.max(0, q.t - frei / 2), Math.min(len, q.t + frei / 2)]), [len, len]]) {
        const n = Math.max(1, Math.ceil((e[0] - t0) / 2.5 - 1e-6)); if (e[0] - t0 > 0.2) for (let k = 0; k < n; k++) stueck(sub, h, an(t0 + (e[0] - t0) * k / n), an(t0 + (e[0] - t0) * (k + 1) / n));
        if (fluegel && e[1] < len) { const c = an(e[0]); stueck(sub, Math.min(h, 2.2), c, [c[0] - u[1] * 1.4, c[1] + u[0] * 1.4]); }
        t0 = e[1];
      }
    }
  };
  // Tor: Rückseite trägt Rahmen und Netz, zwei Seitenteile; eine Gruppe (fällt zusammen). (l, w) = Mitte der Torlinie, s = Richtung nach hinten (±1 längs L)
  const tor = (A, lm, wm, s, b, h, tief) => { const g = ++grp; stueck(ZS.TOR, h, A.p(lm + s * tief, wm - s * b / 2), A.p(lm + s * tief, wm + s * b / 2), g); for (const q of [-1, 1]) stueck(ZS.TORSEITE, h, A.p(lm, wm + q * b / 2), A.p(lm + s * tief, wm + q * b / 2), g); };
  const punkt = (sub, h, [x, z], [ux, uz], len) => stueck(sub, h, [x - ux * len / 2, z - uz * len / 2], [x + ux * len / 2, z + uz * len / 2]);

  // ---- Tennisanlage am Isardamm: drei Blöcke mit zehn Plätzen, roter Sand, 4 m hohe Zäune
  {
    const L = [-0.354, 0.935], bl = [
      { r: [[285.6, -373.2], [291.5, -373.0], [330.0, -358.7], [317.4, -324.6], [271.6, -341.2]], m: [[287.5, -354.1], [301.4, -348.9], [315.3, -343.75]], tore: [[323.9, -342.2], [285.3, -336.2]] },
      { r: [[270.8, -338.7], [314.0, -322.6], [301.9, -287.8], [257.4, -303.2]], m: [[271.9, -317.6], [286.5, -312.0], [301.1, -306.3]], tore: [[285.3, -333.3]] },
      { r: [[332.6, -357.2], [394.6, -333.6], [383.0, -298.6], [320.0, -321.9]], m: [[334.7, -336.5], [349.1, -330.9], [365.0, -324.7], [380.6, -318.8]], tore: [[326.5, -340.0], [389.0, -316.6]] }];
    const linien = [];
    for (const b of bl) {
      zug(ZS.HOCH, 4, b.r, { zu: true, tore: b.tore });
      for (const c of b.m) {
        const A = achsen(c, L), X = 11.885, Y = 5.485, S = 4.115, K = 6.4, B = 0.07;
        for (const w of [-Y, -S, S, Y]) linien.push(strich(A, -X, w, X, w, B)); for (const q of [-X, X]) linien.push(strich(A, q, -Y, q, Y, B * 1.3), strich(A, q, 0, q * 0.985, 0, B));
        for (const q of [-K, K]) linien.push(strich(A, q, -S, q, S, B)); linien.push(strich(A, -K, 0, K, 0, B));
        stueck(ZS.TENNIS, 0.95, A.p(0, -6.4), A.p(0, 6.4));
      }
    }
    boden.push({ ort: 'tennis', art: 'sand', flaechen: bl.map(b => b.r), achse: L }, { ort: 'tennis', art: 'linie', flaechen: linien }, { ort: 'tennis', art: 'platten', flaechen: [[[330.3, -358.5], [332.3, -357.3], [319.7, -322.1], [317.7, -324.4]]], achse: L });
    const A = achsen([0, 0], L);
    for (const [k, i] of [[0, 1], [1, 1], [2, 0], [2, 2]]) { const c = achsen(bl[k].m[i], L); punkt(ZS.STUHL, 1.9, c.p(0, 7.4), A.L, 0.7); for (const s of [-1, 1]) punkt(ZS.BANK, 0.5, c.p(s * 1.9, 7.4), A.L, 1.6); }
    for (const p of [[322.6, -345.6], [387.6, -313.2], [388.6, -320.4]]) punkt(ZS.BANK, 0.5, [p[0] - 1.2, p[1] - 0.4], A.L, 1.6);
  }
  // ---- Schulsportplatz: roter Hartplatz, 100-m-Laufbahn mit vier Bahnen, Weitsprung, Rasenfeld
  {
    const e = [0.939, 0.345], T = achsen([273.5, -502.7], e), H = achsen([253.1, -483.65], [-0.35, 0.937]), linien = [], B = 0.07;
    boden.push({ ort: 'schule', art: 'rasen', flaechen: [[[272.7, -500.2], [321, -482.1], [313.5, -466], [308, -444.5], [280, -443], [257.1, -458.3]]], achse: e },
      { ort: 'schule', art: 'tartan', flaechen: [[[249.1, -509.2], [272.7, -500.2], [257.1, -458.3], [233.5, -466.9]]], achse: H.L },
      { ort: 'schule', art: 'bahn', flaechen: [rechteck(T, -20, -2.5, 57, 2.5), rechteck(T, 11.5, 5.2, 40, 7.7)], achse: e }, { ort: 'schule', art: 'sandgrube', flaechen: [rechteck(T, 2.6, 4.9, 11.4, 8.0)], achse: e });
    for (let i = 0; i <= 4; i++) linien.push(strich(T, -18, -2.44 + i * 1.22, 56, -2.44 + i * 1.22, 0.06)); for (const q of [-17, 1.4, 26, 52]) linien.push(strich(T, q, -2.44, q, 2.44, 0.09));
    for (const w of [5.35, 7.55]) linien.push(strich(T, 12, w, 39.5, w, 0.06)); linien.push(strich(T, 14, 5.4, 14, 7.5, 0.2));
    const X = 19.5, Y = 10.5; for (const w of [-Y, Y]) linien.push(strich(H, -X, w, X, w, B)); for (const q of [-X, 0, X]) linien.push(strich(H, q, -Y, q, Y, B));
    linien.push(...bogen(H, 0, 0, 3, 0, 2 * Math.PI, B, 24)); for (const s of [-1, 1]) { linien.push(...bogen(H, s * X, 0, 6, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? 1.5 * Math.PI : Math.PI / 2, B, 18)); tor(H, s * X, 0, s, 3, 2, 1); punkt(ZS.KORB, 3.4, H.p(0, s * (Y + 1)), [H.W[0] * -s, H.W[1] * -s], 0.5); }
    boden.push({ ort: 'schule', art: 'linie', flaechen: linien });
    zug(ZS.HOCH, 4, [H.p(-22, -12.9), H.p(22.2, -12.9), H.p(22.2, 9)], { tore: [H.p(6, -12.9)] });
    for (const q of [8, 13, 18]) punkt(ZS.BANK, 0.5, T.p(q, -4.2), e, 1.6);
  }
  // ---- Fußballplatz am Vereinsheim mit Geländer, Ballfangnetzen und Flutlicht, nördlich davon das kleinere Feld
  {
    const A = achsen([-613, 556], [0.2705, 0.9627]), W = -1, S = 50, G = 92, linien = [], B = 0.12, m = W * S / 2;   // w läuft nach Westen (negativ)
    const feld = (F, len, br, m0, straf, torb) => { for (const w of [m0 - br / 2, m0 + br / 2]) linien.push(strich(F, 0, w, len, w, B)); for (const q of [0, len / 2, len]) linien.push(strich(F, q, m0 - br / 2, q, m0 + br / 2, B)); linien.push(...bogen(F, len / 2, m0, Math.min(9.15, br * 0.2), 0, 2 * Math.PI, B, 36));
      for (const [q, s] of [[0, 1], [len, -1]]) for (const [t, b] of [straf, torb]) { linien.push(strich(F, q, m0 - b / 2, q + s * t, m0 - b / 2, B), strich(F, q, m0 + b / 2, q + s * t, m0 + b / 2, B), strich(F, q + s * t, m0 - b / 2, q + s * t, m0 + b / 2, B)); } };
    feld(A, G, S, m, [16.5, 40.3], [5.5, 18.3]); tor(A, 0, m, -1, 7.32, 2.44, 2); tor(A, G, m, 1, 7.32, 2.44, 2);
    const N = achsen([-620.9, 526.9], [-0.939, 0.344]), nm = 12.5; feld(N, 54, 25, nm, [9, 18], [4, 10]); tor(N, 0, nm, -1, 5, 2, 1.4); tor(N, 54, nm, 1, 5, 2, 1.4);
    boden.push({ ort: 'fussball', art: 'rasen', flaechen: [rechteck(A, -2.4, 1.6, G + 2.2, -S - 1.2), rechteck(N, -1, -0.6, 55.4, 25.6)], achse: A.L }, { ort: 'fussball', art: 'linie', flaechen: linien });
    zug(ZS.HOCH, 5, [A.p(G + 4.2, m + 13), A.p(G + 4.2, m - 13)]); zug(ZS.HOCH, 5, [A.p(-3.6, m + 12), A.p(-3.6, m - 12)]);
    zug(ZS.HOCH, 4, [[-618.2, 520.5], [-607.6, 550.8]], { tore: [[-612.3, 537.4]] });
    zug(ZS.HOLM, 1.05, [A.p(16, 3.4), A.p(68, 3.4)], { tore: [A.p(30, 3.4), A.p(52, 3.4)], fluegel: false, frei: 2.4 });
    for (const q of [9, 80]) punkt(ZS.MAST, 14, A.p(q, 3.6), A.L, 0.3);
    for (const q of [38, 46]) punkt(ZS.BANK, 0.5, A.p(q, 2.5), A.L, 3.2);
  }
  // ---- Bolzplatz am Waldspielplatz: Asphalt, kleine Tore, Körbe, Ballfangzaun
  {
    const A = achsen([303.2, -612.45], [0.969, -0.249]), X = 18, Y = 5.9, linien = [], B = 0.08;
    for (const w of [-Y, Y]) linien.push(strich(A, -X, w, X, w, B)); for (const q of [-X, 0, X]) linien.push(strich(A, q, -Y, q, Y, B)); linien.push(...bogen(A, 0, 0, 2.4, 0, 2 * Math.PI, B, 20));
    for (const s of [-1, 1]) { tor(A, s * X, 0, s, 3, 2, 0.9); zug(ZS.HOCH, 4, [A.p(s * 8, Y + 0.6), A.p(s * (X + 1.5), Y + 0.6), A.p(s * (X + 1.5), -Y - 0.6), A.p(s * 8, -Y - 0.6)]); punkt(ZS.KORB, 3.4, A.p(s * 4, Y + 0.5), [-A.W[0], -A.W[1]], 0.5); }
    boden.push({ ort: 'bolz', art: 'hart', flaechen: [rechteck(A, -X - 1.4, -Y - 0.5, X + 1.4, Y + 0.5)], achse: A.L }, { ort: 'bolz', art: 'linie', flaechen: linien });
    for (const q of [-3, 3]) punkt(ZS.BANK, 0.5, A.p(q, -Y - 1), A.L, 1.6);
  }
  // ---- Reitplätze: runder Longierplatz und schmaler Auslauf, Sand, Holzzaun
  {
    const c = [-785.5, 157.3], k = kreis(...c, 8.9), p = [[-776.2, 145.2], [-772.4, 164.3], [-767.6, 163.3], [-771.5, 144.2]];
    boden.push({ ort: 'reiten', art: 'reitsand', flaechen: [kreis(...c, 8.8), p], achse: [1, 0] });
    zug(ZS.KOPPEL, 1.3, k, { zu: true, tore: [k[9]], fluegel: false }); zug(ZS.KOPPEL, 1.3, p, { zu: true, tore: [[-770, 163.8]], fluegel: false });
  }
  // ---- Dirtpark: Erdbahnen mit Hügeln (Höhen: spHoehen)
  boden.push({ ort: 'dirt', art: 'erde', flaechen: HUEGEL.bahnen.map(([d, l0, l1]) => rechteck(DIRT, l0, d - 2.1, l1, d + 2.1)), achse: DIRT.L });
  return { boden, l };
}
// Dirtpark: Bahnen [quer, von, bis] und Hügel [längs, quer, Höhe, halbe Länge]
const DIRT = achsen([-696.9, 449.4], [-0.842, 0.539]);
const HUEGEL = { bahnen: [[8, 2, 34], [15.5, 2, 36], [24, 4, 34]], huegel: [[9, 8, 1.1, 3], [17, 8, 1.5, 3.4], [26, 8, 1.2, 3], [7, 15.5, 0.8, 2.6], [13, 15.5, 0.9, 2.6], [19, 15.5, 0.8, 2.6], [25, 15.5, 0.9, 2.6], [31, 15.5, 0.8, 2.6], [11, 24, 1.4, 3.4], [21, 24, 1.7, 3.6], [30, 24, 1.2, 3]] };
export const spDa = info => !!kmNummern(info);   // nur in der Welt „Geretsried“
export const spDaten = () => (FERTIG ??= bauen());
// Zaunliste (Format zaeune.json) um Sportzäune, Netze, Tore … ergänzen; immer hinten, damit die Nummern der übrigen Stücke bleiben
export function spZaeune(d, info) { return d?.l && spDa(info) ? { ...d, l: [...d.l, ...spDaten().l] } : d; }
// Gelände: Hügel des Dirtparks in die Höhenkarte (einmal nach dem Laden)
export function spHoehen(gelaende, info) {
  if (!spDa(info) || gelaende.dirt) return; gelaende.dirt = true; const { hoehe: h, nh, raster: g, r } = gelaende;
  for (const [l, w, hoch, halb] of HUEGEL.huegel) {
    const [x, z] = DIRT.p(l, w), R = 6; for (let j = Math.ceil((z - R + r.oz) / g); j <= (z + R + r.oz) / g; j++) for (let i = Math.ceil((x - R + r.ox) / g); i <= (x + R + r.ox) / g; i++) {
      const dx = i * g - r.ox - x, dz = j * g - r.oz - z, a = (dx * DIRT.L[0] + dz * DIRT.L[1]) / halb, b = (dx * DIRT.W[0] + dz * DIRT.W[1]) / 3.4; if (Math.abs(a) >= 1 || Math.abs(b) >= 1 || i < 0 || j < 0 || i >= nh || j >= nh) continue;
      h[j * nh + i] += hoch * Math.cos(a * Math.PI / 2) ** 2 * Math.min(1, 1.6 * Math.cos(b * Math.PI / 2));
    }
  }
}
const imVieleck = (r, x, z) => { let in_ = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) in_ = !in_; return in_; };
let FLAECHEN = null;
const flaechen = () => (FLAECHEN ??= spDaten().boden.filter(b => b.art !== 'linie').flatMap(b => b.flaechen).map(p => ({ p, x0: Math.min(...p.map(q => q[0])), x1: Math.max(...p.map(q => q[0])), z0: Math.min(...p.map(q => q[1])), z1: Math.max(...p.map(q => q[1])) })));
export const spAuf = (x, z) => flaechen().some(f => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && imVieleck(f.p, x, z));
// Büsche und Gräser von den Spielflächen nehmen (Server: Büsche sind Hindernisse und Deckung)
export function spPflanzen(pfl, info) { if (pfl?.p && spDa(info)) pfl.p = pfl.p.filter(e => !spAuf(e[0], e[1])); return pfl; }
