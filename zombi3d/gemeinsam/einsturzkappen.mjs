// 25.12. Teil von gemeinsam/einsturz.mjs, eigene Datei ohne weitere Abhängigkeiten (gemeinsam/innenwelt.mjs braucht nur das)
// Wandstücke (gemeinsam/innenstuecke.mjs) an den Bruchkanten abschneiden
export const STUMPF = 1.9, STUMPF_AB = 7;   // m: so weit bleiben die Längswände im Erdgeschoss an der Bruchkante stehen; Mindestbreite der Lücke dafür
export function stueckeKappen(liste, E, stumpf = false) {
  if (!E) return liste; const { A } = E.T, aus = [];
  for (const s of liste) {
    const u = s.cx * A.ux + s.cz * A.uz, k = s.ux * A.ux + s.uz * A.uz;
    if (Math.abs(k) < 0.05) { if (!E.streifen.some(([a, b]) => u > a && u < b)) aus.push(s); continue; }
    let teile = [[-s.hl, s.hl]]; const v = -s.cx * A.uz + s.cz * A.ux, rest = stumpf && Math.min(Math.abs(v - A.v0), Math.abs(v - A.v1)) < 0.5 ? STUMPF - 0.15 : 0;
    for (let [a, b] of E.streifen) { if (rest && Math.min(b, A.u1) - Math.max(a, A.u0) >= STUMPF_AB) { a += rest; b -= rest; } let p = (a - u) / k, q = (b - u) / k; if (p > q) [p, q] = [q, p]; teile = teile.flatMap(([x, y]) => (q <= x || p >= y ? [[x, y]] : [[x, p], [q, y]].filter(t => t[1] - t[0] > 0.05))); }
    if (teile.length === 1 && teile[0][0] === -s.hl && teile[0][1] === s.hl) { aus.push(s); continue; }
    for (const [x, y] of teile) { const m = (x + y) / 2, n = { ...s, cx: s.cx + s.ux * m, cz: s.cz + s.uz * m, hl: (y - x) / 2 }; if (s.fe) { n.fe = s.fe.map(f => [Math.max(x, f[0]) - m, Math.min(y, f[1]) - m, ...f.slice(2)]).filter(f => f[1] - f[0] > 0.05); if (!n.fe.length) delete n.fe; } aus.push(n); }
  }
  return aus;
}
