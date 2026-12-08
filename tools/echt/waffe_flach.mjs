// Backt ein Waffen-/Gegenstandsmodell flach: Weltlage aller Netzknoten (bei Haut: Bindepose) wird in die Eckpunkte übernommen; ein Knoten je Netz an der Szenenwurzel, ohne Haut.
import * as THREE from 'three';
export function flach(doc) {
  const root = doc.getRoot(), szene = root.listScenes()[0], Mt = new THREE.Matrix4(), v = new THREE.Vector3(), nv = new THREE.Vector3();
  for (const n of root.listNodes().filter(n => n.getMesh())) {
    const W = new THREE.Matrix4().fromArray(n.getWorldMatrix()), skin = n.getSkin();
    let skm = null;
    if (skin) { const J = skin.listJoints(), ib = skin.getInverseBindMatrices().getArray(); skm = J.map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ib, i * 16))); }
    const NM = skm ? skm.map(m => new THREE.Matrix3().getNormalMatrix(m)) : new THREE.Matrix3().getNormalMatrix(W);
    for (const p of n.getMesh().listPrimitives()) {
      const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), cnt = pos.getCount(), P = new Float32Array(cnt * 3), N = nor ? new Float32Array(cnt * 3) : null, a = [0, 0, 0], jv = [0, 0, 0, 0], wv = [0, 0, 0, 0], J = p.getAttribute('JOINTS_0'), Wt = p.getAttribute('WEIGHTS_0');
      for (let i = 0; i < cnt; i++) {
        pos.getElement(i, a); const o = new THREE.Vector3(), on = new THREE.Vector3(); let nn = [0, 0, 0]; if (nor) nor.getElement(i, nn);
        if (skm && J) { J.getElement(i, jv); Wt.getElement(i, wv); for (let k = 0; k < 4; k++) if (wv[k] > 0) { o.addScaledVector(v.set(a[0], a[1], a[2]).applyMatrix4(skm[jv[k]]), wv[k]); if (N) on.addScaledVector(nv.set(...nn).applyMatrix3(NM[jv[k]]), wv[k]); } }
        else { o.set(a[0], a[1], a[2]).applyMatrix4(W); if (N) on.set(...nn).applyMatrix3(NM); }
        P.set([o.x, o.y, o.z], i * 3); if (N) { on.normalize(); N.set([on.x, on.y, on.z], i * 3); }
      }
      pos.setArray(P); if (N) nor.setArray(N);
      for (const s of p.listSemantics()) if (/^(JOINTS|WEIGHTS|TANGENT|COLOR)/.test(s) || /^TEXCOORD_([1-9])/.test(s)) p.setAttribute(s, null);
    }
    n.setSkin(null);
  }
  for (const c of szene.listChildren()) szene.removeChild(c);
  for (const n of root.listNodes()) { if (n.getMesh()) { n.getParentNode()?.removeChild(n); n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]); szene.addChild(n); } }
  for (const a of root.listAnimations()) a.dispose();
  for (const s of root.listSkins()) s.dispose();
}
