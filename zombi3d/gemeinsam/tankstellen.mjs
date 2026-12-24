// Tankstellen (Paket L2, 11.12.2026): Lage und Maße des Vordachs, der Stützen und der Zapfsäulen vor der Hauptfassade jeder Tankstelle (strassen.json orte, art 'tankstelle').
// Reine Rechnung aus Weltdaten, auf Server und Client gleich: Stützen und Zapfsäulen sind feste Hindernisse (Körper und Schüsse, Deckung), das Vordach hat keine Kollision.
// Darstellung: client/tankstelle.mjs (gleiche Maße). Lokale Koordinaten: x quer entlang der Wand (Tangente t = (nz, −nx)), z von der Wand nach außen (Normale n), y hoch.
import { imRing, naechsterAufLinie } from './orte.mjs';
import { huelle } from './raster.mjs';

export const SAEULE = { b: 0.42, h: 4.3, einzug: 0.9, vorn: 0.5 };   // Stützen: 0,42 m im Quadrat, 0,9 m vom Vordachrand, 0,5 m hinter der Vorderkante
export const ZAPF = { l: 0.5, b: 0.84, h: 1.8 };   // Zapfsäule: l quer (x), b tief (z)

// Maße einer Station: Breite des Vordachs, Tiefe, Zahl der Säulen (2–4) aus Länge l der Fassade und freier Sicht davor
export function tankMasse(l, sicht) {
  const W = Math.max(7.5, Math.min(11.5, l - 0.5)), D = Math.max(3.8, Math.min(6.5, sicht - 1.2));
  const n = Math.max(2, Math.min(4, Math.floor((W - 2.2) / 2.9)));
  return { W, D, n, Wg: Math.min(7.2, Math.max(4, l * 0.8)) };
}
// Lokale Lage von Stützen und Zapfsäulen: { saeulen: [{ x, z }], zapf: [{ x, z }], zi, sp } (Mitten)
export function tankAufbau({ l, sicht }) {
  const { W, D, n } = tankMasse(l, sicht), zi = Math.max(1.7, D * 0.5), sp = Math.min(3.4, (W - 2.2) / n);
  return { W, D, n, zi, sp, saeulen: [-1, 1].map(s => ({ x: s * (W / 2 - SAEULE.einzug), z: D - SAEULE.vorn })), zapf: Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * sp, z: zi })) };
}

// Wände eines Gebäudes, an denen etwas stehen kann: die besten zuerst (lang, zur Straße hin, freie Sicht davor) – wie client/schilder.mjs fassaden()
const huellen = new WeakMap(), huelleVon = r => { let h = huellen.get(r); if (!h) huellen.set(r, h = huelle(r)); return h; };
export function fassaden(ring, strassen, alleRinge = []) {
  const [hx0, hz0, hx1, hz1] = huelleVon(ring), ringe = alleRinge.filter(r => { const [a, b, c, d] = huelleVon(r); return c >= hx0 - 12 && a <= hx1 + 12 && d >= hz0 - 12 && b <= hz1 + 12; });
  let flaeche = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; flaeche += a[0] * b[1] - b[0] * a[1]; }
  const aus = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 3.5) continue;
    const s = flaeche > 0 ? 1 : -1, nx = dz / l * s, nz = -dx / l * s, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    if (imRing(ring, x + nx * 0.5, z + nz * 0.5)) continue;
    let sicht = 0; while (sicht < 10 && !ringe.some(r => imRing(r, x + nx * (sicht + 1), z + nz * (sicht + 1)))) sicht++;   // m bis zum nächsten Gebäude davor
    if (sicht < 5) continue;
    let d = 80, zu = 0;
    for (const s2 of strassen) { const q = naechsterAufLinie(s2.p, x, z); if (q && q.d < d) { d = q.d; zu = ((q.x - x) * nx + (q.z - z) * nz) / (q.d || 1); } }
    aus.push({ x, z, nx, nz, l, sicht, wert: Math.min(l, 18) + zu * 9 - d * 0.25 + sicht * 2 });
  }
  return aus.sort((p, q) => q.wert - p.wert);
}

const mitte = r => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];

