// 23.12. Gregor („da sollte der Strommast aber auch ganz am Boden liegen“): Lage umgestürzter Holzmasten (client/kriegsschaden.mjs masten), rein rechnerisch.
// Bisher kippten sie um einen festen Winkel um den Fuß; das Ende hing 0,6–1,9 m in der Luft, bei abgeknickten noch höher.
// boden(x, z) → Höhe; fall = Fallrichtung (rad, 0 = +z); L = Länge (m). Rückgabe { y, kipp }: Höhe des Fußes und Kippwinkel aus der Senkrechten.
const DICK = 0.09;   // Achse so hoch über dem Boden: Halbmesser 0,10–0,13 m, sinkt also ein wenig ein

// ganzer Mast liegt: ein starrer Balken ruht auf den zwei höchsten Stellen beiderseits seiner Mitte (obere Hülle des Bodens), nichts sticht hindurch
export function mastLiegt(boden, x, z, fall, L, n = 24) {
  let W = L, o = null;   // W: waagerechte Länge, wird bei schräger Lage kürzer
  for (let runde = 0; runde < 4; runde++) {
    const h = []; for (let i = 0; i <= n; i++) { const d = W * i / n; h.push(boden(x + Math.sin(fall) * d, z + Math.cos(fall) * d)); }
    let best = null;
    for (let i = 0; i <= n / 2; i++) for (let j = Math.floor(n / 2) + 1; j <= n; j++) {
      const s = (h[j] - h[i]) / (j - i), mitte = h[i] + s * (n / 2 - i); if (!best || mitte > best.mitte) best = { mitte, s, a: h[i] - s * i };
    }
    const w = Math.atan(best.s * n / W); o = { y: best.a + DICK, kipp: Math.PI / 2 - w }; W = L * Math.cos(w);
  }
  return o;
}

// abgeknickt: das obere Stück hängt noch am Stumpf (Bruchstelle auf Höhe y), seine Spitze liegt auf dem Boden
export function mastGeknickt(boden, x, z, fall, L, y) {
  let kipp = Math.PI / 2;
  for (let i = 0; i < 6; i++) { const d = Math.sin(kipp) * L, ab = y - boden(x + Math.sin(fall) * d, z + Math.cos(fall) * d) - DICK; kipp = Math.PI / 2 + Math.asin(Math.max(-0.9, Math.min(0.9, ab / L))); }
  return { y, kipp };
}

// Fallrichtung, in der auf ganzer Länge nichts im Weg steht (Haus, Auto, Baum): erst die gewünschte, dann leicht gedreht, dann zur anderen Seite; null = nirgends Platz
export function mastPlatz(blockiert, x, z, fall, L) {
  for (const seite of [0, Math.PI]) for (const dw of [0, 0.35, -0.35, 0.7, -0.7]) {
    const w = fall + seite + dw; let frei = true;
    for (let d = 0.8; d <= L && frei; d += 0.35) frei = !blockiert(x + Math.sin(w) * d, z + Math.cos(w) * d, 0.2);
    if (frei) return w;
  }
  return null;
}
