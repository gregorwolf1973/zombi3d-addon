// 10.12. Leichensäcke des feindlichen Bergetrupps (Server: server/bergung.mjs, Nachricht 'sack'). Modell „Body Bag01“ von AaronJC (CC BY 4.0), siehe CREDITS.md.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';

export const SACK_MAX = 40;
const SACK_LAGE = 0.27;   // m je Lage im Stapel (Sack 0,33 m hoch, liegt etwas ein)

export class LeichensackKlient {
  // k: { netz, scene, gelaende }
  constructor(k) { Object.assign(this, k); this.liste = []; this.netze = null; this.laedt = null; this.netz.ereignis.sack = m => this.setzen(m); }
  setzen(m) {
    this.liste = m.map(([x, z, w, lage = 0]) => ({ x: x / 100, z: z / 100, w: w / 100, lage }));   // 13.12. lage: Stapel (server/bergung.mjs STAPEL)
    if (this.netze) return this.zeichnen();
    if (this.liste.length) this.laedt ??= this.laden().then(() => this.zeichnen()).catch(e => { this.laedt = null; console.warn('Leichensack nicht geladen', e); });
  }
  async laden() {
    const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
    const g = await lader.loadAsync('modelle/leichensack.glb'); g.scene.updateMatrixWorld(true);
    this.netze = [];
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, SACK_MAX); im.count = 0; im.frustumCulled = false; im.receiveShadow = true;
      this.netze.push({ im, basis: o.matrixWorld.clone() }); this.scene.add(im);
    });
  }
  zeichnen() {
    const m = new THREE.Matrix4(), dreh = new THREE.Quaternion(), hoch = new THREE.Vector3(0, 1, 0), eins = new THREE.Vector3(1, 1, 1);
    for (const { im, basis } of this.netze) {
      this.liste.forEach((s, i) => {
        m.compose(new THREE.Vector3(s.x, this.gelaende.hoeheAn(s.x, s.z, 0) + s.lage * SACK_LAGE, s.z), dreh.setFromAxisAngle(hoch, s.w + (s.lage ? (((s.x * 7 + s.z * 13) % 1) - 0.5) * 0.12 : 0)), eins).multiply(basis);   // oben leicht verdreht
        im.setMatrixAt(i, m);
      });
      im.count = this.liste.length; im.instanceMatrix.needsUpdate = true;
    }
  }
}
