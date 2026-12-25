// 24.12. Gregor zur Leopard-Bergung: „Der Leo steht mitten auf der Straße, er sollte entweder festgefahren im Schlamm stecken oder beschädigt sein, z. B. eine Kette fehlt.“
// Beides: neben der Straße eingesunken (TEIL.FEST) in einem aufgewühlten Schlammloch, die rechte Kette ist gerissen (TEIL.KETTE) und liegt hinter ihm.
// Loch und Kette bleiben liegen, wenn der Büffel ihn herauszieht. Aufgerufen von client/fahrzeugdarstellung.mjs; Werte vom Server (server/auftraege.mjs bergen).
import { mergeGeometries as zusammen } from './lib/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';

export const FEST = Object.freeze({ tief: 0.36, nick: 0.05, roll: 0.075, hoch: 1.6 });   // m eingesunken, Bug höher (rad), zur Seite der gerissenen Kette (rad), s zum Herausziehen
const HX = 4.2, Z0 = -8.4, Z1 = 5.7, R = 0.3, SPUR = 1.55, KETTE_B = 0.34, WANNE = [-4.9, 2.9];   // halbe Breite, hinten, vorn (m, Fahrzeugrahmen), Raster; Kettenmitte, halbe Kettenbreite, Wanne hinten/vorn
const hash = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
const rausch = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const falte = m => { const t = ((m / 2.4) % 2 + 2) % 2; return t > 1 ? 2 - t : t; };   // gespiegelt gekachelt: Knicke liegen auf dem Raster (2,4 m = 8 × 0,3 m)

// Höhe des Schlamms über dem Gelände im Fahrzeugrahmen (u quer, v längs) und Deckung 0…1; s = Saat
export function lochProfil(u, v, s = 0) {
  const n1 = rausch(u * 0.7 + s, v * 0.7), n2 = rausch(u * 2.1 + 7 + s, v * 2.1), au = Math.abs(u);
  const spur = 1 - glatt(KETTE_B, KETTE_B + 0.3, Math.abs(au - SPUR));                      // Kettenrinne
  const wall = Math.exp(-(((au - SPUR - KETTE_B - 0.45) / 0.34) ** 2)) * glatt(WANNE[0] - 1.2, WANNE[0] + 0.8, v) * (1 - glatt(WANNE[1] + 0.2, WANNE[1] + 1.6, v));   // neben den Ketten hochgequollen
  const heck = Math.exp(-(((v - WANNE[0] + 0.7) / 0.55) ** 2)) * (1 - glatt(1.6, 2.6, au));   // hinter dem Heck aufgeschoben
  const rand = 1 - glatt(0.62, 1, Math.hypot(u / HX, v > 0 ? v / Z1 : v / -Z0) + (n1 - 0.5) * 0.42);
  return { h: 0.03 + (0.09 * n1 + 0.06 * n2) * (1 - spur) + (0.26 + 0.12 * n2) * wall + (0.22 + 0.1 * n1) * heck, deck: rand, spur, nass: Math.max(spur * 0.95, 0.55 * n1 + 0.25) };
}

