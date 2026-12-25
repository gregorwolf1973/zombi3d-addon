// 0.99.101 Gesten über der laufenden Haltung: Granate werfen, von einer Explosion umgeworfen, knien (Verbinden, Wiederbeleben), durchs Fenster bzw. über die
// Barrikade klettern. Daten: daten/bewegung_ual.json (tools/ual_bewegung.mjs, Universal Animation Library, CC0), je Skelett einmal übertragen (wie lagewechsel.mjs)
// und nach Mixer und Waffenhaltung über die Knochen geblendet – die Figurendateien bleiben unverändert. Nur das Bild: Lage und Treffer bestimmt weiter der Server.
import * as THREE from 'three';
import { finde, fk, KIND } from './lagewechsel.mjs';

let quelle = null, laden = null;
export function gestenLaden(url = './daten/bewegung_ual.json') { return (laden ??= fetch(url).then(r => (r.ok ? r.json() : null)).then(d => (quelle = d)).catch(() => null)); }
export const gestenSetzen = d => { quelle = d; laden = Promise.resolve(d); };   // Tests/Werkzeuge

// ein: Einblenden (s); aus: Ausblenden (s); ober: nur Oberkörper (Beine laufen weiter); boden: Füße/Knie auf den Boden setzen; weg: so weit darf die Figur laufen, dann Abbruch (m)
export const GESTEN = {
  werfen: { clip: 'werfen', ein: 0.1, aus: 0.25, ober: true, boden: false },
  umgeworfen: { clip: 'umgeworfen', ein: 0.08, aus: 0.3, liegen: 0.5, auf: 0.9, boden: true, weg: 0.8 },
  knien: { clip: 'knien', ein: 0.25, aus: 0.25, boden: true, schleife: true, weg: 0.8 },
  klettern: { clip: 'klettern', ein: 0.12, aus: 0.15, boden: false, nach: 0.35 },
};
const KLETTER_HOCH = 0.55;   // m: so weit hebt die Figur zusätzlich zum Clip (Fensterbank)
const UNTEN = new Set(['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']);
const AUFLAGE = { LeftToeBase: 'ruhe', RightToeBase: 'ruhe', LeftFoot: 'ruhe', RightFoot: 'ruhe', LeftLeg: 0.06, RightLeg: 0.06, Hips: 0.115, Spine2: 0.13, Head: 0.1, LeftHand: 0.035, RightHand: 0.035 };

const cache = new WeakMap();
export function gestenFuer(szene) {
  if (!quelle || !szene) return null;
  if (cache.has(szene)) return cache.get(szene);
  let r = null;
  try { r = uebertragen(szene, quelle); } catch (e) { console.warn('Gesten: Übertragung fehlgeschlagen', e.message); }
  cache.set(szene, r); return r;
}
// liste: { name: { clip (Name in d.clips), boden } } – auch für den Alltag der Zivilisten (client/alltag.mjs)
export function uebertragen(szene, d, liste = GESTEN) {
  szene.updateMatrixWorld(true);
  const inv = szene.matrixWorld.clone().invert(), K = d.knochen, knoten = K.map(n => finde(szene, n));
  if (!knoten[0]) return null;
  const ruhe = new Map(), welt0 = o => { if (!ruhe.has(o)) { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); inv.clone().multiply(o.matrixWorld).decompose(p, q, s); ruhe.set(o, { p, q }); } return ruhe.get(o); };
  const basis = K.map((n, i) => {   // Angleichung (Knochen → Kind auf die Richtung der Quelle) · Ruhedrehung
    const o = knoten[i]; if (!o) return null;
    const kind = d.richtung[n] && (finde(szene, KIND[n]) ?? finde(szene, n + 'Middle1')), A = new THREE.Quaternion();
    if (kind) { const ist = welt0(kind).p.clone().sub(welt0(o).p); if (ist.lengthSq() > 1e-10) A.setFromUnitVectors(ist.normalize(), new THREE.Vector3(...d.richtung[n])); }
    return A.multiply(welt0(o).q);
  });
  const hoehe = welt0(knoten[0]).p.y; if (!(hoehe > 0.05)) return null;
  const radius = K.map((n, i) => (knoten[i] && AUFLAGE[n] !== undefined ? (AUFLAGE[n] === 'ruhe' ? Math.max(0.015, welt0(knoten[i]).p.y) : AUFLAGE[n] * hoehe) : null));
  const index = new Map(knoten.map((o, i) => [o, i]).filter(([o]) => o)), k = K.length, D = new THREE.Quaternion(), clips = {};
  for (const [art, g] of Object.entries(liste)) {
    const c = d.clips[g.clip], n = c.bilder, q = new Float32Array(n * k * 4), p = new Float32Array(n * 3);
    for (let f = 0; f < n; f++) {
      const W = basis.map((b, i) => { if (!b) return null; const o = (f * k + i) * 4; return D.set(c.q[o] / 1e4, c.q[o + 1] / 1e4, c.q[o + 2] / 1e4, c.q[o + 3] / 1e4).normalize().clone().multiply(b); });
      const hw = new THREE.Vector3(c.h[f * 3] / 1e4 * hoehe, c.h[f * 3 + 1] / 1e4 * hoehe, c.h[f * 3 + 2] / 1e4 * hoehe);
      let lage = fk(szene, knoten, index, W, hw);
      if (g.boden) { let tief = Infinity; radius.forEach((r, i) => { if (r !== null) tief = Math.min(tief, lage.get(knoten[i]).p.y - r); }); hw.y -= tief; lage = fk(szene, knoten, index, W, hw); }
      const el = lage.get(knoten[0].parent) ?? { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 };
      p.set(hw.clone().sub(el.p).applyQuaternion(el.q.clone().invert()).divideScalar(el.s || 1).toArray(), f * 3);
      knoten.forEach((b, i) => { if (b) lage.get(b).lq.toArray(q, (f * k + i) * 4); });
    }
    clips[art] = { n, fps: c.fps, dauer: c.dauer, abwurf: c.abwurf, q, p };
  }
  return { namen: K, clips };
}

