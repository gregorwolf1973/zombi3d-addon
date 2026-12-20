// Dachdinge (Gregor 13.12.): welt/dachdinge.bin (tools/dachdinge_bauen.py) – Dachfenster als Bild-Vierecke (Atlas mit 6 Varianten, 2 cm über der Dachhaut),
// Schornsteine (Quader mit Ziegel-/Putzbild und Blechhut) und Satellitenschüsseln (kleines Netz, Ausrichtung Süd-Südost). Je Hauskachel und Art ein InstancedMesh
// (höchstens 3 Zeichenaufrufe je Kachel). Gefecht: Dach mit Loch/eingestürzt (Kriegskarte G) → Ding verschwindet, gleiche Lochform wie das Dach. SPAREN (Tablet): halb
// so viele Dachfenster, keine Schüsseln. Wie client/solar.mjs; Aufschnitt (schnittAnwenden) und Hallenlöcher (dachLochAnwenden) wirken wie auf dem Dach.
import * as THREE from 'three';
import { binLesen, jeKachel } from '../gemeinsam/binaer.mjs';
import { schnittAnwenden, dachLochAnwenden } from './innenschnitt.mjs';
import { SPAREN } from './sparen.mjs';
import { DACH_SD } from './dachschaden.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

export const FENSTER_B = 0.78, FENSTER_L = 1.18, VARIANTEN = 6;
const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return 0.5*vn(p)+0.3*vn(p*2.1+3.7)+0.2*vn(p*4.3+9.1); }
`;
const KRIEG_FRAG = `#include <color_fragment>
        { vec2 kuv = (vSW.xz - uKriegA.xy) * uKriegA.zw;
          vec4 k = uKriegA.z > 0.0 && kuv.x > 0.0 && kuv.x < 1.0 && kuv.y > 0.0 && kuv.y < 1.0 ? texture2D(tKrieg, kuv) : vec4(0.0);
          if (dachSd(vSW.xz) > -0.15) discard;   // gleiche Lochform wie das Dach (client/dachschaden.mjs)
          diffuseColor.rgb *= 1.0 - 0.75 * k.r; }`;

// Atlas der Dachfenster: 6 Zellen à 128 x 192 – geschlossen, gekippt (dunkler Spalt), Außenrollladen, Himmelsspiegelung, Rollo halb, dunkel (anthrazit)
export function fensterAtlas(canvas = document.createElement('canvas')) {
  const W = 128, H = 192; canvas.width = W * VARIANTEN; canvas.height = H; const g = canvas.getContext('2d');
  const zelle = (v, rahmen, glasA, glasB, extra) => {
    g.save(); g.translate(v * W, 0);
    g.fillStyle = '#4b4e53'; g.fillRect(0, 0, W, H);                                     // Eindeckrahmen (Blech)
    g.fillStyle = rahmen; g.fillRect(10, 10, W - 20, H - 20);                           // Flügelrahmen
    const gr = g.createLinearGradient(0, 18, W, H - 18); gr.addColorStop(0, glasA); gr.addColorStop(1, glasB);
    g.fillStyle = gr; g.fillRect(19, 19, W - 38, H - 38);
    extra?.(); g.restore();
  };
  const streifen = () => { g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.moveTo(30, 19); g.lineTo(62, 19); g.lineTo(26, H - 19); g.lineTo(19, H - 19); g.lineTo(19, 60); g.closePath(); g.fill(); };
  zelle(0, '#e9e9e6', '#43556a', '#1b2733', streifen);
  zelle(1, '#d9dad8', '#34404d', '#151c25', () => {
    g.fillStyle = '#080808'; g.fillRect(19, 19, W - 38, 26);                              // Spalt oben: Flügel gekippt
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(19, 45, W - 38, 3); streifen();
  });
  zelle(2, '#8d9298', '#8d9298', '#7a7f85', () => { for (let y = 19; y < H - 19; y += 7) { g.fillStyle = '#5c6066'; g.fillRect(19, y, W - 38, 2); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(19, y + 2, W - 38, 1); } g.fillStyle = '#44484d'; g.fillRect(19, H - 29, W - 38, 10); });
  zelle(3, '#e9e9e6', '#8db4de', '#dbe9f7', () => { g.fillStyle = 'rgba(255,255,255,0.8)'; for (const [x, y, r] of [[48, 70, 22], [70, 62, 26], [92, 74, 18], [60, 120, 16]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.55, 0, 0, 7); g.fill(); } });
  zelle(4, '#d6d6d2', '#2c3846', '#161d27', () => { g.fillStyle = '#d8cdb4'; g.fillRect(19, 19, W - 38, (H - 38) * 0.55); g.fillStyle = '#b9ae94'; g.fillRect(19, 19 + (H - 38) * 0.55 - 4, W - 38, 4); });
  zelle(5, '#3a3d42', '#202833', '#0b0f14', streifen);
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// Schornstein-Atlas: Ziegel | Putz | Blech (je 128 x 256)
export function schlotAtlas(canvas = document.createElement('canvas')) {
  canvas.width = 384; canvas.height = 256; const g = canvas.getContext('2d');
  g.fillStyle = '#a8a39a'; g.fillRect(0, 0, 128, 256);
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < 20; j++) for (let i = -1; i < 3; i++) { const x = i * 64 + (j % 2) * 32, t = r(); g.fillStyle = `rgb(${130 + t * 40},${58 + t * 20},${40 + t * 14})`; g.fillRect(x + 2, j * 12.8 + 2, 60, 9); }
  g.fillStyle = '#cfc8ba'; g.fillRect(128, 0, 128, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,86,78' : '240,236,226'},0.08)`; g.fillRect(128 + r() * 126, r() * 254, 2, 2); }
  g.fillStyle = '#3b3e42'; g.fillRect(256, 0, 128, 256);
  g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(256, 0, 128, 40);
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

