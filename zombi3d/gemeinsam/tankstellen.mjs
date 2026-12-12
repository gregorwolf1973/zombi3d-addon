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
// Stationen: [{ x, z, nx, nz, l, sicht, ry, ...tankAufbau }] – ringe: Hausumrisse (haeuser_grund.json), sj: strassen.json ({ strassen, orte })
export function tankStationen({ ringe, sj }) {
  const aus = [], liste = sj?.strassen ?? [];
  for (const o of sj?.orte ?? []) {
    if (o.art !== 'tankstelle') continue;
    let ring = ringe.find(r => imRing(r, o.x, o.z)) ?? null, bd = 20;
    if (!ring) for (const r of ringe) { const [mx, mz] = mitte(r), d = Math.hypot(mx - o.x, mz - o.z); if (d < bd) { bd = d; ring = r; } }
    if (!ring || aus.some(s => s.ring === ring)) continue;
    const f = fassaden(ring, liste, ringe)[0]; if (!f) continue;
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
    for (const s of st.saeulen) { const [x, z] = tankWelt(st, s.x, s.z); aus.push({ x, z, w: st.ry + Math.PI / 2, l: SAEULE.b, b: SAEULE.b, h: SAEULE.h, kiste: true, tank: 'saeule' }); }
    for (const p of st.zapf) { const [x, z] = tankWelt(st, p.x, p.z); aus.push({ x, z, w: st.ry + Math.PI / 2, l: ZAPF.l, b: ZAPF.b, h: ZAPF.h, kiste: true, tank: 'zapf' }); }
  }
  return aus;
}
