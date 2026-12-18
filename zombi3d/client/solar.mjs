// Solarmodule auf den Häusern (Gregor 13.12.): welt/solar.bin (tools/solar_bauen.py) = ein Modul je Instanz mit Kachelnummer; je Hauskachel ein InstancedMesh
// (client/haeuser.mjs hängt es an den Kachelinhalt). Eine Instanz = ein Lauf direkt nebeneinander liegender Module einer Reihe: ein flaches Rechteck (2 Dreiecke) n x 1,03 m
// breit, 1,7 m lang; die Textur (ein Modul mit 3 cm Fuge: dunkelblaue Zellen mit Raster, Alurahmen) wiederholt sich im Shader n-mal (aRep). Rückseite dunkelgrau.
// Kriegskarte (kriegU aus haeuser.mjs): G > 0,3 = Dach hat ein Loch/ist eingestürzt → Modul fällt dort weg (gleiche Lochform wie das Dach), R = Ruß dunkelt ab.
// Aufschnitt (schnittAnwenden) und Hallenlöcher (dachLochAnwenden) wirken wie auf dem Dach. Kein Schattenwurf, aber Schatten empfangen.
import * as THREE from 'three';
import { binLesen, jeKachel } from '../gemeinsam/binaer.mjs';
import { schnittAnwenden, dachLochAnwenden } from './innenschnitt.mjs';
import { DACH_SD } from './dachschaden.mjs';

export const MODUL_B = 1.03, MODUL_L = 1.7, MODUL_AUF = 0.02;   // MODUL_B = Rastermaß mit Fuge

const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return 0.5*vn(p)+0.3*vn(p*2.1+3.7)+0.2*vn(p*4.3+9.1); }
`;

function zellenTextur(maxAniso) {
  let W = 264; const H = 435, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const rahmen = 7, fu = 4;
  g.fillStyle = '#1b1d21'; g.fillRect(0, 0, W, H);   // Fuge zwischen den Modulen
  g.translate(fu, 0); const W0 = W; W = W0 - 2 * fu;
  g.fillStyle = '#b9bec4'; g.fillRect(0, 0, W, H);                       // Alurahmen
  g.fillStyle = '#6f757c'; g.fillRect(rahmen - 2, rahmen - 2, W - 2 * rahmen + 4, H - 2 * rahmen + 4);   // dunkle Fuge innen
  g.fillStyle = '#0d1530'; g.fillRect(rahmen, rahmen, W - 2 * rahmen, H - 2 * rahmen);
  const nx = 6, ny = 10, zw = (W - 2 * rahmen) / nx, zh = (H - 2 * rahmen) / ny;
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = rahmen + i * zw + 1.5, y = rahmen + j * zh + 1.5, w = zw - 3, h = zh - 3, t = r();
    const gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, `rgb(${22 + t * 8}, ${38 + t * 10}, ${88 + t * 14})`); gr.addColorStop(1, `rgb(${14 + t * 6}, ${26 + t * 8}, ${66 + t * 12})`);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(190,205,235,0.55)';                              // Sammelschienen
    for (let b = 1; b <= 3; b++) g.fillRect(x + w * b / 4 - 0.6, y, 1.2, h);
    g.fillStyle = 'rgba(120,140,190,0.18)';                              // feine Finger
    for (let f = 1; f < 14; f++) g.fillRect(x, y + h * f / 14, w, 0.5);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function modulGeo() { return new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, MODUL_AUF, 0); }   // liegt, Oberseite +y, Einheit 1 x 1 (Skalierung je Lauf)

// basis: Weltordner; kriegU: Uniforms der Kriegskarte (client/haeuser.mjs); gibt { bereit, fuerKachel(k), anzahl } zurück
export function baueSolar({ basis, renderer, envMap, kriegU }) {
  let daten = null, je = null;
  const bereit = fetch(basis + 'solar.bin').then(r => r.ok ? r.arrayBuffer() : null).then(buf => {
    if (!buf) return;
    const bin = binLesen(buf); daten = { m: bin.feld('m'), n: bin.feld('m').length / 6 }; je = jeKachel(bin.feld('t'));
  }).catch(() => { daten = null; });
  const mat = new THREE.MeshStandardMaterial({ map: zellenTextur(renderer.capabilities.getMaxAnisotropy()), roughness: 0.28, metalness: 0.35, envMap, envMapIntensity: 0.9, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, kriegU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRep; varying vec2 vRep;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRep = uv * vec2(aRep, 1.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `vec4 sampledDiffuseColor = textureGrad(map, vec2(fract(vRep.x), vRep.y), dFdx(vRep), dFdy(vRep));
      diffuseColor *= gl_FrontFacing ? sampledDiffuseColor : vec4(0.1, 0.105, 0.11, 1.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tKrieg; uniform vec4 uKriegA; varying vec2 vRep;\n' + NOISE + DACH_SD)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 kuv = (vSW.xz - uKriegA.xy) * uKriegA.zw;
          vec4 k = uKriegA.z > 0.0 && kuv.x > 0.0 && kuv.x < 1.0 && kuv.y > 0.0 && kuv.y < 1.0 ? texture2D(tKrieg, kuv) : vec4(0.0);
          if (dachSd(vSW.xz) > -0.15) discard;   // gleiche Lochform wie das Dach (client/dachschaden.mjs)
          diffuseColor.rgb *= 1.0 - 0.75 * k.r; }`);
  };
  mat.customProgramCacheKey0 = () => 'solar';
  schnittAnwenden(mat); dachLochAnwenden(mat);
  const geo = modulGeo(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, MODUL_L + MODUL_B - 1);   // Länge samt Reihenfuge (3 cm): keine Lücke, durch die das Dach blitzt
  return {
    bereit, mat,   // mat: Glanz je Tageszeit über haus.spiegel (client/haeuser.mjs, client/nachtlicht.mjs)
    get anzahl() { return daten?.n ?? 0; },
    // InstancedMesh der Module einer Hauskachel (Nummer i*NK+j) oder null
    fuerKachel(k) {
      const ids = je?.get(k); if (!ids?.length) return null;
      const geoJe = geo.clone(), m = new THREE.InstancedMesh(geoJe, mat, ids.length); m.addEventListener('dispose', () => geoJe.dispose()); m.name = 'solar'; m.receiveShadow = true; m.castShadow = false;
      const rep = new Float32Array(ids.length);
      ids.forEach((i, n) => { const a = daten.m, o = i * 6; E.set(a[o + 4], a[o + 3], 0); Q.setFromEuler(E); P.set(a[o], a[o + 1], a[o + 2]); S.x = a[o + 5] * MODUL_B; rep[n] = a[o + 5]; M.compose(P, Q, S); m.setMatrixAt(n, M); });
      geoJe.setAttribute('aRep', new THREE.InstancedBufferAttribute(rep, 1));
      m.computeBoundingSphere(); return m;
    },
  };
}
