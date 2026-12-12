// Feuerschein: die nächsten Brände an den Shader (client/nachtshader.mjs) geben, mit Flackern; nachts deutlich, tags schwach
import { nlFeuer, nlFeuerAn, FEUER_N } from './nachtshader.mjs';

export function feuerschein(quellen, x, z, dunkel, t) {
  const l = quellen.map(q => ({ q, d: Math.hypot(q.x - x, q.z - z) - q.r })).sort((a, b) => a.d - b.d).slice(0, FEUER_N);
  for (let i = 0; i < FEUER_N; i++) {
    const q = l[i]?.q, o = nlFeuer[i * 2], w = nlFeuer[i * 2 + 1];
    if (!q) { w.set(0, 1, 0, 0); continue; }
    const p = q.x * 0.37 + q.z * 0.53, fl = 0.82 + 0.11 * Math.sin(t * 11 + p) + 0.07 * Math.sin(t * 23 + p * 2.1);
    o.set(q.x, q.y, q.z, 0); w.set(q.s * fl * (0.22 + 0.78 * dunkel), q.r, 0, 0);
  }
  return l.length;
}
