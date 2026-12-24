// Baummodelle stutzen (0.33.0, Client und tools/baum_messen.mjs): tief angesetzte Äste und Laubkarten, durch die man laufen würde (ohne Kollision), fallen weg.
// Ein Modellteil besteht aus zusammenhängenden Stücken (Eckpunkte am selben Ort verschweißt). Das Stück, das am Boden beginnt, ist der Stamm und bleibt immer;
// jedes andere, das unter AST_UNTEN (Anteil der Baumhöhe) beginnt, entfällt. Beim kleinsten Baum der Karte (5,5 m) beginnt die Krone damit über Kopfhöhe.
export const AST_UNTEN = 0.32;
const BODEN = 0.05, SCHWEISS = 0.004;   // Anteil der Höhe: Stamm beginnt darunter; m (Modell): so nah gelten Eckpunkte als derselbe

// pos(i) → [x, y, z] in Modellkoordinaten, index = Eckpunkt-Nummern der Dreiecke; yUnten/hoehe = Fuß und Höhe des ganzen Baums.
// Rückgabe: { index (behaltene Dreiecke), stamm (Dreiecke der Stücke, die am Boden beginnen) }
// laub = true (22.12., Ultra-Bäume): nur Laubkarten – keine bleibt als „Stamm“ stehen, jede unter `grenze` entfällt
export function stutzen(pos, index, yUnten, hoehe, grenze = AST_UNTEN, laub = false) {
  const eltern = [], nachOrt = new Map(), ecke = new Map();
  const wurzel = k => { while (eltern[k] !== k) k = eltern[k] = eltern[eltern[k]]; return k; };
  const punkt = i => {
    let k = ecke.get(i); if (k !== undefined) return k;
    const q = pos(i).map(v => Math.round(v / SCHWEISS)).join(',');
    k = nachOrt.get(q); if (k === undefined) { k = eltern.length; eltern.push(k); nachOrt.set(q, k); }
    ecke.set(i, k); return k;
  };
  for (let t = 0; t < index.length; t += 3) { const a = punkt(index[t]), b = punkt(index[t + 1]), c = punkt(index[t + 2]); eltern[wurzel(b)] = wurzel(a); eltern[wurzel(c)] = wurzel(a); }
  const tief = new Map();   // Stück → tiefster Punkt (Anteil der Höhe)
  for (let t = 0; t < index.length; t += 3) { const s = wurzel(punkt(index[t])); for (let k = 0; k < 3; k++) tief.set(s, Math.min(tief.get(s) ?? Infinity, (pos(index[t + k])[1] - yUnten) / hoehe)); }
  const aus = [], stamm = [];
  for (let t = 0; t < index.length; t += 3) {
    const u = tief.get(wurzel(punkt(index[t])));
    if ((laub || u >= BODEN) && u < grenze) continue;
    aus.push(index[t], index[t + 1], index[t + 2]); if (u < BODEN) stamm.push(index[t], index[t + 1], index[t + 2]);
  }
  return { index: aus, stamm };
}