// 13.12. Gregor (Foto der Tankstelle an der Sudetenstraße): Steht die Tankstelle auf einer amtlichen „Überdachung“ (ALKIS-Funktion 51009…, ab 40 m²), ist das
// das freistehende Tankdach. Es war ein geschlossener Block; jetzt fällt das Gebäude aus Bild und Kollision (tankWeg) und es entsteht ein offenes Dach auf Stützen
// (24.12. Gregor: „Tankstelle 0911 steht mitten auf der Straße“ – Böhmerwaldstraße: die Überdachung hat nur 50 m² und galt deshalb als Haus, davor ragte ein erfundenes Vordach
// 2,5 m in die Fahrbahn; vorher 150 m²; außerdem endet jedes Vordach jetzt vor der Fahrbahn, strassenFrei.)
// über dem Umriss, darunter Zapfinseln, am Shop dahinter eine Glasfront, an der Straßenecke ein Preismast. Blau-weiß, ohne Marke (Gregor).
export const DACH = { h: 5.2, blende: 0.9, minFlaeche: 40, insel: { l: 4.4, b: 1.2, h: 1.8 }, stuetze: 0.4, mast: { b: 1.5, t: 0.4, h: 7.5 } };
const istDach = h => !!h && String(h.fn ?? '').startsWith('51009') && (h.area ?? 0) >= DACH.minFlaeche;
const flaecheVon = r => { let f = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; f += a[0] * b[1] - b[0] * a[1]; } return f; };
// Dach-Station: Achsen u (längste Kante) und v, Mitte, Länge L, Breite B; Inseln längs u (Fahrtrichtung), je Insel eine Stütze; shop: Wand des nächsten Gebäudes, die zum Dach schaut
function dachStation(ring, nr, ringe, strassen) {
  let best = 0, u = [1, 0];
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } }
  const v = [-u[1], u[0]], pu = ring.map(p => p[0] * u[0] + p[1] * u[1]), pv = ring.map(p => p[0] * v[0] + p[1] * v[1]);
  const u0 = Math.min(...pu), u1 = Math.max(...pu), v0 = Math.min(...pv), v1 = Math.max(...pv), L = u1 - u0, B = v1 - v0, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const x = cu * u[0] + cv * v[0], z = cu * u[1] + cv * v[1], welt = (a, b) => [x + a * u[0] + b * v[0], z + a * u[1] + b * v[1]];
  const reihen = B >= 13 ? [-B * 0.22, B * 0.22] : [0], n = Math.max(1, Math.min(4, Math.floor((L - 4) / 8))), sp = n > 1 ? Math.min(10, (L - 8) / (n - 1)) : 0;
  const inseln = []; for (const b of reihen) for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * sp, [wx, wz] = welt(a, b); if (imRing(ring, wx, wz)) inseln.push({ a, b, x: wx, z: wz }); }
  // Shop: Wand eines Nachbargebäudes (bis 35 m), die zum Dach schaut, die nächste zuerst
  let shop = null, sd = 35;
  for (const r of ringe) {
    if (r === ring) continue; const [mx, mz] = mitte(r); if (Math.hypot(mx - x, mz - z) > 60) continue;
    const s = flaecheVon(r) > 0 ? 1 : -1;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 5) continue;
      const nx = dz / l * s, nz = -dx / l * s, wx = (a[0] + b[0]) / 2, wz = (a[1] + b[1]) / 2, ex = x - wx, ez = z - wz, d = Math.hypot(ex, ez);
      if (imRing(r, wx + nx * 0.5, wz + nz * 0.5) || (ex * nx + ez * nz) / d < 0.55 || d >= sd) continue;
      sd = d; shop = { x: wx, z: wz, nx, nz, l, ry: Math.atan2(nx, nz) };
    }
  }
  // Preismast: an der Dachecke, die der nächsten Straße am nächsten liegt, 2,5 m schräg nach außen
  const ecken = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sa, sb]) => ({ sa, sb, p: welt(sa * L / 2, sb * B / 2) }));
  // 24.12. frei von Fahrbahn und Gehweg (die Böhmerwaldstraße führt dicht vorbei): erst die straßennahe Ecke, sonst näher am Dach oder die nächste Ecke
  const nahStr = (px, pz) => { let d = 1e9; for (const s of strassen) { const q = naechsterAufLinie(s.p, px, pz); if (q) d = Math.min(d, q.d); } return d; };
  const frei = (px, pz) => ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => ringe.some(r => r !== ring && imRing(r, px + a, pz + b))) && !strassen.some(s => { const q = naechsterAufLinie(s.p, px, pz); return q && q.d < (s.b ?? 5) / 2 + Math.max(s.gl ?? 0, s.gr ?? 0) + 0.5; });
  const orte = ecken.map(e => ({ e, d: nahStr(...e.p) })).sort((p, q) => p.d - q.d), md = orte[0].d;
  const stellen = orte.flatMap(({ e }) => [[1.8, 1.8], [1.1, 1.1], [1.5, -0.8], [-0.8, 1.5]].map(([a, b]) => welt(e.sa * (L / 2 + a), e.sb * (B / 2 + b)))), m = stellen.find(p => frei(...p)) ?? stellen[0], mast = { x: m[0], z: m[1] };
  return { dach: true, nr, ring, x, z, u, v, L, B, ry: Math.atan2(-u[1], u[0]), inseln, shop, mast: md < 40 ? mast : null };
}
// so weit (m, 0,5er-Schritte) reicht der Platz vor der Wand f, bevor über die Breite des Vordachs eine Fahrbahn beginnt (+ 1,2 m, die tankMasse wieder abzieht)
function strassenFrei(f, strassen) {
  const W = tankMasse(f.l, 10).W / 2, nah = strassen.filter(s => !/foot|cycle|path|steps|track/.test(s.t ?? '')); let t = 0;
  for (; t < 10; t += 0.5) for (const a of [-W, 0, W]) { const x = f.x + a * f.nz + f.nx * t, z = f.z - a * f.nx + f.nz * t; for (const s of nah) { const q = naechsterAufLinie(s.p, x, z); if (q && q.d < (s.b ?? 5) / 2 + 0.3) return t + 0.7; } }
  return t;
}
// Ringnummern der Tankdächer (aus Bild und Kollision nehmen), Server und Client gleich
export const tankWeg = daten => tankStationen(daten).filter(s => s.dach).map(s => s.nr);