let STOFF = null, GLIED = null, STAHL = null;
function stoffe() {
  if (STOFF) return;
  const lade = (n, srgb) => { if (typeof document === 'undefined') return null; const t = new THREE.TextureLoader().load(`welt/texturen/schlamm_${n}_k.webp`); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  STOFF = new THREE.MeshStandardMaterial({ name: 'schlammloch', map: lade('c', true), normalMap: lade('n', false), normalScale: new THREE.Vector2(1.3, 1.3), vertexColors: true, transparent: true, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  STAHL = new THREE.MeshStandardMaterial({ name: 'kettenglied', color: 0x35302a, roughness: 0.75, metalness: 0.45 });
  // Kettenglied der Leopard-Kette: zwei Körper mit Gummipolstern, dazwischen der Führungszahn, außen die Endverbinder
  GLIED = zusammen([[0.27, 0.07, 0.135, -0.16, 0], [0.27, 0.07, 0.135, 0.16, 0], [0.2, 0.03, 0.09, -0.16, -0.045], [0.2, 0.03, 0.09, 0.16, -0.045], [0.05, 0.13, 0.08, 0, 0.075], [0.06, 0.05, 0.05, 0, 0], [0.035, 0.05, 0.165, -0.31, 0], [0.035, 0.05, 0.165, 0.31, 0]].map(([b, h, t, x, y]) => new THREE.BoxGeometry(b, h, t).translate(x, y, 0)));
}
// f = { x, z, w }; g = gelaende; kette: gerissene Kette dazulegen
export function schlammlochBauen(scene, g, f, { loch = true, kette = true } = {}) {
  stoffe();
  const gr = new THREE.Group(); gr.name = 'schlammloch'; gr.position.set(f.x, g.terrainAn(f.x, f.z), f.z); gr.rotation.y = f.w;
  const s = Math.sin(f.w), c = Math.cos(f.w), saat = hash(Math.round(f.x), Math.round(f.z)) * 50, boden = (u, v) => g.terrainAn(f.x + u * c + v * s, f.z - u * s + v * c) - gr.position.y;
  if (loch) {
    const nu = Math.round(2 * HX / R), nv = Math.round((Z1 - Z0) / R), pos = [], uv = [], farbe = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = -HX + i * R, v = Z0 + j * R, p = lochProfil(u, v, saat), hell = 0.95 - 0.62 * p.nass;
      pos.push(u, boden(u, v) + 0.015 + p.h * Math.min(1, p.deck * 1.6), v); uv.push(0.006 + falte(u + HX) * 0.488, 0.506 + falte(v - Z0) * 0.488); farbe.push(hell * 0.46, hell * 0.45, hell * 0.36, glatt(0.02, 0.35, p.deck));   // 24.12. dunkelbraun wie der Boden ringsum (vorher rosa)
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; if (farbe[a * 4 + 3] + farbe[b * 4 + 3] + farbe[d * 4 + 3] + farbe[e * 4 + 3] > 0) idx.push(a, d, b, b, d, e); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 4)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, STOFF); m.receiveShadow = true; m.renderOrder = 1; gr.add(m);
  }
  if (kette) {   // rechte Kette (−u): vom hinteren Rad in einem Bogen nach hinten außen, die letzten Glieder verdreht
    const n = 46, im = new THREE.InstancedMesh(GLIED, STAHL, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), eins = new THREE.Vector3(1, 1, 1); im.castShadow = im.receiveShadow = true;
    let u = -SPUR, v = -3.6, w = Math.PI;
    for (let i = 0; i < n; i++) {
      const h = boden(u, v) + (loch ? lochProfil(u, v, saat).h * Math.min(1, lochProfil(u, v, saat).deck * 1.6) : 0) + 0.05, kipp = i > n - 5 ? (i - n + 5) * 0.12 : 0;
      M.compose(new THREE.Vector3(u, h + kipp * 0.12, v), q.setFromEuler(e.set((hash(i, 3) - 0.5) * 0.12, w, kipp + (hash(i, 9) - 0.5) * 0.08, 'YXZ')), eins); im.setMatrixAt(i, M);
      w += i < 14 ? 0.012 : i < 30 ? 0.05 : -0.045; u += Math.sin(w) * 0.165; v += Math.cos(w) * 0.165;
    }
    im.computeBoundingSphere(); gr.add(im);
  }
  scene.add(gr); return gr;
}
export function schlammlochWeg(gr) { gr?.parent?.remove(gr); gr?.traverse?.(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); }); }

// je Bild: Lage des Fahrzeugs (Einsinken) und Loch dazu; o = Darstellungsobjekt, teile = Netzfeld
export function festSchritt(o, f, { FESTBIT, KETTEBIT, scene, gelaende, dt, sichtbar }) {
  const fest = !!(f.teile & FESTBIT), ab = !!(f.teile & KETTEBIT);
  if (ab !== !!o.ketteAb) { o.ketteAb = ab; o.ketteNeu = true; }
  if (o.ketteNeu || (ab && o.fern && !o.ketteFern)) { for (const m of [o.klon, o.fern]) { const k = m?.getObjectByName('kette_r'); if (k) k.visible = !ab; } o.ketteNeu = false; o.ketteFern = !!o.fern; }
  if ((fest || ab) && sichtbar && (!o.loch || Math.hypot(o.loch.position.x - f.x, o.loch.position.z - f.z) > 1) && !f.zug) { schlammlochWeg(o.loch); o.loch = schlammlochBauen(scene, gelaende, f, { loch: fest, kette: ab }); }
  if (o.festW === undefined) o.festW = fest ? 1 : 0;
  o.festW += Math.max(-dt / FEST.hoch, Math.min(dt / 0.4, (fest ? 1 : 0) - o.festW));
  if (o.festW > 0) { const w = o.festW * o.festW * (3 - 2 * o.festW); o.g.position.y -= FEST.tief * w; o.g.rotation.x -= FEST.nick * w; o.g.rotation.z += FEST.roll * w; }
}
