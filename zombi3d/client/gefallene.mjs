// 19.12. LVL2 Stufe 4 (Gregor: „Tote, Leichen die auf dem Rücken oder Bauch liegen, zu 80 % in der Farbe getrockneten Schlamms“): Gefallene im Niemandsland,
// an Draht, Zähnen und Panzergraben (verteidigung.json „tote“: [x, z, Blickrichtung, Bauch 0/1, Seite 'n'|'bw', Figur]). Nur Kulisse: keine Kollision, nicht durchsuchbar.
// Je Figur wird die Endpose des Todes-Clips (Rückenlage) einmal in feste Geometrie gebacken; Bauchlage = dieselbe Pose um die Körperlängsachse gedreht und abgesenkt.
// Verteilt als Instanzen je 250-m-Feld (THREE.LOD: jenseits SICHT nichts), Schlammüberzug im Shader (Rauschen je Leiche, unten dichter).
import * as THREE from 'three';
import { Figur, figurLaden } from './figur.mjs';

const FELD = 250, SICHT = 230;
const sichtbar = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

async function backen(name) {
  const d = await figurLaden(name).catch(() => null); if (!d) return null;
  const f = new Figur(d, ''); f.setzeAnim('boden');
  const a = f.aktiv; if (!f.mixer || !a || f.anim !== 'boden') { f.entsorgen(); return null; }
  f.mixer.stopAllAction(); a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.setEffectiveWeight(1); a.play(); a.time = a.getClip().duration - 1e-3; a.timeScale = 1;
  f.mixer.update(0); f.gruppe.updateMatrixWorld(true);   // nur die Endpose des Todes-Clips (ohne Überblendung aus dem Stehen)
  const teile = [], v = new THREE.Vector3();
  f.gruppe.traverse(o => {
    if (!o.isMesh || !sichtbar(o) || !o.geometry?.attributes?.position) return;
    const g = o.geometry, p = g.attributes.position, pos = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { if (o.isSkinnedMesh) o.getVertexPosition(i, v); else v.fromBufferAttribute(p, i); v.applyMatrix4(o.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (g.attributes.uv) ng.setAttribute('uv', g.attributes.uv);
    if (g.index) ng.setIndex(g.index); for (const gr of g.groups) ng.addGroup(gr.start, gr.count, gr.materialIndex);
    teile.push({ geo: ng, mat: o.material });
  });
  f.entsorgen();
  if (!teile.length) return null;
  // Mitte und Längsachse (Hauptachse der Punkte in x/z), Boden auf y = 0
  let sx = 0, sz = 0, n = 0, ymin = Infinity, ymax = -Infinity;
  for (const t of teile) { const a = t.geo.attributes.position.array; for (let i = 0; i < a.length; i += 3) { sx += a[i]; sz += a[i + 2]; n++; ymin = Math.min(ymin, a[i + 1]); ymax = Math.max(ymax, a[i + 1]); } }
  const cx = sx / n, cz = sz / n; let xx = 0, zz = 0, xz = 0;
  for (const t of teile) { const a = t.geo.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const x = a[i] - cx, z = a[i + 2] - cz; xx += x * x; zz += z * z; xz += x * z; } }
  const ach = 0.5 * Math.atan2(2 * xz, xx - zz), ax = new THREE.Vector3(Math.cos(ach), 0, Math.sin(ach));
  const ruecken = teile.map(t => { const g = t.geo.clone(); g.translate(-cx, -ymin, -cz); g.computeVertexNormals(); return { geo: g, mat: t.mat }; });
  const mitte = (ymax - ymin) / 2, bauch = teile.map(t => {
    const g = t.geo.clone(); g.translate(-cx, -ymin - mitte, -cz); g.applyMatrix4(new THREE.Matrix4().makeRotationAxis(ax, Math.PI));
    const a = g.attributes.position.array; let y0 = Infinity; for (let i = 1; i < a.length; i += 3) y0 = Math.min(y0, a[i]);
    g.translate(0, -y0, 0); g.computeVertexNormals(); return { geo: g, mat: t.mat };
  });
  for (const t of teile) t.geo.dispose();
  return { ruecken, bauch, dreiecke: ruecken.reduce((s, t) => s + (t.geo.index ? t.geo.index.count : t.geo.attributes.position.count) / 3, 0) };
}

// Schlammüberzug: getrockneter Schlamm (sRGB ≈ 112,100,86) deckt rund 80 %, unten (am Boden) fast alles; je Leiche anderes Muster
const schlammMat = new Map();
function schlammig(m) {
  if (Array.isArray(m)) return m.map(schlammig);
  let s = schlammMat.get(m); if (s) return s;
  s = m.clone(); s.roughness = 1; s.metalness = 0; if ('emissive' in s) s.emissive?.set?.(0);
  s.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGfO; varying vec2 vGfS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vGfO = position;\n#ifdef USE_INSTANCING\n vGfS = instanceMatrix[3].xz;\n#else\n vGfS = vec2(0.0);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGfO; varying vec2 vGfS;
float gfH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float gfW(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gfH(i), gfH(i + vec3(1, 0, 0)), f.x), mix(gfH(i + vec3(0, 1, 0)), gfH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(gfH(i + vec3(0, 0, 1)), gfH(i + vec3(1, 0, 1)), f.x), mix(gfH(i + vec3(0, 1, 1)), gfH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 q = vGfO + vec3(vGfS.x * 0.37, 0.0, vGfS.y * 0.53);
   float n = gfW(q * 5.0) * 0.6 + gfW(q * 14.0 + 3.1) * 0.4, unten = 1.0 - smoothstep(0.08, 0.32, vGfO.y);
   float deck = smoothstep(0.3, 0.4, n + unten * 0.35);
   vec3 sch = vec3(0.16, 0.133, 0.10) * (0.7 + 0.5 * gfW(q * 31.0));
   sch = mix(sch, vec3(0.05, 0.036, 0.024), unten * 0.6);
   diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, sch, deck); }`);
  };
  s.customProgramCacheKey = () => 'gefallen';
  schlammMat.set(m, s); return s;
}

// 20.12. Gregor („ein Toter schwebt dort auch“): Ein Toter an der Grabenkante lag mit der Mitte auf dem Rand und ragte frei über den Graben.
// Liegt der Boden im Umkreis des Körpers (8 Punkte auf 0,95 m) mehr als 0,25 m anders als in der Mitte, rutscht er um bis zu 3 m an den nächsten ebenen Platz.
export function liegeplatz(hoehe, x, z) {
  const uneben = (px, pz) => { const h0 = hoehe(px, pz); let m = 0; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m = Math.max(m, Math.abs(hoehe(px + Math.cos(a) * 0.95, pz + Math.sin(a) * 0.95) - h0)); } return m; };
  if (uneben(x, z) <= 0.25) return [x, z];
  let best = [x, z], bm = Infinity;
  for (let d = 0.5; d <= 3.001; d += 0.5) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, m = uneben(px, pz); if (m <= 0.25) return [px, pz]; if (m < bm) { bm = m; best = [px, pz]; } }
  return best;
}

export async function gefalleneZeichnen(scene, daten) {
  const tote = daten.vtg?.tote, gel = daten.gelaende; if (!tote?.length || !gel) return null;
  const t0 = performance.now(), namen = [...new Set(tote.map(t => t[5]))], form = new Map();
  await Promise.all(namen.map(async n => form.set(n, await backen(n).catch(e => { console.warn('[gefallene]', n, e); return null; }))));
  const gruppe = new THREE.Group(); gruppe.name = 'gefallene';
  const felder = new Map();
  for (const t of tote) { const k = Math.floor(t[0] / FELD) * 1000 + Math.floor(t[1] / FELD); (felder.get(k) ?? felder.set(k, []).get(k)).push(t); }
  const O = new THREE.Object3D(), oben = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(), q = new THREE.Quaternion(); let anzahl = 0, dr = 0;
  for (const liste of felder.values()) {
    const mx = liste.reduce((s, t) => s + t[0], 0) / liste.length, mz = liste.reduce((s, t) => s + t[1], 0) / liste.length, my = gel.hoeheAn(mx, mz);
    const lod = new THREE.LOD(), nah = new THREE.Group(); lod.position.set(mx, my, mz);
    const art = new Map(); for (const t of liste) { if (!form.get(t[5])) continue; const k = t[5] + (t[3] ? '|b' : '|r'); (art.get(k) ?? art.set(k, []).get(k)).push(t); }
    for (const [k, l] of art) {
      const f = form.get(k.split('|')[0]), teile = k.endsWith('|b') ? f.bauch : f.ruecken;
      for (const { geo, mat } of teile) {
        const im = new THREE.InstancedMesh(geo, schlammig(mat), l.length);
        l.forEach(([x0, z0, w], i) => {
          const [x, z] = liegeplatz((a, b) => gel.hoeheAn(a, b), x0, z0), h = gel.hoeheAn(x, z), e = 0.7; nrm.set(gel.hoeheAn(x - e, z) - gel.hoeheAn(x + e, z), 2 * e, gel.hoeheAn(x, z - e) - gel.hoeheAn(x, z + e)).normalize();
          q.setFromUnitVectors(oben, nrm); O.quaternion.setFromAxisAngle(oben, w).premultiply(q);
          O.position.set(x - mx, h - my - 0.03, z - mz); O.scale.set(1, 1, 1); O.updateMatrix(); im.setMatrixAt(i, O.matrix);
        });
        im.castShadow = false; im.receiveShadow = true; im.computeBoundingSphere(); nah.add(im);
      }
      anzahl += l.length; dr += f.dreiecke * l.length;
    }
    lod.addLevel(nah, 0); lod.addLevel(new THREE.Object3D(), SICHT); gruppe.add(lod);
  }
  scene.add(gruppe);
  console.log(`[gefallene] ${anzahl} Tote, ${namen.length} Figuren, ${Math.round(dr / 1000)}k Dreiecke gesamt, ${Math.round(performance.now() - t0)} ms`);
  return { gruppe };
}
