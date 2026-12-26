// 26.12. Mulden der Handgranaten (Server: server/einschlag.mjs mulde, Nachricht 'bum' { m: [[x, z in cm, Saat]] }): dunkle Vertiefung mit aufgeworfenem Erdrand und Klümpchen, rund 1 m breit.
// Das Trichternetz (client/erdwerke.mjs, Gitter 0,4 m) ist dafür zu grob, und das Gelände bleibt, wie es ist: Das Netz liegt auf dem Boden, die Tiefe entsteht durch Schattierung – die
// Normalen stammen von einer echten Schüssel (TIEF m), die gezeichnete Mitte liegt nur knapp über dem Boden, der Rand wirklich höher. Alle Mulden zusammen sind ein Zeichenaufruf.
import * as THREE from 'three';
import { mulberry32 as folge } from '../gemeinsam/zufall.mjs';
import { MULDE } from '../gemeinsam/mulde.mjs';

const RING = [0, 0.14, 0.27, 0.38, 0.47, 0.56, 0.66, 0.8, 1], N = 22, TIEF = 0.15;
const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wulst = u => 0.055 * Math.exp(-(((u - 0.54) / 0.13) ** 2));                             // m, aufgeworfener Rand (u: Anteil von MULDE.aussen)
const ideal = u => wulst(u) * 1.6 - TIEF * (1 - glatt(0.05, 0.5, u));                          // Form, aus der die Normalen kommen
function geometrie() {
  const r = folge(4711), pos = [], nor = [], far = [], idx = [], R = MULDE.aussen, c = new THREE.Color(), n = new THREE.Vector3();
  const beul = Array.from({ length: N }, (_, i) => 1 + 0.1 * Math.sin(i / N * 6.283 * 3 + 1) + 0.07 * Math.sin(i / N * 6.283 * 5) + (r() - 0.5) * 0.08);
  const dazu = (x, y, z, nx, ny, nz, u, a, hell) => { pos.push(x, y, z); n.set(nx, ny, nz).normalize(); nor.push(n.x, n.y, n.z); c.setHex(0x2b2219).lerp(new THREE.Color(0x5d4a35), glatt(0.15, 0.6, u)).multiplyScalar(hell); far.push(c.r, c.g, c.b, a); };
  for (const [k, u] of RING.entries()) for (let i = 0; i < N; i++) {
    const w = i / N * 6.283185, f = 1 + (beul[i] - 1) * glatt(0.1, 0.5, u), d = u * R * f, st = (ideal(u + 0.02) - ideal(Math.max(0, u - 0.02))) / ((Math.min(u, 0.02) + 0.02) * R);
    dazu(Math.cos(w) * d, 0.008 + wulst(u) * (0.75 + 0.5 * r()), Math.sin(w) * d, -Math.cos(w) * st, 1, -Math.sin(w) * st, u, 1 - glatt(0.62, 0.98, u + (r() - 0.5) * 0.1), 0.85 + 0.3 * r());
    if (k) { const a = (k - 1) * N + i, b = (k - 1) * N + (i + 1) % N, e = k * N + i, g = k * N + (i + 1) % N; idx.push(a, b, e, b, g, e); }
  }
  for (let q = 0; q < 26; q++) {   // Erdklümpchen auf und vor dem Rand
    const w = r() * 6.283, d = R * (0.5 + r() * 0.75), g = 0.009 + r() * r() * 0.022, x = Math.cos(w) * d, z = Math.sin(w) * d, y = wulst(d / R) + g * 0.3, v = pos.length / 3, hell = 0.75 + r() * 0.5;
    for (const [a, b, e] of [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0]]) dazu(x + a * g * (0.8 + r() * 0.5), y + (b ? g * 0.8 : -g * 0.3), z + e * g * (0.8 + r() * 0.5), a, b + 0.35, e, 0.5, 1, hell);
    for (let i = 0; i < 4; i++) idx.push(v + i, v + 4, v + (i + 1) % 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(far, 4)); geo.setIndex(idx);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 * 2 }, (_, i) => pos[(i >> 1) * 3 + (i & 1 ? 2 : 0)] / 0.55 + 0.5), 2));
  return geo;
}

