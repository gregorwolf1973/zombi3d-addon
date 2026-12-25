// 19.12. LVL2 Stufe 4 (Gregor: „Es braucht mehr Schlamm, Staub, Erdbrocken, aufgerissenen Boden, Panzerkettenabdrücke“): Schlammkarte im 2-m-Raster des Geländes.
// Kanal m = Schlamm (aufgerissener Boden, 0..1), Kanal w = Nässe (0..1). Quelle: verteidigung.json (Front, Trichter, Kettenspuren, Erdwerke), Rauschen, Senken.
// Im Niemandsland und an den Stellungen viel, dahinter nur an Gräben und Spuren; auf Fahrbahnen und in Häusern kein nasser Schlamm.
// Server und Client rechnen dasselbe (bremsen: gemeinsam/bewegung.mjs, gemeinsam/fahren.mjs über kollision.schlamm; Bild: client/graben.mjs Geländeshader).
export const SCHLAMM = Object.freeze({ raster: 2, fuss: 0.15, kette: 0.2, rad: 0.4, ohnePflanzen: 0.55 });

const hash = (i, j) => { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function wert(x, z) {   // Wertrauschen 0..1 (glatt)
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
const okt = (x, z, f, c, sn) => wert((x * c - z * sn) / f + 3.1 * f, (x * sn + z * c) / f + 1.7 * f);   // je Oktave gedreht → kein Rastermuster
const fbm = (x, z) => { const wx = x + 14 * (wert(x / 61 + 2.2, z / 61) - 0.5), wz = z + 14 * (wert(x / 61, z / 61 + 5.5) - 0.5);   // leicht verbogen
  return okt(wx, wz, 41, 1, 0) * 0.5 + okt(wx, wz, 17, 0.8, 0.6) * 0.3 + okt(wx, wz, 7, 0.28, 0.96) * 0.2; };
const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const OHNE_BELAG = new Set(['footway', 'path', 'cycleway', 'steps', 'pedestrian', 'track']);   // Feldwege bleiben Schlamm (Gregors Bild: Spurrinnen mit Pfützen)

// leere Karte (24.12. für die Felder in Kertsch, gemeinsam/felder.mjs)
export function schlammLeer(meta) {
  const R = SCHLAMM.raster, N = Math.round(meta.groesse / R) + 1, m = new Float32Array(N * N), w = new Float32Array(N * N), ox = meta.xw ?? -meta.groesse / 2, oz = meta.zn ?? -meta.groesse / 2;
  return { m, w, N, R, ox, oz, senken() {}, ...lesen(m, w, N, R, ox, oz) };
}
function lesen(m, w, N, R, ox, oz) {
  const an = (x, z) => {   // bilinear: [Schlamm, Nässe]
    const fx = (x - ox) / R, fz = (z - oz) / R; if (fx < 0 || fz < 0 || fx >= N - 1 || fz >= N - 1) return [0, 0];
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = i * N + j;
    const bl = A => (A[k] * (1 - u) + A[k + N] * u) * (1 - v) + (A[k + 1] * (1 - u) + A[k + N + 1] * u) * v;
    return [bl(m), bl(w)];
  };
  return { an, nass: (x, z) => { const [a, b] = an(x, z); return a * b; } };   // nass: bremst, nasser Schlamm 0..1
}
// V = verteidigung.json, meta = Welt-Meta, o = { strassen: [...], ringe: Hausgrundrisse }
export function schlammBauen(V, meta, o = {}) {
  if (!V?.front?.length) return null;
  const R = SCHLAMM.raster, N = Math.round(meta.groesse / R) + 1, ox = meta.xw ?? -meta.groesse / 2, oz = meta.zn ?? -meta.groesse / 2;
  const m = new Float32Array(N * N), w = new Float32Array(N * N), feind = V.feind ?? [Math.SQRT1_2, -Math.SQRT1_2];
  // Abstand zur Front (n > 0 Feindseite) im 8-m-Raster, dann bilinear
  const F = V.front, segs = [];
  for (let i = 0; i + 1 < F.length; i++) { const [ax, az] = F[i], [bx, bz] = F[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1e-6) continue; const ux = (bx - ax) / L, uz = (bz - az) / L; let nx = -uz, nz = ux; if (nx * feind[0] + nz * feind[1] < 0) { nx = -nx; nz = -nz; } segs.push([ax, az, ux, uz, L, nx, nz]); }
  const G = 8, NG = Math.ceil(meta.groesse / G) + 2, ng = new Float32Array(NG * NG);
  for (let i = 0; i < NG; i++) for (let j = 0; j < NG; j++) {
    const x = ox + i * G, z = oz + j * G; let best = Infinity, n = 0;
    for (const [ax, az, ux, uz, L, nx, nz] of segs) { const dx = x - ax, dz = z - az, t = Math.max(0, Math.min(L, dx * ux + dz * uz)), d = Math.hypot(dx - ux * t, dz - uz * t); if (d < best) { best = d; n = (dx - ux * t) * nx + (dz - uz * t) * nz; } }
    ng[i * NG + j] = n >= 0 ? best : -best;
  }
  const nAn = (x, z) => { const fx = (x - ox) / G, fz = (z - oz) / G, i = Math.max(0, Math.min(NG - 2, Math.floor(fx))), j = Math.max(0, Math.min(NG - 2, Math.floor(fz))), u = fx - i, v = fz - j;
    return (ng[i * NG + j] * (1 - u) + ng[(i + 1) * NG + j] * u) * (1 - v) + (ng[i * NG + j + 1] * (1 - u) + ng[(i + 1) * NG + j + 1] * u) * v; };
  // Grundschicht: Band vom Draht (n ≈ −90) bis tief ins Feindgebiet, gefleckt
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = ox + i * R, z = oz + j * R, n = nAn(x, z), band = glatt(-110, -80, n) * (1 - glatt(320, 480, n)), r = fbm(x, z);
    const tief = glatt(-360, -310, n) * (1 - glatt(-110, -80, n));   // Stellungsgebiet hinter der Sperrlinie: fleckiger (Granateinschläge, Fahrwege)
    if (band <= 0 && tief <= 0) continue; const k = i * N + j;
    if (band <= 0) { m[k] = tief * glatt(0.48, 0.68, r) * 0.85; w[k] = tief * glatt(0.55, 0.8, okt(x, z, 23, 0.6, -0.8)) * 0.5; continue; }
    m[k] = Math.max(band * glatt(0.32, 0.62, r * 0.85 + 0.15 * band), tief * glatt(0.48, 0.68, r) * 0.85);
    w[k] = band * glatt(0.45, 0.8, okt(x, z, 23, 0.6, -0.8) * 0.7 + okt(x, z, 9, -0.35, 0.94) * 0.3) * 0.8;
  }
  const stempel = (x, z, r, f) => {   // f(d) → [dm, dw] in einem Kreis um (x, z)
    const i0 = Math.max(0, Math.floor((x - r - ox) / R)), i1 = Math.min(N - 1, Math.ceil((x + r - ox) / R)), j0 = Math.max(0, Math.floor((z - r - oz) / R)), j1 = Math.min(N - 1, Math.ceil((z + r - oz) / R));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = Math.hypot(ox + i * R - x, oz + j * R - z); if (d > r) continue; const [dm, dw] = f(d), k = i * N + j; m[k] = Math.max(m[k], dm); w[k] = Math.max(w[k], dw); }
  };
  // Trichter: Auswurf bis 2,4 r, Boden nass
  for (const [x, z, r] of V.erdwerke?.krater ?? []) stempel(x, z, r * 2.4 + 1, d => [0.95 * (1 - glatt(r * 0.8, r * 2.4 + 1, d)), d < r * 0.7 ? 0.9 : 0.35 * (1 - glatt(r, r * 2, d))]);
  // Kettenspuren: aufgewühlt, etwas nass
  for (const l of V.spuren ?? []) for (let i = 0; i + 1 < l.length; i++) { const [ax, az] = l[i], [bx, bz] = l[i + 1], L = Math.hypot(bx - ax, bz - az); for (let t = 0; t <= L; t += 1.5) stempel(ax + (bx - ax) * t / L, az + (bz - az) * t / L, 3.4, d => [0.85 * (1 - glatt(1.5, 3.4, d)), 0.45 * (1 - glatt(0.8, 3.4, d))]); }
  // Erdwerke: Aushub neben Gräben und Panzergraben, zertrampelter Saum (8–9 m), Kampfstände
  for (const l of V.erdwerke?.linien ?? []) { const b = l.art === 'panzergraben' || l.art === 'panzerloch' ? 9 : 8; for (let i = 0; i + 1 < l.p.length; i++) { const [ax, az] = l.p[i], [bx, bz] = l.p[i + 1], L = Math.hypot(bx - ax, bz - az); for (let t = 0; t <= L; t += 1.5) stempel(ax + (bx - ax) * t / L, az + (bz - az) * t / L, b, d => [0.85 * (1 - glatt(b * 0.3, b, d)), 0.35 * (1 - glatt(0, b * 0.7, d))]); } }
  for (const st of V.erdwerke?.staende ?? []) stempel(st.x, st.z, 11, d => [0.8 * (1 - glatt(4, 11, d)), 0.3 * (1 - glatt(0, 8, d))]);
  // Fahrbahnen: kein nasser Schlamm, nur verschleppter Dreck; Häuser: nichts
  const ausRing = (ring, f) => { const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]); for (let i = Math.max(0, Math.floor((Math.min(...xs) - ox) / R)); i <= Math.min(N - 1, Math.ceil((Math.max(...xs) - ox) / R)); i++) for (let j = Math.max(0, Math.floor((Math.min(...zs) - oz) / R)); j <= Math.min(N - 1, Math.ceil((Math.max(...zs) - oz) / R)); j++) if (imRing(ring, ox + i * R, oz + j * R)) f(i * N + j); };
  const strasseK = new Set();
  for (const ring of o.ringe ?? []) if (ring?.length > 2) ausRing(ring, k => { m[k] = 0; w[k] = 0; strasseK.add(k); });
  for (const s of o.strassen ?? []) {
    if (OHNE_BELAG.has(s.t) || !s.p) continue; const hb = (s.b ?? 4) / 2;
    for (let i = 0; i + 3 < s.p.length; i += 2) { const ax = s.p[i], az = s.p[i + 1], bx = s.p[i + 2], bz = s.p[i + 3], L = Math.hypot(bx - ax, bz - az) || 1; for (let t = 0; t <= L; t += 1) stempelAus(m, w, N, R, ox, oz, ax + (bx - ax) * t / L, az + (bz - az) * t / L, hb + 0.5, strasseK); }
  }
  // Senken sammeln Wasser – braucht das Gelände, kommt nach (sm.senken(terrainAn)); Pflanzen werden vorher nur nach m entfernt
  // Senken sammeln Wasser (Gelände tiefer als der Mittelwert über ±10 m)
  const senken = terrain => {
    const h = new Float32Array(N * N); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) h[i * N + j] = terrain(ox + i * R, oz + j * R);
    const K = 5, a = new Float32Array(N * N), b = new Float32Array(N * N);
    for (let i = 0; i < N; i++) { let s = 0; for (let j = -K; j <= K; j++) s += h[i * N + Math.max(0, Math.min(N - 1, j))]; for (let j = 0; j < N; j++) { a[i * N + j] = s / (2 * K + 1); s += h[i * N + Math.min(N - 1, j + K + 1)] - h[i * N + Math.max(0, j - K)]; } }
    for (let j = 0; j < N; j++) { let s = 0; for (let i = -K; i <= K; i++) s += a[Math.max(0, Math.min(N - 1, i)) * N + j]; for (let i = 0; i < N; i++) { b[i * N + j] = s / (2 * K + 1); s += a[Math.min(N - 1, i + K + 1) * N + j] - a[Math.max(0, i - K) * N + j]; } }
    for (let k = 0; k < N * N; k++) if (m[k] > 0.05) w[k] = Math.max(w[k], m[k] * glatt(0.08, 0.35, b[k] - h[k]));
      for (const k of strasseK) w[k] = 0;
  };
  return { m, w, N, R, ox, oz, senken, ...lesen(m, w, N, R, ox, oz) };
}
function imRing(r, x, z) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function stempelAus(m, w, N, R, ox, oz, x, z, r, merk) {
  const i0 = Math.max(0, Math.floor((x - r - ox) / R)), i1 = Math.min(N - 1, Math.ceil((x + r - ox) / R)), j0 = Math.max(0, Math.floor((z - r - oz) / R)), j1 = Math.min(N - 1, Math.ceil((z + r - oz) / R));
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (Math.hypot(ox + i * R - x, oz + j * R - z) <= r) { const k = i * N + j; m[k] = Math.min(m[k], 0.3); w[k] = 0; merk?.add(k); }
}

