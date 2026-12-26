// Plattgewalzte Fahrzeuge zeichnen (0.26.1): Das Netz des betroffenen Fahrzeugs wird kopiert, fein unterteilt und nach gemeinsam/walzen.mjs zerknautscht
// (Dach am stärksten, Beulen, ausgebeulte Seiten), die Räder stehen schräg ab, sind platt oder liegen daneben; ein eigenes Material zeigt geborstene und
// fehlende Scheiben, blanke Kratzer und Dreck. Rundherum Glassplitter, Trümmer und Ölflecken aus einem gemeinsamen Vorrat (drei Zeichenaufrufe für alle Wracks).
// Beim Überrollen läuft die Verformung als Welle von der Seite des Panzers durch das Wrack; wer später beitritt, sieht sofort das Ergebnis.
import * as THREE from 'three';
import { walzPlan, walzPunkt, radPlan, truemmerPlan, glasBand, walzFortschritt, WALZ_DAUER, SPLITTER_JE, BROCKEN_JE, FLECKEN_JE } from '../gemeinsam/walzen.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';

const KANTE = 0.3;   // m: längste Kante des verformten Netzes

// ---------------------------------------------------------------- Material
const materialien = [new Map(), new Map()];   // Quellmaterial → Wrackmaterial (alle Wracks teilen sie); [1]: vorher ausgebrannt (26.12.), Farben wie client/wrackschaden.mjs
const GLSL = `
float wrZufall(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float wrRauschen(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wrZufall(i), wrZufall(i + vec3(1,0,0)), f.x), mix(wrZufall(i + vec3(0,1,0)), wrZufall(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wrZufall(i + vec3(0,0,1)), wrZufall(i + vec3(1,0,1)), f.x), mix(wrZufall(i + vec3(0,1,1)), wrZufall(i + vec3(1,1,1)), f.x), f.y), f.z); }
// Scherbenmuster: x = Abstand zur nächsten Bruchkante, y = Zufall der Scherbe
vec2 wrScherben(vec3 p) { vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), c = i + g;
    float d = length(g + vec3(wrZufall(c), wrZufall(c + 17.3), wrZufall(c + 41.9)) - f); if (d < a) { b = a; a = d; id = wrZufall(c + 5.7); } else if (d < b) b = d; }
  return vec2(b - a, id); }
`;
export function wrackMaterial(quelle, kohle = false) {
  let m = materialien[+kohle].get(quelle); if (m) return m;
  m = quelle.clone(); m.flatShading = true; if ('transmission' in m) m.transmission = 0;
  const scheibe = quelle.transparent || /glass|glas/i.test(quelle.name);
  if (!m.transparent) m.side = THREE.DoubleSide;
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWrack; attribute float aWalz; varying vec4 vWr; varying float vWalz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWr = aWrack; vWalz = aWalz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vWr; varying float vWalz; float wrRau = -1.0; float wrMetall = -1.0;\n' + GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (vWalz > 0.02) {
        float knick = vWr.w, lum = dot(diffuseColor.rgb, vec3(0.21, 0.72, 0.07));
        vec3 q = vec3(vWr.x, vWr.y * 0.5, vWr.z);
        float band = smoothstep(-0.06, 0.04, vWr.y) * (1.0 - smoothstep(0.94, 1.04, vWr.y));
        float glas = band * ${scheibe ? '1.0' : '(1.0 - smoothstep(0.035, 0.12, lum))'};
        ${kohle ? 'if (glas > 0.4 && wrRauschen(q * 7.0) < 0.86) discard; glas = 0.0;' : ''}
        // Kratzer bis aufs Blech (längs gezogen), Dreck in den Knicken
        float kr = wrRauschen(vec3(vWr.x * 17.0, vWr.y * 13.0 + vWr.z * 1.3, vWr.z * 2.4)), fleck = wrRauschen(q * 2.6 + 3.1), fein = wrRauschen(q * 9.0);
        float blank = smoothstep(0.7, 0.8, kr) * smoothstep(0.35, 0.7, fleck + knick * 0.6) * (1.0 - step(0.4, glas)) * vWalz;
        diffuseColor.rgb *= 1.0 - vWalz * (0.16 + 0.22 * knick * fein);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.032, 0.02), vWalz * smoothstep(0.5, 0.86, fleck * 0.65 + fein * 0.35) * (0.35 + 0.35 * knick));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.22, 0.2) * (0.6 + 0.8 * fein), blank * 0.85);
        wrRau = mix(0.82, 0.34, blank); wrMetall = mix(0.08, 0.55, blank);
        if (glas * vWalz > 0.4) {                                   // Scheiben: Spinnennetz aus Rissen, viele Scherben fehlen
          vec2 s = wrScherben(q * 4.2);
          if (s.y < 0.46 * vWalz) { ${scheibe ? 'discard;' : 'diffuseColor.rgb = vec3(0.003); wrRau = 1.0; wrMetall = 0.0;'} }
          else { float riss = max(1.0 - smoothstep(0.015, 0.075, s.x), (1.0 - smoothstep(0.0, 0.05, wrScherben(q * 11.0).x)) * 0.55);
            diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.6 * s.y), vec3(0.42, 0.5, 0.52), riss); diffuseColor.a = max(diffuseColor.a, riss * 0.9); wrRau = mix(0.12, 0.6, riss); wrMetall = 0.25; }
        }
      }${kohle ? `
      { vec3 q = vWr.xyz; float wf = wrRauschen(q * vec3(3.1, 1.6, 3.1)), wfein = wrRauschen(q * 13.0), wgrob = wrRauschen(q * 0.95 + 3.0);
        vec3 wc = mix(vec3(0.085, 0.045, 0.026), vec3(0.3, 0.14, 0.058), smoothstep(0.25, 0.75, wf * 0.65 + wfein * 0.35));
        wc = mix(wc, vec3(0.42, 0.2, 0.075), smoothstep(0.62, 0.86, wrRauschen(vec3(q.x * 7.0, q.y, q.z * 7.0))) * 0.6);
        wc = mix(wc, vec3(0.46, 0.44, 0.41) * (0.75 + 0.35 * wfein), smoothstep(0.56, 0.76, wgrob + (wf - 0.5) * 0.35) * 0.6);
        wc = mix(wc, vec3(0.018, 0.016, 0.014), smoothstep(0.46, 0.68, wrRauschen(q * 1.25 + 31.0) + (wf - 0.5) * 0.3) * 0.85);
        wc = mix(wc, vec3(dot(wc, vec3(0.3, 0.59, 0.11))) * vec3(1.08, 0.98, 0.9), 0.55);
        diffuseColor = vec4(wc * (gl_FrontFacing ? 1.0 : 0.12) * (1.0 - 0.35 * vWr.w * wfein), 1.0); wrRau = 0.96; wrMetall = 0.05; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (wrRau >= 0.0) roughnessFactor = wrRau;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if (wrMetall >= 0.0) metalnessFactor = wrMetall;');
  };
  m.customProgramCacheKey = () => (scheibe ? 'plattscheibe' : 'plattwrack') + (kohle ? 'kohle' : '');
  materialien[+kohle].set(quelle, m); return m;
}

const radKohle = new THREE.MeshStandardMaterial({ name: 'radkohle', color: 0x2b221c, roughness: 0.95, metalness: 0.1 });
// ---------------------------------------------------------------- Netz
// Dreiecke (ohne Index) mit Lage im Fahrzeugrahmen, UV und Farbe; lange Kanten kantenweise teilen (beide Nachbarn gleich: keine Risse)
function dreiecke(geo, M) {
  const P = geo.attributes.position, UV = geo.attributes.uv, C = geo.attributes.color, I = geo.index, anz = I ? I.count : P.count, v = new THREE.Vector3();
  const ecke = i => { v.fromBufferAttribute(P, i).applyMatrix4(M); const e = [v.x, v.y, v.z]; if (UV) e.push(UV.getX(i), UV.getY(i)); if (C) e.push(C.getX(i), C.getY(i), C.getZ(i)); return e; };
  const stapel = [], aus = [];
  for (let i = 0; i + 2 < anz; i += 3) stapel.push([0, 1, 2].map(j => ecke(I ? I.getX(i + j) : i + j)));
  const lang = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 > KANTE * KANTE, mitte = (a, b) => a.map((w, i) => (w + b[i]) / 2);
  while (stapel.length) {
    const t = stapel.pop(), [a, b, c] = t, L = [lang(a, b), lang(b, c), lang(c, a)], n = L.filter(Boolean).length;
    if (!n) { aus.push(a, b, c); continue; }
    if (n === 3) { const ab = mitte(a, b), bc = mitte(b, c), ca = mitte(c, a); stapel.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); continue; }
    const r = n === 1 ? L.indexOf(true) : (L.indexOf(false) + 1) % 3, [x, y, z] = [t[r], t[(r + 1) % 3], t[(r + 2) % 3]], xy = mitte(x, y);
    if (n === 1) stapel.push([x, xy, z], [xy, y, z]); else { const yz = mitte(y, z); stapel.push([xy, y, yz], [x, xy, yz], [x, yz, z]); }
  }
  return { ecken: aus, uv: !!UV, farbe: !!C };
}

// Verformung eines Fahrzeugs (o aus FahrzeugDarstellung: innen = Maßstabsgruppe, klon = Modell). Original bleibt erhalten (zurueck()).
export class PlattWrack {
  constructor(o, k, kohle = false) {   // kohle: war schon ausgebrannt
    this.o = o; this.k = k; this.t = 0; this.netze = []; this.raeder = []; this.richtung = [1, 0];
    const F = FAHRZEUGE[o.art]; o.innen.updateMatrix(); o.klon.updateMatrix();
    const wurzel = new THREE.Matrix4().multiplyMatrices(o.innen.matrix, o.klon.matrix), netze = [];
    const sammeln = (knoten, M) => { if (knoten.name.startsWith('rad_')) return; if (knoten.isMesh) netze.push({ mesh: knoten, M }); for (const c of knoten.children) { c.updateMatrix(); sammeln(c, new THREE.Matrix4().multiplyMatrices(M, c.matrix)); } };
    sammeln(o.klon, wurzel.clone());
    let hoch = 0; const kiste = new THREE.Box3();
    for (const n of netze) { n.mesh.geometry.computeBoundingBox(); hoch = Math.max(hoch, kiste.copy(n.mesh.geometry.boundingBox).applyMatrix4(n.M).max.y); }
    const plan = this.plan = walzPlan(k, F.l, F.b, hoch || F.h), [g0, g1] = glasBand(o.art);
    for (const { mesh, M } of netze) {
      const d = dreiecke(mesh.geometry, M), n = d.ecken.length;
      const heil = new Float32Array(n * 3), platt = new Float32Array(n * 3), wr = new Float32Array(n * 4), uv = d.uv ? new Float32Array(n * 2) : null, farbe = d.farbe ? new Float32Array(n * 3) : null, merk = new Map();
      d.ecken.forEach((e, i) => {
        const schluessel = e[0] + ',' + e[1] + ',' + e[2]; let p = merk.get(schluessel); if (!p) merk.set(schluessel, p = walzPunkt(plan, e[0], e[1], e[2]));
        heil.set([e[0], e[1], e[2]], i * 3); platt.set([p[0], p[1], p[2]], i * 3); wr.set([e[0], (e[1] / plan.H - g0) / (g1 - g0), e[2], p[3]], i * 4);
        let j = 3; if (uv) { uv.set([e[3], e[4]], i * 2); j = 5; } if (farbe) farbe.set([e[j], e[j + 1], e[j + 2]], i * 3);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('aWrack', new THREE.BufferAttribute(wr, 4)); geo.setAttribute('aWalz', new THREE.BufferAttribute(new Float32Array(n), 1));
      if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (farbe) geo.setAttribute('color', new THREE.BufferAttribute(farbe, 3));
      this.netze.push({ mesh, geo, heil, platt, zurueck: M.clone().invert(), alt: { geo: mesh.geometry, mat: mesh.material } });
      mesh.geometry = geo; if (kohle && mesh.material.transparent && mesh.visible) { mesh.visible = false; this.netze.at(-1).weg = true; } mesh.material = wrackMaterial(mesh.material, kohle);   // die Scheiben sind längst geborsten
    }
    // Räder: Lage und Radius im Fahrzeugrahmen
    const inv = wurzel.clone().invert(), liste = [];
    for (const n of o.klon.children) {
      if (!n.name.startsWith('rad_')) continue;
      const alt = { p: n.position.clone(), r: n.rotation.clone(), s: n.scale.clone(), stoff: [] };
      if (kohle) n.traverse(m => { if (m.isMesh) { alt.stoff.push([m, m.material]); m.material = radKohle; } });
      n.updateMatrix(); const rad = new THREE.Box3(), messen = (knoten, M) => { if (knoten.isMesh) { knoten.geometry.computeBoundingBox(); rad.union(kiste.copy(knoten.geometry.boundingBox).applyMatrix4(M)); } for (const c of knoten.children) { c.updateMatrix(); messen(c, new THREE.Matrix4().multiplyMatrices(M, c.matrix)); } };
      messen(n, new THREE.Matrix4().multiplyMatrices(wurzel, n.matrix));
      const mitte = n.position.clone().applyMatrix4(wurzel), radius = Math.max(0.15, (rad.max.y - rad.min.y) / 2);
      liste.push({ x: mitte.x, y: mitte.y, z: mitte.z, r: radius, einzeln: n.name.length >= 6 }); this.raeder.push({ n, alt, von: mitte });
    }
    radPlan(plan, liste).forEach((ziel, i) => Object.assign(this.raeder[i], { ziel, inv }));
  }
  // Richtung (x, z im Fahrzeugrahmen), in die die Walzwelle läuft (vom Panzer weg)
  richtungSetzen(x, z) { const l = Math.hypot(x, z); this.richtung = l > 1e-6 ? [x / l, z / l] : [1, 0]; }
  get fertig() { return this.t >= WALZ_DAUER && this.gezeigt; }
  // Fortschritt dt weiter (dt = Infinity: sofort fertig)
  schritt(dt) {
    if (this.netze[0]?.heil === null) return;   // schon abgelegt
    this.t = Math.min(WALZ_DAUER, this.t + dt); this.gezeigt = this.t >= WALZ_DAUER;
    const [rx, rz] = this.richtung, weite = Math.max(0.5, Math.abs(rx) * this.plan.B + Math.abs(rz) * this.plan.L), t = this.t, anteil = (x, z) => walzFortschritt(t, 0.5 + (x * rx + z * rz) / weite);
    for (const n of this.netze) {
      const pos = n.geo.attributes.position, walz = n.geo.attributes.aWalz, { heil, platt } = n, e = n.zurueck.elements, A = pos.array;
      for (let i = 0; i < pos.count; i++) {
        const j = i * 3, f = anteil(heil[j], heil[j + 2]), x = heil[j] + (platt[j] - heil[j]) * f, y = heil[j + 1] + (platt[j + 1] - heil[j + 1]) * f, z = heil[j + 2] + (platt[j + 2] - heil[j + 2]) * f;
        A[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; A[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; A[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; walz.array[i] = f;
      }
      pos.needsUpdate = true; walz.needsUpdate = true; n.geo.computeVertexNormals(); n.geo.attributes.normal.needsUpdate = true; n.geo.computeBoundingSphere(); n.geo.computeBoundingBox();
    }
    for (const r of this.raeder) {
      const f = anteil(r.von.x, r.von.z), z = r.ziel, p = new THREE.Vector3(r.von.x + (z.x - r.von.x) * f, r.von.y + (z.y - r.von.y) * f, r.von.z + (z.z - r.von.z) * f);
      r.n.position.copy(p.applyMatrix4(r.inv)); r.n.rotation.set(r.alt.r.x, r.alt.r.y + z.dreh * f, r.alt.r.z + z.sturz * f, 'YXZ'); r.n.scale.set(r.alt.s.x, r.alt.s.y * (1 + (z.hoch - 1) * f), r.alt.s.z);
    }
  }
  // 24.12. fertig zerdrückt und zusammengelegt: die eigenen Netze und die Zwischenstände (heil/platt) werden nicht mehr gebraucht (rund 3 MB je Auto)
  // Teile, die allein geblieben sind (noch sichtbar), behalten ihr zerdrücktes Netz
  ablegen() { for (const n of this.netze) { if (!n.mesh.visible) { n.mesh.geometry = n.alt.geo; n.geo.dispose(); } n.heil = n.platt = null; } }
  zurueck() {
    for (const n of this.netze) { n.mesh.geometry = n.alt.geo; n.mesh.material = n.alt.mat; if (n.weg) n.mesh.visible = true; n.geo.dispose(); }
    for (const r of this.raeder) { r.n.position.copy(r.alt.p); r.n.rotation.copy(r.alt.r); r.n.scale.copy(r.alt.s); for (const [m, q] of r.alt.stoff) m.material = q; }
    this.netze = []; this.raeder = [];
  }
}

// Wrackmaterialien einer Modellvorlage schon beim Laden übersetzen: winzige Dreiecke mit denselben Attributen (für die ersten Bilder tief unter der Karte)
export function vorwaermen(modell) {
  const aus = new THREE.Group(), gesehen = new Set();
  modell.traverse(o => {
    if (!o.isMesh || gesehen.has(o.material)) return; gesehen.add(o.material);
    const g = new THREE.BufferGeometry(), attr = (n, z) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * z), z));
    attr('position', 3); attr('normal', 3); attr('aWrack', 4); attr('aWalz', 1); if (o.geometry.attributes.uv) attr('uv', 2); if (o.geometry.attributes.color) attr('color', 3);
    for (const kohle of [false, true]) { const m = new THREE.Mesh(g, wrackMaterial(o.material, kohle)); m.frustumCulled = false; m.receiveShadow = true; aus.add(m); }
  });
  return aus;
}

// ---------------------------------------------------------------- Splitter, Trümmer, Öl
export const TRUEMMER_PLAETZE = 24;   // so viele Wracks haben gleichzeitig Trümmer (danach wird der älteste Platz neu belegt)

function oelTextur() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), r = mulberry32(90210);
  const fleck = (x, y, rad, a) => { const v = g.createRadialGradient(x, y, 0, x, y, rad); v.addColorStop(0, `rgba(255,255,255,${a})`); v.addColorStop(0.7, `rgba(255,255,255,${a * 0.85})`); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
  fleck(64, 64, 34, 0.95);
  for (let i = 0; i < 22; i++) { const w = r() * 6.283, d = 10 + r() * 30; fleck(64 + Math.cos(w) * d, 64 + Math.sin(w) * d, 6 + r() * 15, 0.8); }
  for (let i = 0; i < 40; i++) { const w = r() * 6.283, d = 38 + r() * 22; fleck(64 + Math.cos(w) * d, 64 + Math.sin(w) * d, 1 + r() * 3.5, 0.8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function splitterForm() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0.02, -0.3, 0.55, 0.1, -0.1, -0.1, 0.04, 0.5, 0.55, 0.1, -0.1, 0.35, 0.01, 0.35, -0.1, 0.04, 0.5], 3)); g.computeVertexNormals(); return g;
}
function brockenForm() {   // verbogenes Blechstück
  const g = new THREE.BoxGeometry(1, 0.07, 0.62, 3, 1, 2), p = g.attributes.position, r = mulberry32(77), merk = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = `${x.toFixed(2)},${z.toFixed(2)}`;
    let v = merk.get(k); if (!v) merk.set(k, v = [(r() - 0.5) * 0.2, r() * 0.22, (r() - 0.5) * 0.2]);
    p.setXYZ(i, x + v[0], y + v[1] * (0.4 + Math.abs(x)), z + v[2]);
  }
  const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}

export class Truemmer {
  constructor(scene, gelaende) {
    this.gelaende = gelaende; this.plaetze = new Map(); this.frei = Array.from({ length: TRUEMMER_PLAETZE }, (_, i) => i); this.plaene = new Map();
    const neu = (geo, mat, je) => { const m = new THREE.InstancedMesh(geo, mat, je * TRUEMMER_PLAETZE); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false; const null0 = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < je * TRUEMMER_PLAETZE; i++) { m.setMatrixAt(i, null0); m.setColorAt(i, new THREE.Color(1, 1, 1)); } scene.add(m); return { m, je }; };
    this.splitter = neu(splitterForm(), new THREE.MeshStandardMaterial({ color: 0xb9d4d6, roughness: 0.1, metalness: 0.45, side: THREE.DoubleSide }), SPLITTER_JE);
    this.brocken = neu(brockenForm(), texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.35 }), SP.rost, 0.5, 0.55), BROCKEN_JE);   // 20.12. P4: Lack mit Rostflecken
    const oel = new THREE.MeshStandardMaterial({ color: 0x0c0906, map: oelTextur(), transparent: true, opacity: 0.9, depthWrite: false, roughness: 0.12, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.flecken = neu(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), oel, FLECKEN_JE); this.flecken.m.renderOrder = 1; this.flecken.m.receiveShadow = false;
  }
  get alle() { return [this.splitter, this.brocken, this.flecken]; }
  platz(k) {
    let p = this.plaetze.get(k); if (p !== undefined) return p;
    if (this.frei.length) p = this.frei.shift(); else { const [alt, i] = this.plaetze.entries().next().value; this.plaetze.delete(alt); p = i; }
    this.plaetze.set(k, p); return p;
  }
  // Trümmer des Wracks k (Lage { x, z, w }, L, B) beim Fortschritt f (0 … 1: fliegen von der Karosserie nach außen)
  setzen(k, lage, L, B, f) {
    let plan = this.plaene.get(k); if (!plan) this.plaene.set(k, plan = truemmerPlan(k, L, B));
    const p = this.platz(k), ux = Math.sin(lage.w), uz = Math.cos(lage.w), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
    const welt = (x, z) => [lage.x + x * uz + z * ux, lage.z - x * ux + z * uz], boden = (x, z) => this.gelaende.hoeheAn(x, z, 0);   /* 20.12. Gregor „schwebende Trümmerteile“: mit Gräben und Trichtern */
    const flug = (teil, liste, hoehe, form) => liste.forEach((s, i) => {
      const innen = 0.45 + 0.55 * f, [x, z] = welt(s.x * innen, s.z * innen), y = boden(x, z) + hoehe + Math.sin(Math.PI * f) * (0.25 + (i % 5) * 0.12);
      Q.setFromEuler(E.set(s.kipp + (1 - f) * (i % 3), s.dreh + (1 - f) * 3, s.kipp * 0.5, 'YXZ')); form(s, i);
      teil.m.setMatrixAt(p * teil.je + i, M.compose(P.set(x, y, z), Q, f > 0.001 ? S : S.set(0, 0, 0)));
    });
    flug(this.splitter, plan.splitter, 0.025, s => S.setScalar(s.s));
    flug(this.brocken, plan.brocken, 0.045, (s, i) => { S.set(s.s, s.s, s.s); this.brocken.m.setColorAt(p * this.brocken.je + i, C.setHex(s.lack ? [0x8c9094, 0x5a5e63, 0xa7a9a6][i % 3] : [0x17181a, 0x2b2522, 0x101011][i % 3])); });
    plan.flecken.forEach((s, i) => {
      const [x, z] = welt(s.x, s.z), h = boden(x, z), n = new THREE.Vector3(boden(x - 0.5, z) - boden(x + 0.5, z), 1, boden(x, z - 0.5) - boden(x, z + 0.5)).normalize();   // dem Hang anschmiegen
      Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromEuler(E.set(0, s.dreh, 0)));
      const g = s.s * f; this.flecken.m.setMatrixAt(p * this.flecken.je + i, M.compose(P.set(x, h + 0.035 + i * 0.004, z), Q, S.set(g, 1, g * 0.78)));
    });
    this.fertigstellen();
  }
  entfernen(k) {
    const p = this.plaetze.get(k); if (p === undefined) return;
    const null0 = new THREE.Matrix4().makeScale(0, 0, 0); for (const t of this.alle) for (let i = 0; i < t.je; i++) t.m.setMatrixAt(p * t.je + i, null0);
    this.plaetze.delete(k); this.frei.push(p); this.fertigstellen();
  }
  fertigstellen() {
    const hoechster = Math.max(-1, ...this.plaetze.values());
    for (const t of this.alle) { t.m.count = (hoechster + 1) * t.je; t.m.visible = t.m.count > 0; t.m.instanceMatrix.needsUpdate = true; if (t.m.instanceColor) t.m.instanceColor.needsUpdate = true; }
  }
}