// Stationen: [{ x, z, nx, nz, l, sicht, ry, ...tankAufbau }] oder Tankdach { dach: true, … } – ringe: Hausumrisse (haeuser_grund.json), sj: strassen.json ({ strassen, orte }),
// info: Hausinfos (haeuser_info.json haeuser; ohne sie kein Tankdach)
export function tankStationen({ ringe, sj, info = null }) {
  const aus = [], liste = sj?.strassen ?? [];
  for (const o of sj?.orte ?? []) {
    if (o.art !== 'tankstelle') continue;
    let ring = ringe.find(r => imRing(r, o.x, o.z)) ?? null, bd = 20;
    if (!ring) for (const r of ringe) { const [mx, mz] = mitte(r), d = Math.hypot(mx - o.x, mz - o.z); if (d < bd) { bd = d; ring = r; } }
    if (!ring || aus.some(s => s.ring === ring)) continue;
    const nr = ringe.indexOf(ring);
    if (istDach(info?.[nr])) { aus.push(dachStation(ring, nr, ringe, liste)); continue; }
    const f = fassaden(ring, liste, ringe).map(q => ({ ...q, sicht: Math.min(q.sicht, strassenFrei(q, liste)) })).find(q => q.sicht >= 5); if (!f) continue;   // kein Platz vor der Fahrbahn: diese Wand nicht
    aus.push({ ...f, ring, ry: Math.atan2(f.nx, f.nz), ...tankAufbau(f) });
  }
  return aus;
}
// lokal (x quer, z nach außen) → Welt
export const tankWelt = (st, x, z) => [st.x + x * st.nz + z * st.nx, st.z - x * st.nx + z * st.nz];
// feste Hindernisse (Format gemeinsam/hindernisse.mjs, wie Straßenmöbel): Stützen und Zapfsäulen; w − π/2 = Drehung der Vorderseite, l längs lokal x
export function tankHindernisse(daten) {
  const aus = [];
  for (const st of tankStationen(daten)) {
    if (st.dach) {   // Tankdach: Insel (mit Zapfsäulen) und Stütze je Insel, Preismast
      for (const i of st.inseln) aus.push({ x: i.x, z: i.z, w: st.ry, l: DACH.insel.l, b: DACH.insel.b, h: DACH.insel.h, kiste: true, tank: 'zapf' }, { x: i.x, z: i.z, w: st.ry, l: DACH.stuetze, b: DACH.stuetze, h: DACH.h, kiste: true, tank: 'saeule' });
      if (st.mast) aus.push({ x: st.mast.x, z: st.mast.z, w: st.ry, l: DACH.mast.t, b: DACH.mast.t, h: DACH.mast.h, kiste: true, tank: 'saeule' });
      continue;
    }
    for (const s of st.saeulen) { const [x, z] = tankWelt(st, s.x, s.z); aus.push({ x, z, w: st.ry + Math.PI / 2, l: SAEULE.b, b: SAEULE.b, h: SAEULE.h, kiste: true, tank: 'saeule' }); }
    for (const p of st.zapf) { const [x, z] = tankWelt(st, p.x, p.z); aus.push({ x, z, w: st.ry + Math.PI / 2, l: ZAPF.l, b: ZAPF.b, h: ZAPF.h, kiste: true, tank: 'zapf' }); }
  }
  return aus;
}