// kollision.schlamm(x, z) (nasser Schlamm 0..1) setzen – Server und Client gleich; Pflanzen im dichten Schlamm weg (vor buschKreise/Kollision)
export function schlammEinbauen(kollision, sm) { if (kollision && sm) { kollision.schlamm = (x, z) => sm.nass(x, z); kollision.schlammKarte = sm; } }
export function schlammPflanzenWeg(sm, liste) {
  if (!sm || !liste?.length) return 0; const v = liste.length;
  for (let i = liste.length - 1; i >= 0; i--) if (sm.an(liste[i][0], liste[i][1])[0] > SCHLAMM.ohnePflanzen) liste.splice(i, 1);
  return v - liste.length;
}
// Tempofaktor (Fuß, Kette, Rad)
export const schlammFaktor = (kol, x, z, art = 'fuss') => { const s = kol?.schlamm?.(x, z) ?? 0; return s > 0 ? 1 - s * SCHLAMM[art] : 1; };

// 19.12. Gregor: „verkohlte Balken und Baumstümpfe“ – im zerwühlten Boden (Schlamm > 0,6) ist gut die Hälfte der Bäume zerschossen: der Baum fällt weg,
// an seiner Stelle steht ein zersplitterter, angekohlter Stumpf (0,4–2,8 m). Server und Client gleich (vor mitStamm/Kollision aufrufen); liefert
// [x, z, Radius, Höhe, Drehung, Form 0..1] und nimmt die Bäume aus `baeume`. Haselsträucher bleiben.
export const STUMPF = Object.freeze({ ab: 0.6, anteil: 0.55, stufe: 0.55 });
export function schlammStuempfe(sm, baeume, istHasel = () => false) {
  if (!sm || !baeume?.length) return [];
  const aus = [];
  for (let i = baeume.length - 1; i >= 0; i--) {
    const b = baeume[i], [x, z, h = 6] = b; if (istHasel(x, z) || sm.an(x, z)[0] < STUMPF.ab || hash(Math.round(x * 10), Math.round(z * 10)) > STUMPF.anteil) continue;
    const f = hash(Math.round(z * 7) + 11, Math.round(x * 13)), r = Math.max(0.14, Math.min(0.38, 0.08 + h * 0.012));
    baeume.splice(i, 1); aus.push([x, z, +r.toFixed(3), +(0.4 + 2.4 * f * f).toFixed(2), +(hash(Math.round(x), Math.round(z) + 5) * 6.283).toFixed(3), +f.toFixed(3)]);
  }
  return aus;
}
export const stumpfHindernisse = st => st.map(([x, z, r, h, w]) => ({ x, z, w, l: r * 2, b: r * 2, h, ...(h <= STUMPF.stufe ? { kiste: true } : {}), sperre: 'stumpf' }));