function zusammen(teile) {   // einfache Zusammenführung nicht indizierter Geometrien (position, normal, uv)
  const pos = [], nor = [], uv = [];
  for (const g0 of teile) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
function zellenUv(g, c, n) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (c + 0.04 + uv.getX(i) * 0.92) / n); return g; }
export function schlotGeo() {   // Maß 1 = Quader 0,5 x 1,5 (von −0,5 bis +1,0 über dem First) + Blechhut 0,62 x 0,06
  const k = zellenUv(new THREE.BoxGeometry(0.5, 1.5, 0.5).translate(0, 0.25, 0), 0, 3), h = zellenUv(new THREE.BoxGeometry(0.62, 0.06, 0.62).translate(0, 1.03, 0), 2, 3);
  return zusammen([k, h]);
}
export function schuesselGeo(elev = 0.56) {   // Schüssel Ø 0,6 m, Rohr, Haltearm mit Empfangskopf; Öffnung nach +z, um elev nach oben geneigt
  const profil = []; for (let i = 0; i <= 6; i++) { const r = 0.3 * i / 6; profil.push(new THREE.Vector2(r, 0.09 * (i / 6) ** 2)); }
  const dish = new THREE.LatheGeometry(profil, 12).rotateX(Math.PI / 2 - elev), arm = new THREE.BoxGeometry(0.014, 0.014, 0.4).translate(0, 0, 0.2).rotateX(-elev), kopf = new THREE.BoxGeometry(0.05, 0.05, 0.07).translate(0, 0, 0.4).rotateX(-elev);
  const mitte = [0, 0.4, 0], teile = [dish, arm, kopf].map(g => { g.translate(...mitte); return g; });
  teile.push(new THREE.BoxGeometry(0.035, 0.4, 0.035).translate(0, 0.2, 0), new THREE.BoxGeometry(0.18, 0.02, 0.18).translate(0, 0.01, 0));
  for (const g of teile) if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return zusammen(teile);
}

