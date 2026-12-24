// 23.12.2026 Haltungen der Bewohner im Versteck (client/kauern.mjs), nachgemessen an allen zwölf Zivilfiguren mit ihrer Haut: passt unter die Tischplatte, nichts steckt im Boden oder schwebt,
// Hände am Kopf, Gelenke in ihren Grenzen (Knie 150°, Hüfte 128°, Ellbogen 140°)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const Z = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), U = p => pathToFileURL(path.join(Z, p)).href, DIR = path.join(Z, 'client/modelle/menschen');
registerHooks({ resolve: (s, c, weiter) => s === 'three' ? { url: U('client/lib/three.module.js'), shortCircuit: true } : weiter(s, c) });
globalThis.self ??= globalThis;
const THREE = await import(U('client/lib/three.module.js')), { GLTFLoader } = await import(U('client/lib/jsm/loaders/GLTFLoader.js')), { MeshoptDecoder } = await import(U('client/lib/jsm/libs/meshopt_decoder.module.js'));
const { haltungClip, HALTUNG } = await import(U('client/kauern.mjs')), { MENSCH_ARTEN, MENSCH_ANIM } = await import(U('gemeinsam/menschen.mjs')), { MOEBEL } = await import(U('gemeinsam/moebelkatalog.mjs'));
const PLATTE = MOEBEL.esstisch.h - 0.05;   // m Unterkante der Tischplatte

// GLB ohne Bilder und Materialien laden (Node hat keine Bilddekodierung)
async function lade(name) {
  const b = fs.readFileSync(path.join(DIR, name + '.glb')), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), rest = b.subarray(20 + n);
  delete j.images; delete j.textures; delete j.samplers; j.materials = j.materials?.map(m => ({ name: m.name }));
  let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]); const kopf = Buffer.alloc(20); kopf.write('glTF'); kopf.writeUInt32LE(2, 4); kopf.writeUInt32LE(20 + js.length + rest.length, 8); kopf.writeUInt32LE(js.length, 12); kopf.write('JSON', 16);
  const alles = Buffer.concat([kopf, js, rest]), lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((ja, nein) => lader.parse(alles.buffer.slice(alles.byteOffset, alles.byteOffset + alles.length), '', ja, nein));
}
const zivil = MENSCH_ARTEN.filter(a => !a.soldat).map(a => a.name);

test('Netzwerte der Haltungen vorhanden', () => { for (const n of Object.keys(HALTUNG)) assert.ok(MENSCH_ANIM.includes(n), n); assert.equal(zivil.length, 12); });

test('Kauern und Aufschauen: Höhe, Boden, Hände, Gelenke', async () => {
  await MeshoptDecoder.ready; const V = () => new THREE.Vector3(), p = V();
  for (const name of zivil) {
    const g = await lade(name), s = g.scene, stehen = g.animations.find(a => a.name === 'stehen'), k = n => s.getObjectByName(n), W = n => k(n).getWorldPosition(V());
    const beugung = (a, b, c) => 180 - THREE.MathUtils.radToDeg(W(a).sub(W(b)).angleTo(W(c).sub(W(b))));
    s.updateMatrixWorld(true); const beckenStand = k('Hips').getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const n of Object.keys(HALTUNG)) {
      const clip = haltungClip(s, stehen, n), m = new THREE.AnimationMixer(s); m.clipAction(clip).play();
      for (const t of [0, 1.1]) {
        m.setTime(t); s.updateMatrixWorld(true); let unten = 9, oben = -9;
        s.traverse(o => { if (!o.isSkinnedMesh) return; o.skeleton.update(); const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 2) { o.getVertexPosition(i, p); o.localToWorld(p); unten = Math.min(unten, p.y); oben = Math.max(oben, p.y); } });
        const wo = `${name} ${n} ${t}s`; assert.ok(unten > -0.035 && unten < 0.04, `${wo}: tiefster Punkt ${unten.toFixed(3)}`);
        if (n !== 'aufschauen') assert.ok(oben < PLATTE + 0.01, `${wo}: höchster Punkt ${oben.toFixed(2)}, Tischplatte ab ${PLATTE}`); else assert.ok(oben > 0.8 && oben < 1.1, `${wo}: ${oben.toFixed(2)}`);
        const becken = new THREE.Euler().setFromQuaternion(k('Hips').getWorldQuaternion(new THREE.Quaternion()).multiply(beckenStand)).x * 180 / Math.PI;
        for (const seite of ['Left', 'Right']) {
          const knie = beugung(seite + 'UpLeg', seite + 'Leg', seite + 'Foot'), ell = beugung(seite + 'Arm', seite + 'ForeArm', seite + 'Hand'), o = W(seite + 'Leg').sub(W(seite + 'UpLeg')), huefte = becken + Math.atan2(o.z, -o.y) * 180 / Math.PI;
          assert.ok(knie <= 150, `${wo}: Knie ${knie.toFixed(0)}`); assert.ok(ell <= 140, `${wo}: Ellbogen ${ell.toFixed(0)}`); assert.ok(huefte <= 128, `${wo}: Hüfte ${huefte.toFixed(0)}`);
          if (n === 'kauern') assert.ok(W(seite + 'Hand').distanceTo(W('Head')) < 0.24, `${wo}: Hand am Kopf`);
        }
      }
      m.stopAllAction(); m.uncacheRoot(s);
    }
  }
});