// krümelige Erde statt eines glatten Verlaufs: helle und dunkle Körner, einmal gerechnet
function erdbild() {
  const n = 128, r = folge(99), b = new Uint8Array(n * n * 4), w = new Float32Array(n * n).fill(0.8);
  for (let q = 0; q < 1500; q++) { const x = r() * n, y = r() * n, R = 0.8 + r() * r() * 5, h = (r() - 0.55) * 0.55; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const d = Math.hypot(i, j); if (d < R) w[((y + j + n | 0) % n) * n + (x + i + n | 0) % n] += h * (1 - d / R) + (i + j < 0 ? 0.05 : -0.05); } }
  for (let i = 0; i < n * n; i++) { const v = Math.max(60, Math.min(255, 255 * (w[i] + (r() - 0.5) * 0.12))); b.set([v, v * 0.98, v * 0.95, 255], i * 4); }
  const t = new THREE.DataTexture(b, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export class Mulden {
  constructor(scene, gelaende) { this.scene = scene; this.gelaende = gelaende; this.liste = []; this.netz = null; this.neuHoeren = []; }
  // liste: [[x, z in cm, Saat]]; doppelte (Stand für Neue) werden übersprungen, die ältesten fallen heraus wie auf dem Server
  neu(liste) {
    let n = 0;
    for (const [xc, zc, saat] of liste ?? []) { const x = xc / 100, z = zc / 100; if (this.liste.some(m => m.x === x && m.z === z)) continue; this.liste.push({ x, z, saat }); n++; }
    if (!n) return; while (this.liste.length > MULDE.max) this.liste.shift();
    this.zeichnen(); for (const f of this.neuHoeren) f();
  }
  weg(x, z, r) { const v = this.liste.length; this.liste = this.liste.filter(m => Math.hypot(m.x - x, m.z - z) > r); if (this.liste.length !== v) this.zeichnen(); }   // ein großer Trichter verschluckt sie
  leeren() { if (this.liste.length) { this.liste = []; this.zeichnen(); } }
  nah(x, z, rand = 0) { const L = this.liste; for (let i = 0; i < L.length; i++) { const a = L[i].x - x, b = L[i].z - z, r = MULDE.gras + rand; if (a * a + b * b < r * r) return true; } return false; }   // hier wächst kein Gras
  zeichnen() {
    if (!this.netz) {
      const mat = new THREE.MeshLambertMaterial({ map: erdbild(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
      this.netz = new THREE.InstancedMesh(geometrie(), mat, MULDE.max); this.netz.name = 'mulden'; this.netz.renderOrder = 2; this.netz.receiveShadow = true; this.scene.add(this.netz);
    }
    const g = this.gelaende, h = (x, z) => g.terrainAn(x, z), M = new THREE.Matrix4(), q = new THREE.Quaternion(), dreh = new THREE.Quaternion(), oben = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), e = 0.5;
    for (const [i, m] of this.liste.entries()) {
      const r = folge(m.saat || 1); n.set(h(m.x - e, m.z) - h(m.x + e, m.z), 2 * e, h(m.x, m.z - e) - h(m.x, m.z + e)).normalize();
      q.setFromUnitVectors(oben, n).multiply(dreh.setFromAxisAngle(oben, r() * 6.283)); const s = 0.85 + r() * 0.3;
      this.netz.setMatrixAt(i, M.compose(new THREE.Vector3(m.x, h(m.x, m.z) + 0.01, m.z), q, new THREE.Vector3(s, s, s)));
    }
    this.netz.count = this.liste.length; this.netz.visible = this.liste.length > 0; this.netz.instanceMatrix.needsUpdate = true; this.netz.computeBoundingSphere();
  }
}