// basis: Weltordner; kriegU: Uniforms der Kriegskarte; gibt { bereit, fuerKachel(k) → Meshes[], anzahl } zurück
export function baueDachdinge({ basis, renderer, kriegU }) {
  let daten = null, je = null;
  const bereit = fetch(basis + 'dachdinge.bin').then(r => r.ok ? r.arrayBuffer() : null).then(buf => {
    if (!buf) return; const bin = binLesen(buf); daten = { m: bin.feld('m'), n: bin.feld('m').length / 7 }; je = jeKachel(bin.feld('t'));
  }).catch(() => { daten = null; });
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mitKrieg = (mat, schluessel, vorn = null) => {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, kriegU);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tKrieg; uniform vec4 uKriegA;\n' + NOISE + DACH_SD).replace('#include <color_fragment>', KRIEG_FRAG);
      vorn?.(sh);
    };
    mat.customProgramCacheKey0 = () => schluessel; schnittAnwenden(mat); dachLochAnwenden(mat); return mat;
  };
  const atlasF = fensterAtlas(), atlasS = schlotAtlas(); atlasF.anisotropy = atlasS.anisotropy = aniso;
  const matF = mitKrieg(new THREE.MeshStandardMaterial({ map: atlasF, roughness: 0.2, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'dachfenster', sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVar;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2((aVar + 0.03 + uv.x * 0.94) / 6.0, uv.y);');
  });
  const matS = mitKrieg(new THREE.MeshStandardMaterial({ map: atlasS, roughness: 0.9, metalness: 0 }), 'schornstein');
  const matD = mitKrieg(texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }), SP.lack, 0.6, 0.5), 'schuessel');
  const geoF = new THREE.PlaneGeometry(FENSTER_B, FENSTER_L).rotateX(-Math.PI / 2), geoS = schlotGeo(), geoD = schuesselGeo();
  const Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
  const TON = [0xf2f2f0, 0xb9bcbf, 0x4c4f53];
  const bauen = (ids, geo, mat, name, setze) => {
    if (!ids.length) return null;
    const g = geo.clone(), m = new THREE.InstancedMesh(g, mat, ids.length); m.addEventListener('dispose', () => g.dispose()); m.name = name; m.receiveShadow = true; m.castShadow = false;
    ids.forEach((i, n) => setze(m, g, i, n, daten.m, i * 7)); m.computeBoundingSphere(); return m;
  };
  return {
    bereit,
    get anzahl() { return daten?.n ?? 0; },
    // InstancedMeshes der Dachdinge einer Hauskachel (Nummer i*NK+j); leere Liste ohne Dinge
    fuerKachel(k) {
      const ids = je?.get(k); if (!ids?.length) return [];
      const f = [], s = [], d = []; let z = 0;
      for (const i of ids) { const t = daten.m[i * 7 + 6]; if (t === 0) { if (!SPAREN || (z++ & 1) === 0) f.push(i); } else if (t === 1) s.push(i); else if (!SPAREN) d.push(i); }
      const aus = [];
      const mf = bauen(f, geoF, matF, 'dachfenster', (m, g, i, n, a, o) => { E.set(a[o + 4], a[o + 3], 0); Q.setFromEuler(E); P.set(a[o], a[o + 1], a[o + 2]); M.compose(P, Q, S.set(1, 1, 1)); m.setMatrixAt(n, M); });
      if (mf) { const v = new Float32Array(f.length); f.forEach((i, n) => v[n] = daten.m[i * 7 + 5]); mf.geometry.setAttribute('aVar', new THREE.InstancedBufferAttribute(v, 1)); aus.push(mf); }
      const ms = bauen(s, geoS, matS, 'schornstein', (m, g, i, n, a, o) => { E.set(0, a[o + 3], 0); Q.setFromEuler(E); P.set(a[o], a[o + 1], a[o + 2]); M.compose(P, Q, S.set(1 + (a[o + 5] ? 0.12 : 0), a[o + 4], 1 + (a[o + 5] ? 0.12 : 0))); m.setMatrixAt(n, M); });
      if (ms) { ms.castShadow = true; aus.push(ms); }
      const md = bauen(d, geoD, matD, 'schuessel', (m, g, i, n, a, o) => { E.set(0, a[o + 3], 0); Q.setFromEuler(E); P.set(a[o], a[o + 1], a[o + 2]); M.compose(P, Q, S.set(1, 1, 1)); m.setMatrixAt(n, M); m.setColorAt(n, C.setHex(TON[a[o + 5] | 0])); });
      if (md) aus.push(md);
      return aus;
    },
  };
}
