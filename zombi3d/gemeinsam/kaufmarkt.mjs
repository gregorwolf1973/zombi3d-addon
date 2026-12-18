// 16.12.2026 Gregor: „verbessere Kaufland Gebäude und Parkplatz, siehe Maps für Vorlage“ – der große Markt an der Blumenstraße (im Spiel „Kaufmarkt“, erfundener Name).
// Reine Rechnung, Server UND Client gleich: welche Häuser offene Überdachungen sind (amtlich Funktion 51009, bisher zugemauerte Blöcke), Stützen, Inseln, Parkbuchten, Wagenunterstände.
// Maße aus dem amtlichen Luftbild (tools/luftbild_ausschnitt.mjs; Bayerische Vermessungsverwaltung, CC BY 4.0). Gezeichnet in client/kaufmarkt.mjs, Inseln im Boden: gemeinsam/bodenkarte.mjs.
// Eigene Achsen: a längs der Eingangsfront (nach Südosten), d davon weg zum Parkplatz (nach Nordosten); Ursprung = Nordwestecke des Vordachs.
export const KM_HAUS = 'DEBY_LOD2_4467611';
export const KM_DAECHER = { passage: 'DEBY_LOD2_105019004', rampe: 'DEBY_LOD2_105019005', terrasse: 'DEBY_LOD2_108848884', arkade: 'DEBY_LOD2_108848885' };
const O = [-783.4, -458.1], U = [0.6837, 0.7298], N = [0.7298, -0.6837];
export const KM_U = U, KM_N = N;
export const km = (a, d) => [O[0] + a * U[0] + d * N[0], O[1] + a * U[1] + d * N[1]];
export const kmLokal = (x, z) => [(x - O[0]) * U[0] + (z - O[1]) * U[1], (x - O[0]) * N[0] + (z - O[1]) * N[1]];
const wU = Math.atan2(U[0], U[1]), wN = Math.atan2(N[0], N[1]);   // Blickrichtung längs a bzw. d

// Nummern der Häuser in diesem Datensatz: { haus, daecher: { passage, … } } oder null (andere Welt)
const merk = new WeakMap();
export function kmNummern(info) {
  if (!info) return null; if (merk.has(info)) return merk.get(info);
  const n = id => info.findIndex(h => h.id === id), haus = n(KM_HAUS), daecher = Object.fromEntries(Object.entries(KM_DAECHER).map(([k, id]) => [k, n(id)]));
  const aus = haus < 0 || Object.values(daecher).some(v => v < 0) ? null : { haus, daecher }; merk.set(info, aus); return aus;
}
export const kmWeg = info => { const n = kmNummern(info); return n ? Object.values(n.daecher) : []; };   // diese Grundrisse fallen aus Bild und Kollision

// Überdachungen: Höhe der Unterkante über dem Boden, Dicke, Umriss (a0, d0, a1, d1), Stützen [a, d]
const reihe = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const KM_VORDACH = {
  arkade: { h: 2.75, dicke: 0.95, r: [0, -3.3, 45.7, 0], stuetzen: reihe(9, i => [0.5 + i * 5.59, -0.42]) },
  passage: { h: 4.35, dicke: 0.85, r: [-10.6, -8.4, 0, 18.3], stuetzen: [[-0.45, 5], [-0.45, 11.5], [-0.45, 17.8], [-5.4, 17.8]] },
  rampe: { h: 4.6, dicke: 0.7, r: [-27.5, -57.3, 4.8, -51.9], stuetzen: reihe(6, i => [-27 + i * 6.26, -56.9]) },
  terrasse: { h: 3.6, dicke: 0.6, r: [75.9, -51.8, 87.6, -22], stuetzen: reihe(6, i => [87.2, -51.4 + i * 5.8]) },
};
export const KM_STUETZE = 0.34;
// Glaspavillon an der Ostecke: Viertelfächer aus Stahlbögen; Mitte = Hausecke, Winkel gegen die a-Achse
export const KM_PAVILLON = { a: 75.9, d: -8.3, r0: 5, r1: 15, w0: -56 * Math.PI / 180, w1: 47 * Math.PI / 180, felder: 8, h0: 3.6, h1: 2.6 };
const pavPfosten = (() => { const P = KM_PAVILLON; return reihe(P.felder + 1, i => { const w = P.w0 + (P.w1 - P.w0) * i / P.felder; return [P.a + Math.cos(w) * P.r1, P.d + Math.sin(w) * P.r1]; }); })();
export { pavPfosten as KM_PAV_PFOSTEN };

