// 0.58.0 Panzer der Bundeswehrposten fahren vor (Gregor): möglichst geradeaus in Richtung der Bedrohung, so weit der Weg frei ist – dann halten, feuern und rückwärts zurück.
// Reine Rechnung (Server server/militaer.mjs, Tests tests/panzerfahrt.test.mjs).
export const FAHRT = Object.freeze({
  marder: Object.freeze({ weit: 25, ab: 5, nah: 100, kasten: [3.4, 1.6] }),     // fährt vor, sobald `ab` Zombies näher als `nah` m sind
  leopard: Object.freeze({ weit: 12, ab: 15, nah: 100, kasten: [3.9, 1.9] }),   // seltener (große Wellen) und nur ein kurzes Stück
  tempo: 4, zurueck: 3, dreh: 0.9,       // m/s vor, m/s rückwärts, rad/s im Stand
  ruhig: 8, laengstens: 45, pause: 20,   // s: so lange ohne lohnendes Ziel bzw. höchstens vorn; s Pause danach
  mindest: 4,                            // m: kürzere Wege lohnen nicht
});
const winkel = a => Math.atan2(Math.sin(a), Math.cos(a));

// Freie Strecke (m) ab (x, z) in Richtung th für einen Kasten halbe Länge a, halbe Breite b; frei(x, z) = dort ist Platz
export function freieStrecke(x, z, th, a, b, weit, frei) {
  const s = Math.sin(th), c = Math.cos(th); let l = 0;
  for (let d = 0.5; d <= weit; d += 0.5) {
    for (const u of [-a, -a / 2, 0, a / 2, a]) for (const v of [-b, 0, b]) if (!frei(x + s * (d + u) + c * v, z + c * (d + u) - s * v)) return l;
    l = d;
  }
  return l;
}
// Fahrweg eines Postenpanzers f (Lage aus postenPanzer): { th, l } – bevorzugt nahe der Blickrichtung des Panzers, sonst die beste Richtung überhaupt
export function fahrweg(f, art, frei) {
  const F = FAHRT[art], [a, b] = F.kasten;
  const suche = grenz => { let best = { th: f.w, l: 0, wert: -Infinity }; for (let g = -grenz; g <= grenz; g += 5) { const th = f.w + g * Math.PI / 180, l = freieStrecke(f.x, f.z, th, a, b, F.weit, frei), wert = l - Math.abs(g) * 0.05; if (wert > best.wert) best = { th: winkel(th), l, wert }; } return best; };
  let w = suche(35); if (w.l < Math.min(8, F.weit)) { const x = suche(180); if (x.l > w.l + 3) w = x; }
  return { th: w.th, l: w.l };
}