// Geste an der Figur beginnen. o = { dauer (s, ganze Geste), ab (s im Clip), nach: { x, z } (Ziel beim Klettern) }; false: Figur kann nicht (kein Skelett, liegt)
export function gesteStarten(fig, art, o = {}) {
  const G = GESTEN[art], d = G && fig.daten && gestenFuer(fig.daten.szene);
  if (!d || !fig.mixer || fig.liegt || fig.anschlag || fig.anim === 'boden') return false;
  const c = d.clips[art], dauer = o.dauer ?? (G.auf ? c.dauer + G.liegen + G.auf : c.dauer - (o.ab ?? 0));
  fig.gst = { art, G, d, c, t: 0, dauer, schleife: !!G.schleife && o.dauer === undefined, ab: o.ab ?? 0, hoch: !!o.hoch, nach: o.nach ?? null, von: null, endet: null, w: fig.gst?.w ?? 0 };
  return true;
}
// ausblenden (Abbruch); art: nur diese Geste
export function gesteBeenden(fig, art) { const g = fig.gst; if (g && (!art || g.art === art) && g.endet === null) g.endet = g.t; }
// Abwurfzeit des Wurf-Clips (s) – so lange nach dem Tastendruck fliegt die eigene Granate los
export const abwurfZeit = () => quelle?.clips.werfen.abwurf ?? 0;

const _a = new THREE.Quaternion(), _p = new THREE.Vector3();
// jedes Bild nach der Waffenhaltung (figur.mjs haltungAnwenden)
export function gesteAnwenden(fig, dt) {
  const g = fig.gst; if (!g) return;
  const { G, c, d } = g; g.t += dt;
  if (fig.liegt || fig.anschlag || fig.anim === 'boden') return ende(fig);
  const ort = fig.gruppe.position; g.von ??= { x: ort.x, z: ort.z };
  if (G.weg && g.endet === null && Math.hypot(ort.x - g.von.x, ort.z - g.von.z) > G.weg) g.endet = g.t;
  const rest = g.dauer + (G.nach ?? 0);   // Klettern: kurz am Ziel bleiben, bis der Server die Figur dort meldet
  if (g.endet === null && !g.schleife && g.t > rest - G.aus) g.endet = g.t;
  if (g.endet !== null && g.t - g.endet >= G.aus) return ende(fig);
  const w = Math.min(1, g.t / G.ein) * (g.endet === null ? 1 : Math.max(0, 1 - (g.t - g.endet) / G.aus)); g.w = w;
  // Clip-Zeit: umgeworfen = fallen, liegen, rückwärts aufstehen; knien = Schleife; klettern = auf die Dauer gestreckt; sonst im Clip-Tempo
  let z = g.ab + g.t;
  if (G.auf) z = g.t <= c.dauer + G.liegen ? Math.min(c.dauer, g.t) : c.dauer * Math.max(0, 1 - (g.t - c.dauer - G.liegen) / G.auf);
  else if (G.schleife) z = g.t % c.dauer;
  else if (g.art === 'klettern') z = c.dauer * Math.min(1, g.t / g.dauer);
  const x = Math.max(0, Math.min(c.n - 1, z * c.fps)), f = Math.min(c.n - 2, Math.floor(x)), u = x - f, k = d.namen.length;
  const bones = g.knochen ??= (() => { const m = new Map(); fig.koerper.traverse(o => { if (o.isBone) m.set(o.name.replace(/^mixamorig:?/, ''), o); }); return d.namen.map(n => m.get(n)); })();
  bones.forEach((b, i) => {
    if (!b || (G.ober && UNTEN.has(d.namen[i]))) return;
    _a.fromArray(c.q, (f * k + i) * 4).slerp(_qb.fromArray(c.q, ((f + 1) * k + i) * 4), u);
    b.quaternion.slerp(_a, w);
  });
  if (!G.ober && bones[0]) bones[0].position.lerp(_p.fromArray(c.p, f * 3).lerp(_pb.fromArray(c.p, (f + 1) * 3), u), w);
  if (g.art === 'klettern' && g.nach) {   // über die Bank hinüber: von der Server-Lage zum Ziel (steht sie schon dort, ändert sich nichts)
    const s = Math.min(1, g.t / g.dauer), e = s * s * (3 - 2 * s);
    if (g.t > 0) fig.gruppe.rotation.y = Math.atan2(g.nach.x - g.von.x, g.nach.z - g.von.z);
    ort.x += (g.nach.x - ort.x) * e; ort.z += (g.nach.z - ort.z) * e; ort.y += Math.sin(Math.PI * s) * KLETTER_HOCH;
  }
  else if (g.art === 'klettern' && g.hoch) ort.y += Math.sin(Math.PI * Math.min(1, g.t / g.dauer)) * KLETTER_HOCH;   // 25.12. KI-Soldat: der Server bewegt ihn selbst durchs Fenster
  if (fig.waffenObjekt) { fig.waffenObjekt.visible = false; g.ohneWaffe = true; }
}
const _qb = new THREE.Quaternion(), _pb = new THREE.Vector3();
function ende(fig) { if (fig.gst?.ohneWaffe && fig.waffenObjekt) fig.waffenObjekt.visible = true; fig.gst = null; }
