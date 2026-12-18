// 16.12. Rathaus Geretsried (Karl-Lederer-Platz 1) nach Gregors Bildern (Foto vom Platz, Zeichnung der Giebelseite): EIN Fassadenplan für die geschnittenen Wände und echten Fenster
// (tools/rathaus_bauen.mjs schreibt sie in welt/kacheln und haeuser_inst.bin) und für die Zierteile davor (client/rathaus.mjs). Kanten = Nummern im Grundriss (haeuser_grund.json),
// s = Meter ab der ersten Ecke der Kante. Achsen gleichmäßig verteilt; am Ende mit Eckquadern bleibt mehr Platz.
export const RATHAUS = 'DEBY_LOD2_4532996';
export const RH = Object.freeze({
  g: -2.14, b: 1.15, h: 1.6, rahmen: 0.2, laden: 0.52,   // Boden, Fenster, gelbe Umrahmung, Breite eines Ladens
  eg: -0.69, og: 3.01, og2: 6.26, dach: 6.3,             // Fensterbrüstungen: Erdgeschoss, 1. OG, 2. OG im Giebel, kleine Dachfenster unter der Traufe
  turm: 1, vorbau: [5, 6, 7], tuerAchse: 6,
});
const reihe = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * (n > 1 ? i / (n - 1) : 0.5));
// Kante → Achsen; dach: kleine Fenster unter der Traufe
const ACHSEN = {   // Kante 12 (Westgiebel) ist vom Nachbarhaus verdeckt
  3: { s: reihe(1.6, 7.8, 3), dach: true }, 23: { s: reihe(2.35, 19.0, 6), dach: true }, 10: { s: reihe(1.6, 30.6, 11), tuer: RH.tuerAchse },
  4: { s: [2.25, 4.95], og2: [4.95] }, 8: { s: [1.3, 4.0], og2: [1.3] }, 22: { s: [1.9, 4.9, 8.1], og2: [1.9, 4.9] },
  19: { s: reihe(1.7, 18.3, 6), eg: [22.6] }, 18: { s: reihe(1.6, 16.5, 6) }, 16: { s: [1.63] }, 14: { s: [2.35, 6.1, 9.9] }, 21: { s: [2.55], nurEg: true }, 20: { s: [2.11], nurEg: true },
};
export function kante(ring, k) {
  const a = ring[k], b = ring[(k + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L; let A = 0;
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; A += p[0] * q[1] - q[0] * p[1]; }
  const u = A < 0 ? -1 : 1, nx = u * dz, nz = -u * dx; return { k, x: a[0], z: a[1], dx, dz, nx, nz, L, P: (s, ab = 0) => [a[0] + dx * s + nx * ab, a[1] + dz * s + nz * ab] };
}
// → [{ k, s, x, z, nx, nz, y (Brüstung), b, h, bogen, laden, klein }]
export function rathausFenster(ring) {
  const aus = [], ein = (K, s, y, o = {}) => { const [x, z] = K.P(s); aus.push({ k: K.k, s, x, z, nx: K.nx, nz: K.nz, y, b: RH.b, h: RH.h, giebel: K.k === 4 || K.k === 8, bogen: false, laden: true, klein: false, ...o }); };
  for (const [k, A] of Object.entries(ACHSEN)) {
    const K = kante(ring, +k);
    A.s.forEach((s, i) => {
      if (A.tuer !== i) ein(K, s, RH.eg);
      if (!A.nurEg) ein(K, s, RH.og, { bogen: true });
      if (A.dach) ein(K, s, RH.dach, { b: 0.8, h: 0.36, laden: false, klein: true });
    });
    for (const s of A.eg ?? []) ein(K, s, RH.eg);   // niedriger Anbau am Nordende
    for (const s of A.og2 ?? []) ein(K, s, RH.og2, { h: 1.3 });
  }
  // Mittelachse der Giebelseite über dem Vorbau (liegt auf der verlängerten Kante 4)
  const M = kante(ring, 4), m = RH_MITTE; ein(M, m, 3.6, { h: 1.01, bogen: true }); ein(M, m, RH.og2, { h: 1.3 });
  const T = kante(ring, RH.turm); ein(T, T.L / 2, RH.og, { b: 1.0, bogen: true });
  return aus;
}
export const RH_MITTE = 7.67;   // Mitte des Südgiebels ab Ecke 4