// Grüninseln: Mittellinie [[a, d], …] und halbe Breite; baumlos = nur Randstreifen
export const KM_INSELN = [
  { p: [[17.4, 8], [17.4, 47.6]], b: 1.1 }, { p: [[36.2, 7], [36.2, 37.5]], b: 1.1 }, { p: [[54.6, 6], [54.2, 42.4]], b: 1.1 }, { p: [[73, 10], [73, 41.6]], b: 1.1 },
  { p: [[12.5, 52.8], [29, 49.6], [54.5, 43.8], [80.4, 42.9], [88.2, 40.6]], b: 1.5 }, { p: [[87.4, 24], [88.2, 40.6]], b: 0.7 },
  { p: [[2.2, 39.6], [2.2, 43]], b: 0.8 }, { p: [[-18.2, 55.6], [4.5, 54]], b: 1.5 },
];
// Viereck je Teilstrecke (Weltlage, flach [x, z, …]) – auch für die Bodenkarte
export const kmInselFlaechen = () => KM_INSELN.flatMap(({ p, b }) => p.slice(1).map((q, i) => {
  const o = p[i], l = Math.hypot(q[0] - o[0], q[1] - o[1]), t = [(q[0] - o[0]) / l, (q[1] - o[1]) / l], e = p.length > 2 ? b * 0.35 : 0;   // geknickte Streifen überlappen
  return [[o[0] - t[0] * e - t[1] * b, o[1] - t[1] * e + t[0] * b], [q[0] + t[0] * e - t[1] * b, q[1] + t[1] * e + t[0] * b], [q[0] + t[0] * e + t[1] * b, q[1] + t[1] * e - t[0] * b], [o[0] - t[0] * e + t[1] * b, o[1] - t[1] * e - t[0] * b]].flatMap(([a, d]) => km(a, d));
}));
// Steht (x, z) auf oder näher als r m an einer Insel? (BW-Lager stellt dort keine Zelte auf, server/stuetzpunkt.mjs)
export function kmInselNah(x, z, r) {
  const [a, d] = kmLokal(x, z); if (a < -30 || a > 95 || d < 0 || d > 65) return false;
  return KM_INSELN.some(({ p, b }) => p.slice(1).some((q, i) => { const o = p[i], da = q[0] - o[0], dd = q[1] - o[1], t = Math.max(0, Math.min(1, ((a - o[0]) * da + (d - o[1]) * dd) / (da * da + dd * dd))); return Math.hypot(a - o[0] - da * t, d - o[1] - dd * t) < b + r; }));
}

// Parkbuchten: Reihen quer zur Front; a = Mitte der Bucht, d0…d1 = Reihe (2,5 m je Bucht), s = Seite der Insel (+1: Insel liegt bei kleinerem a), frei = Lücken für Wagenunterstände
const BT = 5, BB = 2.5;
export const KM_REIHEN = [
  { a: 13.8, s: -1, d0: 11, d1: 46 }, { a: 21, s: 1, d0: 11, d1: 43.5 }, { a: 32.6, s: -1, d0: 10, d1: 35, frei: [27.5, 32.5] }, { a: 39.8, s: 1, d0: 10, d1: 35 },
  { a: 51, s: -1, d0: 9, d1: 39 }, { a: 58.1, s: 1, d0: 9, d1: 39 }, { a: 69.4, s: -1, d0: 12.5, d1: 37.5, frei: [15, 20] }, { a: 76.6, s: 1, d0: 12.5, d1: 37.5 },
  { a: 3.9, s: 1, d0: 7, d1: 17 }, { a: -25.5, s: 1, d0: 20.5, d1: 48 }, { a: -13.5, s: -1, d0: 29, d1: 49 }, { a: -8.5, s: 1, d0: 29, d1: 49 },
];
const inLuecke = (r, d) => r.frei && d > r.frei[0] + 0.1 && d < r.frei[1] - 0.1;
export const kmBuchten = () => KM_REIHEN.flatMap((r, ri) => reihe(Math.round((r.d1 - r.d0) / BB), i => ({ r: ri, i, a: r.a, d: r.d0 + (i + 0.5) * BB, s: r.s })).filter(b => !inLuecke(r, b.d)));
// Wagenunterstände (Mitte; 4,6 m längs d × 2,4 m)
export const KM_WAGEN = [[33.6, 30], [70.4, 17.5]];
export const KM_UNTERSTAND = { l: 4.6, b: 2.4, h: 2.3 };
// Einkaufswagen-Reihen unter dem Vordach, Paketstation, Ladesäulen, Werbemast: [a, d, Länge längs a, Tiefe längs d, Höhe]
export const KM_DINGE = {
  wagen: [[31, -2.45, 5.2, 0.62, 1.0], [38.5, -2.45, 5.2, 0.62, 1.0]], paket: [49.5, -7.6, 4.2, 0.7, 2.1], ladesaeulen: [[58.9 - 3.45, 11.5], [58.9 - 3.45, 16.5]], mast: [-31.2, -55, 2.6, 0.5, 9],
  dock: [18, 32, 46, 60],   // Rolltore der Anlieferung (a) an der Rückseite
};

