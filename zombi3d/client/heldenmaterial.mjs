// E15: VRoid-Helden kommen mit „unlit“-Material (KHR_materials_unlit → MeshBasicMaterial) und ohne Normalen – nachts leuchteten sie weiß. HeldMaterial ist ein Lambert-Material, das
// bei hellem Himmelslicht genau wie unlit aussieht (Textur 1:1) und mit der Dunkelheit zum normal beleuchteten Material überblendet: Tageszeit, Dämpfung im Haus, Taschenlampen und
// Mündungsfeuer wirken wie bei den anderen Helden (nie heller als die Textur). Der Anteil kommt im Shader aus dem Halbkugellicht der Szene (Farbe × Stärke), also ohne Zustand in JS;
// Vorschaubild und Werkstatt (helles weißes Licht) bleiben damit unverändert.
import * as THREE from 'three';

// Helligkeit des Himmelslichts: ab TAG reines unlit, bis NACHT rein beleuchtet (Tag ≈ 1,1; Nacht ≈ 0,08; tags im Haus ≈ 0,55)
export const HIMMEL_NACHT = 0.12, HIMMEL_TAG = 1.05;

export class HeldMaterial extends THREE.MeshLambertMaterial {
  onBeforeCompile(shader) {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_lambert_fragment>', '#include <lights_lambert_fragment>\nmaterial.diffuseColor = vec3( 1.0 );')   // Licht ohne Eigenfarbe sammeln
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', `float nachtAnteil = 0.0;
	#if NUM_HEMI_LIGHTS > 0
		nachtAnteil = 1.0 - smoothstep( ${HIMMEL_NACHT.toFixed(3)}, ${HIMMEL_TAG.toFixed(3)}, dot( hemisphereLights[ 0 ].skyColor, vec3( 0.2126, 0.7152, 0.0722 ) ) );
	#endif
	vec3 licht = min( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3( 1.0 ) );
	vec3 outgoingLight = min( diffuseColor.rgb * mix( vec3( 1.0 ), licht, nachtAnteil ) + totalEmissiveRadiance, diffuseColor.rgb * 1.05 );   // P4: auch unter der Laterne nicht heller als die Textur`);
  }
  customProgramCacheKey() { return 'heldmaterial'; }
}

// Normalen nachrechnen (fehlen in den unlit-Modellen), an Texturnähten über gleiche Orte gemittelt
function normalenErgaenzen(g) {
  if (g.attributes.normal) return;
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, summen = new Map(), schluessel = i => `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
  for (let i = 0; i < p.count; i++) { const k = schluessel(i), s = summen.get(k) ?? summen.set(k, new THREE.Vector3()).get(k); s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i); }
  const v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.copy(summen.get(schluessel(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
}

// Alle unlit-Materialien eines geladenen Modells ersetzen (gleiche Quelle → gleiches neues Material)
export function unlitBeleuchten(wurzel) {
  const neu = new Map(), ersetzen = m => {
    if (!m.isMeshBasicMaterial) return m;
    let h = neu.get(m);
    if (!h) {
      h = new HeldMaterial({ name: m.name, color: m.color, map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest, transparent: m.transparent, opacity: m.opacity, side: m.side, depthWrite: m.depthWrite, vertexColors: m.vertexColors });
      neu.set(m, h);
    }
    return h;
  };
  wurzel.traverse(o => {
    if (!o.isMesh || ![].concat(o.material).some(m => m.isMeshBasicMaterial)) return;
    normalenErgaenzen(o.geometry);
    o.material = Array.isArray(o.material) ? o.material.map(ersetzen) : ersetzen(o.material);
  });
  return neu.size;
}
