// 26.12.2026 LVL4 Wetrowsk: Schneefall und Bora-Sturm (gemeinsam/wetter.mjs sturm). Flocken in einem Kasten um die Kamera, der mit ihr wandert (wie der Regen, client/wirkungen.mjs): Punkte für die
// Flocken, im Sturm dazu kurze Striche längs des Windes. Der Weg des Windes wird aufsummiert (uWeg), so springen die Flocken nicht, wenn er dreht oder auffrischt. Ton: Rauschen durch wandernde Bandpässe.
import * as THREE from 'three';
import { FEGEN } from './schnee.mjs';

const KASTEN = [32, 16, 32], FLOCKEN = 6500, STRICHE = 4200, FALL = 1.15;   // m; Fallgeschwindigkeit m/s
const vec = a => `vec3(${a.map(v => v.toFixed(1)).join(', ')})`;
const LAGE = `const vec3 K = ${vec(KASTEN)};
  vec3 lage(vec3 p, float z) { vec3 w = p + uWeg * (0.75 + 0.5 * z); w.xz += 0.35 * vec2(sin(uZeit * (0.7 + z) + p.y * 2.0), cos(uZeit * (0.6 + z) + p.x * 2.0)); return mod(w - cameraPosition, K) - K * 0.5 + cameraPosition; }`;