// Feste Hindernisse (Format gemeinsam/hindernisse.mjs)
export function kmHindernisse(info) {
  if (!kmNummern(info)) return [];
  const aus = [], dazu = (a, d, la, ld, h) => { const [x, z] = km(a, d); aus.push({ x, z, w: wU, l: la, b: ld, h, kiste: true, markt: true }); };
  for (const v of Object.values(KM_VORDACH)) for (const [a, d] of v.stuetzen) dazu(a, d, KM_STUETZE, KM_STUETZE, v.h);
  for (const [a, d] of pavPfosten) dazu(a, d, 0.16, 0.16, 2.6);
  for (const [a, d] of KM_WAGEN) dazu(a, d, KM_UNTERSTAND.b, KM_UNTERSTAND.l, 1.2);
  for (const [a, d, la, ld, h] of [...KM_DINGE.wagen, KM_DINGE.paket]) dazu(a, d, la, ld, h);
  for (const [a, d] of KM_DINGE.ladesaeulen) dazu(a, d, 0.4, 0.5, 1.7);
  { const [a, d, la] = KM_DINGE.mast; for (const s of [-1, 1]) dazu(a, d + s * (la / 2 - 0.15), 0.3, 0.3, 9); }
  return aus;
}
// Geparkte Autos in einigen Buchten (an gemeinsam/zusatzautos.mjs angehängt): [x, z, Richtung, Art, offene Türen]. Mitte der Fläche bleibt für das BW-Lager frei.
const BELEGT = [[5, 1], [5, 6, 16], [4, 8], [9, 1], [9, 4], [9, 5, 1], [9, 8], [10, 2], [11, 5, 2], [11, 6], [0, 12], [0, 13]];
const bucht = (ri, i, k) => {
  const r = KM_REIHEN[ri], v = Math.sin(k * 12.9898 + 1.7) * 43758.5453, f = v - Math.floor(v), vor = f < 0.7 ? -r.s : r.s;   // meist vorwärts eingeparkt
  const [x, z] = km(r.a + (f - 0.5) * 0.4, r.d0 + (i + 0.5) * BB + (f - 0.5) * 0.24); return { x: +x.toFixed(2), z: +z.toFixed(2), w: +(wU + (vor > 0 ? 0 : Math.PI) + (f - 0.5) * 0.05).toFixed(4) };
};
export const KM_AUTOS = BELEGT.map(([ri, i, offen = 0], k) => { const b = bucht(ri, i, k); return [b.x, b.z, b.w, 'stufenheck', offen]; });
// Autos, die schon auf dem Platz standen (Raster ohne Buchten), rücken der Reihe nach in diese Buchten; Autos aus KM_AUTOS stehen schon richtig
const PLAETZE = [[7, 0], [7, 1], [7, 3], [7, 4], [7, 7], [7, 8], [6, 0], [6, 3], [6, 4], [6, 6], [6, 8], [5, 0], [5, 3], [5, 8], [4, 2], [4, 5], [4, 10], [5, 10]];
export function kmAutos(autos, info) {
  if (!kmNummern(info)) return autos; let n = 0; const ende = autos.length - KM_AUTOS.length;
  for (let k = 0; k < ende && n < PLAETZE.length; k++) { const a = autos[k], [p, q] = kmLokal(a.x, a.z); if (p < 10 || p > 90 || q < 0.5 || q > 42) continue; Object.assign(a, bucht(...PLAETZE[n], 40 + n)); n++; }
  return autos;
}
// Markierungen als Vierecke [[x, z] × 4] (client/gezeichnetboden.mjs): Buchtlinien, Sperrfläche, Zebrastreifen vor dem Eingang
export function kmLinien() {
  const aus = [], strich = (a0, d0, a1, d1, b = 0.11) => {
    const l = Math.hypot(a1 - a0, d1 - d0), n = Math.max(1, Math.ceil(l / 2)), ta = (a1 - a0) / l, td = (d1 - d0) / l;
    for (let i = 0; i < n; i++) { const p = [i / n, (i + 1) / n].map(t => [a0 + (a1 - a0) * t, d0 + (d1 - d0) * t]); aus.push([km(p[0][0] - td * b / 2, p[0][1] + ta * b / 2), km(p[1][0] - td * b / 2, p[1][1] + ta * b / 2), km(p[1][0] + td * b / 2, p[1][1] - ta * b / 2), km(p[0][0] + td * b / 2, p[0][1] - ta * b / 2)]); }
  };
  for (const r of KM_REIHEN) { const n = Math.round((r.d1 - r.d0) / BB); for (let i = 0; i <= n; i++) { const d = r.d0 + i * BB; if (!inLuecke(r, d)) strich(r.a - BT / 2, d, r.a + BT / 2, d); } }
  strich(-11, 29, -11, 49);   // Mittellinie der Doppelreihe
  for (const [x0, y0, x1, y1] of [[0.8, 26, 5.8, 26], [5.8, 26, 5.8, 35], [5.8, 35, 0.8, 35], [0.8, 35, 0.8, 26]]) strich(x0, y0, x1, y1);
  for (let i = 0; i < 7; i++) { const d = 26 + i * 1.5; strich(0.8, Math.min(35, d + (i > 5 ? 0 : 1.5)), i > 5 ? 0.9 : 5.8, d, 0.16); }
  for (let i = 0; i < 4; i++) { const d = 1.6 + i * 1.1; strich(14.6, d + 0.3, 18.6, d + 0.3, 0.5); }   // Zebrastreifen: Balken längs der Fahrgasse
  return aus;
}
// Boden unter den Vordächern: Platten (client/belag.mjs), Vierecke [[x, z] × 4]
export const kmBelag = () => [[-10.6, -8.4, 0, 19.2], [0, -8.4, 8.4, 1.1], [8.4, -3.4, 45.9, 1.1], [45.9, -8.4, 54, 1.1]].map(([a0, d0, a1, d1]) => [km(a0, d0), km(a1, d0), km(a1, d1), km(a0, d1)]);

