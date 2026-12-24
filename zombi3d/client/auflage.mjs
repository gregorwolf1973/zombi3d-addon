// 22.12. Gregor (Pkt 0506): „da schwebt ein Balken“ – lange flache Teile liegen jetzt AUF dem Boden: Neigung längs (a, um die Querachse) und quer (c) aus der
// Bodenhöhe an beiden Enden und Seiten (Drehfolge 'YXZ', Länge längs der lokalen z-Achse). Wölbt sich der Boden über die Verbindungslinie der Enden (Trichterrand,
// Grabenkante), liegt das Teil auf der Wölbung und die Enden höben ab → kürzer versuchen, sonst null (weglassen). Eine Mulde darunter wird nur knapp überbrückt.
export const AUFLAGE = { buckel: 0.14, mulde: 0.07, steil: 0.55, kuerzer: [1, 0.7, 0.5] };
export function auflegen(H, x, z, w, l, b) {
  for (const k of AUFLAGE.kuerzer) {
    const L = l * k, sx = Math.sin(w) * L / 2, sz = Math.cos(w) * L / 2, qx = Math.cos(w) * b / 2, qz = -Math.sin(w) * b / 2;
    const hA = H(x - sx, z - sz), hB = H(x + sx, z + sz), hL = H(x - qx, z - qz), hR = H(x + qx, z + qz);
    let buckel = 0, mulde = 0;
    for (const t of [0.25, 0.5, 0.75]) { const d = H(x - sx + 2 * sx * t, z - sz + 2 * sz * t) - (hA + (hB - hA) * t); buckel = Math.max(buckel, d); mulde = Math.max(mulde, -d); }
    const a = Math.atan2(hA - hB, L), c = Math.atan2(hR - hL, b);
    if (buckel > AUFLAGE.buckel || mulde > AUFLAGE.mulde || Math.abs(a) > AUFLAGE.steil || Math.abs(c) > AUFLAGE.steil) continue;
    return { y: (hA + hB) / 2 + buckel * 0.4, a, c, l: L, hA, hB };   // auf einem flachen Buckel: Mitte etwas eingesunken, Enden höchstens ~8 cm darüber
  }
  return null;
}
