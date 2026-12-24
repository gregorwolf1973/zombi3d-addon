// 23.12. Innenräume an der Dachfläche teilen (gemeinsam/dachschnitt.mjs): der Teil unter dem Dach ist immer zu sehen, der Teil darüber nur, wenn man selbst im Haus ist.
import * as THREE from 'three';
import { dachFeld, DACH_LUFT } from '../gemeinsam/dachschnitt.mjs';
import { imPolygon, randAbstand } from '../gemeinsam/kollision.mjs';

const GROB = 1.5, FEIN = 0.2, EBEN = 0.012, AUSSEN = 0.02;   // m: ab dieser Kantenlänge wird ein Dreieck geprüft bzw. in jedem Fall gerade durchgeschnitten (über einer ebenen Dachfläche schon ab GROB: Abweichung < EBEN); so weit bleibt die Schräge im Umriss
const kante = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const misch = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Dreieck [a, b, c] (Ecken als Zahlenreihen, vorn x y z) nach s teilen: 'u' = alles s ≤ 0, 'o' = alles s > 0, sonst [[Dreiecke u], [Dreiecke o]]
function zerlegen(a, b, c, s) {
  const ab = kante(a, b), bc = kante(b, c), ca = kante(c, a), l = Math.max(ab, bc, ca);
  if (l <= GROB * GROB) {
    const w = [a, b, c, misch(a, b, 0.5), misch(b, c, 0.5), misch(c, a, 0.5)].map(s), n = w.filter(v => v > 0).length;
    if (!n) return 'u'; if (n === 6) return 'o';
    const eben = (i, j, m) => Math.abs(w[m] - (w[i] + w[j]) / 2) < EBEN;
    if (l <= FEIN * FEIN || (eben(0, 1, 3) && eben(1, 2, 4) && eben(2, 0, 5))) {   // klein genug oder eine ebene Dachfläche: gerade Kante; wo das niedrige Dach endet (−∞), knapp am hohen Teil (dahinter liegt die Fassade)
      const e = [a, b, c], v = w.slice(0, 3).map(q => (q === -Infinity ? -0.02 : q)), u = [], o = [];
      for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; (v[i] > 0 ? o : u).push(e[i]); if (v[i] > 0 !== v[j] > 0) { const m = misch(e[i], e[j], v[i] / (v[i] - v[j])); u.push(m); o.push(m); } }
      const faecher = p => { const l = []; for (let i = 1; i + 1 < p.length; i++) l.push([p[0], p[i], p[i + 1]]); return l; };
      return !o.length ? 'u' : !u.length ? 'o' : [faecher(u), faecher(o)];
    }
  }
  const [p, q, r] = l === ab ? [a, b, c] : l === bc ? [b, c, a] : [c, a, b], m = misch(p, q, 0.5), t1 = [p, m, r], t2 = [m, q, r], e1 = zerlegen(...t1, s), e2 = zerlegen(...t2, s);
  if (e1 === e2 && typeof e1 === 'string') return e1;
  const u = [], o = []; for (const [e, t] of [[e1, t1], [e2, t2]]) if (e === 'u') u.push(t); else if (e === 'o') o.push(t); else { u.push(...e[0]); o.push(...e[1]); }
  return [u, o];
}

// Geometrie → [Teil s ≤ 0 | null, Teil s > 0 | null] (unveränderte Geometrie, wenn alles auf einer Seite liegt); s(ecke) mit ecke = [x, y, z, …]
export function teilen(geo, s, sicher = null) {
  const namen = Object.keys(geo.attributes), A = namen.map(n => geo.attributes[n]), n = geo.index ? geo.index.count : geo.attributes.position.count, U = [], O = [];
  if (namen[0] !== 'position') { namen.splice(namen.indexOf('position'), 1); namen.unshift('position'); A.splice(0, A.length, ...namen.map(k => geo.attributes[k])); }
  const ecke = i => { const k = geo.index ? geo.index.getX(i) : i, e = []; for (const a of A) for (let j = 0; j < a.itemSize; j++) e.push(a.getComponent(k, j)); return e; };
  for (let i = 0; i < n; i += 3) {
    const t = [ecke(i), ecke(i + 1), ecke(i + 2)]; if (sicher?.(t)) { U.push(t); continue; }
    const e = zerlegen(...t, s); if (e === 'u') U.push(t); else if (e === 'o') O.push(t); else { U.push(...e[0]); O.push(...e[1]); }
  }
  if (!O.length) return [geo, null]; if (!U.length) return [null, geo];
  const bauen = l => {
    const g = new THREE.BufferGeometry(); let ab = 0;
    namen.forEach((name, q) => { const k = A[q].itemSize, w = new Float32Array(l.length * 3 * k); let z = 0; for (const t of l) for (const e of t) for (let j = 0; j < k; j++) w[z++] = e[ab + j]; g.setAttribute(name, new THREE.BufferAttribute(w, k)); ab += k; });
    return g;
  };
  const erg = [bauen(U), bauen(O)]; geo.dispose(); return erg;
}

// Innenraum-Geometrie am Dach teilen: [unter dem Dach | null, darüber | null]
export function amDachTeilen(plan, geo) {
  const f = dachFeld(plan); if (!f) return [geo, null];
  return teilen(geo, e => e[1] - f(e[0], e[2]) + DACH_LUFT, t => Math.max(t[0][1], t[1][1], t[2][1]) < f.unten - DACH_LUFT);
}

// Dachschräge: Innenseite der niedrigen Dachflächen im Umriss des Hauses (von draußen durchs Fenster sähe man sonst durch das einseitige Dach in den Himmel); oben = Deckenhöhe
export function schraegenGeometrie(plan, oben, ton) {
  const f = dachFeld(plan); if (!f) return null;
  const p = [], d = plan.dt; for (let i = 0; i + 8 < d.length; i += 9) {   // Unterseite: die Ecken so ordnen, dass die Normale nach unten zeigt
    const t = [[d[i], d[i + 1], d[i + 2]], [d[i + 3], d[i + 4], d[i + 5]], [d[i + 6], d[i + 7], d[i + 8]]], ny = (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]);
    for (const e of ny > 0 ? [t[0], t[2], t[1]] : t) p.push(e[0], e[1] - DACH_LUFT * 0.6, e[2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const [u, o] = teilen(g, ([x, y, z]) => { const r = randAbstand(plan.ring, x, z); return Math.max((imPolygon(plan.ring, x, z) ? -r : r) + AUSSEN, y - oben, y - f(x, z) - 0.01); }); o?.dispose();
  if (!u) return null;
  const q = u.attributes.position, uv = new Float32Array(q.count * 2), c = new Float32Array(q.count * 3);
  for (let i = 0; i < q.count; i++) { uv[i * 2] = q.getX(i) * 0.4; uv[i * 2 + 1] = q.getZ(i) * 0.4; c.set(ton, i * 3); }
  u.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); u.setAttribute('color', new THREE.BufferAttribute(c, 3)); u.computeVertexNormals(); return u;
}
// Ragt ein Möbelstück über das Dach? (Mitte und vier Ecken der Oberkante; b, t = Maße, w = Drehung)
export function ragtUeber(plan, x, z, w, b, t, oben) {
  const f = dachFeld(plan); if (!f || oben < f.unten - DACH_LUFT) return false;
  const c = Math.cos(w), s = Math.sin(w);
  return [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].some(([i, j]) => { const u = i * b / 2, v = j * t / 2; return oben > f(x + c * u + s * v, z - s * u + c * v) - DACH_LUFT; });
}