export class Schneefall {
  constructor(scene) {
    const saat = (() => { let s = 4711; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), u = this.u = { uZeit: { value: 0 }, uWeg: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() }, uStaerke: { value: 0 }, uSturm: { value: 0 }, uFarbe: { value: new THREE.Color(1, 1, 1) }, uGross: { value: 600 } };
    const p = new Float32Array(FLOCKEN * 3), z = new Float32Array(FLOCKEN); for (let i = 0; i < FLOCKEN; i++) { p.set(KASTEN.map(k => saat() * k), i * 3); z[i] = saat(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aZ', new THREE.BufferAttribute(z, 1));
    this.flocken = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute float aZ; uniform float uZeit, uStaerke, uGross; uniform vec3 uWeg; varying float vA; ${LAGE}
      void main() { vec3 w = lage(position, aZ); float d = distance(w, cameraPosition); vA = smoothstep(0.5, 1.6, d) * (1.0 - smoothstep(12.0, 16.0, d)) * smoothstep(aZ - 0.04, aZ + 0.04, uStaerke);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); gl_PointSize = vA < 0.01 ? 0.0 : clamp(uGross * (0.018 + 0.022 * fract(aZ * 7.3)) / max(gl_Position.w, 0.1), 1.2, 14.0); }`,
      fragmentShader: 'uniform vec3 uFarbe; varying float vA; void main() { float r = length(gl_PointCoord - 0.5); float a = (1.0 - smoothstep(0.16, 0.5, r)) * vA * 0.85; if (a < 0.01) discard; gl_FragColor = vec4(uFarbe, a); }' }));
    const q = new Float32Array(STRICHE * 6), e = new Float32Array(STRICHE * 2), y = new Float32Array(STRICHE * 2); for (let i = 0; i < STRICHE; i++) { const o = KASTEN.map(k => saat() * k), a = saat(); q.set(o, i * 6); q.set(o, i * 6 + 3); e[i * 2 + 1] = 1; y[i * 2] = y[i * 2 + 1] = a; }
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(q, 3)); h.setAttribute('aEnde', new THREE.BufferAttribute(e, 1)); h.setAttribute('aZ', new THREE.BufferAttribute(y, 1));
    this.striche = new THREE.LineSegments(h, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute float aEnde, aZ; uniform float uZeit, uSturm; uniform vec3 uWeg, uWind; varying float vA; ${LAGE}
      void main() { vec3 w = lage(position, aZ) - uWind * 0.028 * aEnde; float d = distance(w, cameraPosition); vA = smoothstep(1.0, 3.0, d) * (1.0 - smoothstep(11.0, 16.0, d)) * (1.0 - 0.8 * aEnde) * smoothstep(aZ - 0.05, aZ + 0.05, uSturm); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: 'uniform vec3 uFarbe; varying float vA; void main() { gl_FragColor = vec4(uFarbe, 0.7 * vA); }' }));
    for (const o of [this.flocken, this.striche]) { o.frustumCulled = false; o.renderOrder = 11; o.visible = false; scene.add(o); }
    this.klang = null; this.t = 0;
  }
  // je Bild; w: { schnee, sturm }, wind [x, z] m/s mit Böe, farbe: Nebelfarbe, laut: 0…1, schwach: weniger Flocken
  aktualisieren(dt, w, wind, { drinnen = false, farbe = null, hell = 1, ton = null, laut = 1, schwach = false, hoehe = 800 } = {}) {
    const u = this.u, sturm = w.sturm ?? 0, v = Math.hypot(...wind); u.uZeit.value = (u.uZeit.value + dt) % 6283; u.uWeg.value.x += wind[0] * dt; u.uWeg.value.z += wind[1] * dt; u.uWeg.value.y -= FALL * (1 + 0.8 * sturm) * dt;
    for (const [a, k] of [['x', 0], ['y', 1], ['z', 2]]) if (Math.abs(u.uWeg.value[a]) > 4000) u.uWeg.value[a] %= KASTEN[k] * 4;   // (0,75 + 0,5 z) × Weg: ein Sprung alle paar Minuten, unsichtbar in der Menge
    u.uWind.value.set(wind[0], -FALL, wind[1]); u.uStaerke.value = (w.schnee ?? 0) * (schwach ? 0.35 : 1); u.uSturm.value = sturm * (schwach ? 0.5 : 1); u.uGross.value = hoehe;
    if (farbe) u.uFarbe.value.copy(farbe).convertLinearToSRGB().multiplyScalar(1.15).addScalar(0.1 * hell);
    this.flocken.visible = !drinnen && u.uStaerke.value > 0.02; this.striche.visible = !drinnen && u.uSturm.value > 0.02;
    const f = FEGEN.value; if (v > 0.1) { f.x = wind[0] / v; f.y = wind[1] / v; } f.z = Math.max(0, Math.min(1, (v - 5) / 7)) * (schwach ? 0 : 1); f.w = (f.w + v * 0.8 * dt) % 5000;
    this.toenen(dt, ton, (0.05 * Math.min(1, v / 5) + 0.5 * sturm) * laut * (drinnen ? 0.3 : 1), sturm);
  }
  toenen(dt, ton, ziel, sturm) {
    const ctx = ton?.listener?.context; if (!ctx || ctx.state !== 'running' || (!this.klang && ziel < 0.01)) return;
    if (!this.klang) {
      const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.12; d[i] = l; }   // weiches Rauschen
      const q = ctx.createBufferSource(), laut = ctx.createGain(); q.buffer = b; q.loop = true; laut.gain.value = 0;
      const zug = [[230, 0.8, 1], [520, 3.5, 0.9], [880, 6, 0.45]].map(([hz, guete, g]) => { const f = ctx.createBiquadFilter(), p = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = guete; p.gain.value = g; q.connect(f).connect(p).connect(laut); return { f, p, hz, g }; });
      laut.connect(ton.listener.getInput()); q.start(); this.klang = { laut, zug };
    }
    if ((this.t -= dt) > 0) return; this.t = 0.6;   // alle 0,6 s neue Ziele: der Wind schwillt an und heult
    const j = ctx.currentTime; this.klang.laut.gain.setTargetAtTime(ziel * (0.75 + 0.5 * Math.random()), j, 0.7);
    for (const z of this.klang.zug) { z.f.frequency.setTargetAtTime(z.hz * (0.8 + 0.5 * Math.random() + 0.25 * sturm), j, 0.9); z.p.gain.setTargetAtTime(z.g * (0.4 + Math.random()), j, 0.6); }
  }
}