// Straßendaten ergänzen (vor Möbeln, Schildern und Bodenkarte; jede gelesene Fassung einmal): Inseln, Plattenboden, Laternen auf den Inseln
export function kmStrassen(sj, info) {
  if (!sj || !kmNummern(info) || sj.inseln) return sj;
  sj.inseln = kmInselFlaechen(); (sj.belag ??= []).push(...kmBelag().map(r => r.flat()));
  if (sj.laternen) for (const [a, d, s] of [[17.4, 20, 1], [17.4, 37, -1], [36.2, 20, 1], [54.5, 24, -1], [73, 26, 1], [2.2, 41.2, -1]]) sj.laternen.push([...km(a, d).map(v => +v.toFixed(1)), +(U[0] * s).toFixed(3), +(U[1] * s).toFixed(3)]);
  for (const o of sj.orte ?? []) if (o.art === 'markt' && Math.hypot(...kmLokal(o.x, o.z)) < 95) o.name = 'Kaufmarkt';   // eigener Name auf der Karte, Schilder malt client/kaufmarkt.mjs
  if (sj.laeden) sj.laeden = sj.laeden.filter(([, x, z]) => { const [a, d] = kmLokal(x, z); return !(a > -30 && a < 84 && d > -58 && d < 20); });   // Läden im Markt malt client/kaufmarkt.mjs an ihre Eingänge
  return sj;
}
// Pflanzen: vom Asphalt weg, auf den Inseln niedrige Stauden (ohne Kollision) statt Büschen
export function kmPflanzen(pfl, info) {
  if (!pfl?.p || !kmNummern(info)) return pfl;
  const auf = (x, z) => { const [a, d] = kmLokal(x, z); return (a > -28.5 && a < 90 && d > 0.5 && d < 56) || (a > -11 && a < 88 && d > -9 && d < 20) || (a > -28 && a < 88 && d > -58 && d < 0); };
  pfl.p = pfl.p.filter(e => !auf(e[0], e[1]));
  const nr = n => pfl.arten.indexOf(n), arten = ['Plant_7', 'Grass_Common_Short', 'Plant_7', 'Grass_Common_Short', 'Grass_Wispy_Short', 'Plant_7'].map(nr).filter(i => i >= 0); if (!arten.length) return pfl;
  let k = 0; const z = s => { const v = Math.sin((k + 1) * 12.9898 + s * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (const { p, b } of KM_INSELN) for (let i = 1; i < p.length; i++) {
    const o = p[i - 1], q = p[i], l = Math.hypot(q[0] - o[0], q[1] - o[1]), n = Math.round(l * 1.1);
    for (let j = 0; j < n; j++, k++) { const t = (j + 0.2 + 0.6 * z(1)) / n, v = (z(2) - 0.5) * 1.3 * b, [x, zz] = km(o[0] + (q[0] - o[0]) * t + (q[1] - o[1]) / l * v, o[1] + (q[1] - o[1]) * t - (q[0] - o[0]) / l * v); pfl.p.push([+x.toFixed(1), +zz.toFixed(1), arten[Math.floor(z(3) * arten.length)], +(0.45 + 0.4 * z(4)).toFixed(2), Math.floor(z(5) * 256)]); }
  }
  return pfl;
}
