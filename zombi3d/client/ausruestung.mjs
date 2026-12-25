// 0.91.0 Ausrüstung der Soldaten (Gregor: B1–B7 – Westen, Helme, Headset, Funkgerät, Funk-Rucksack; Sketchfab CC BY 4.0, siehe CREDITS.md;
// gebaut von tools/ausruestung_bauen.mjs nach client/modelle/ausruestung/, echte Größe, Vorderseite +z, oben +y).
// Jede Figur bekommt nur, was ihr fehlt (die Rocketbox-Feinde tragen Helm und Weste schon im Modell). Der Sitz wird je Figur EINMAL aus dem Körper selbst
// gemessen: Kopf- und Rumpf-Ecken aus den gehäuteten Eckpunkten, die am Kopf- bzw. Brustknochen hängen. Danach hängt das Teil am Knochen und geht mit.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { knochenStd } from './sockets.mjs';

// 0.93.0 Gregor: „Die Zusatzausstattung (Schutzweste usw.) soll nicht am Körper gezeigt werden, sondern nur als Ausrüstung verfügbar sein“ –
// Anzeige am Körper aus (Code und Modelle bleiben); Helm und Westen gibt es als Gegenstände (gemeinsam/gegenstaende.mjs, westen.mjs)
export const AM_KOERPER = false;
export const AUS_SICHT = 45;   // weiter weg nicht gezeichnet (klein, spart Zeichenaufrufe)
// Teile je Soldatenart; „jeder“: nur jeder n-te dieser Art (nach Netz-Id)
export const AUSRUESTUNG = {
  g_s1: [{ t: 'b4_funkgeraet', jeder: 3 }], g_s2: [{ t: 'b5_funk', jeder: 4 }], g_s3: [], g_s4: [{ t: 'b4_funkgeraet', jeder: 2 }], g_s5: [{ t: 'b5_funk', jeder: 3 }],
  g_s6: [], g_s7: [],
  b_s1: [{ t: 'b6_helm' }, { t: 'b7_weste' }, { t: 'b5_funk', jeder: 4 }],
  b_s2: [{ t: 'b4_funkgeraet', jeder: 2 }],
  b_s3: [{ t: 'b3_helm' }, { t: 'b1_weste' }],
  b_s4: [{ t: 'b7_weste' }], b_s5: [{ t: 'b7_weste' }],
  b_s6: [{ t: 'b2_headset' }, { t: 'b7_weste' }], b_s7: [{ t: 'b2_headset' }, { t: 'b7_weste' }],
};
// 10.12. Gregor: Helm und Weste am Körper, wenn der Spieler sie trägt (client/tracht.mjs) – zuerst nur Tobias (bw_m5) zum Testen
export const TRACHT = Object.freeze({ figuren: new Set(['bw_m5', 'bw_m6']), weste: 'b8_weste' });
// Feinlage je Teil in m im Körperrahmen (y oben, z vorn), nach Gregors Vorgaben am Testbild: Weste B8 7 cm tiefer; 3 cm vor gleicht den vorn gestreckten Ring aus (tools/ausruestung_bauen.mjs)
const VERSATZ = { b8_weste: { y: -0.07, z: 0.04, kipp: -1.5, gedehnt: 0.0333 }, b9_rucksack: { y: -0.06, z: 0.02, kipp: -22 } };   // gedehnt: Front im Modell um so viel m nach vorn gezogen (tools/weste_dehnen.mjs; Gregor 10.12. „2 cm“: Modellmaß × Westenskala ≈ 0,6 = 2 cm am Soldaten) – Rücken bleibt, wo er war   // kipp: Grad um die Querachse (Arme) durch die Mitte des Teils, + = oben nach vorn, − = oben nach hinten (Gregor 10.12.: 1,5° nach hinten)
// Sitz: Knochen, Bezug (kopf/rumpf), Breite relativ zur gemessenen Breite, Lage
const SITZ = {
  helm: { knochen: 'Head', bezug: 'kopf', breite: 1.32 },
  headset: { knochen: 'Head', bezug: 'kopf', breite: 1.18 },
  weste: { knochen: 'Spine2', bezug: 'rumpf', skala: 0.95 },   // feste Größe: die Rumpfbreite enthält die Schultern
  funkgeraet: { knochen: 'Spine2', bezug: 'rumpf', skala: 1 },
  funk: { knochen: 'Spine2', bezug: 'rumpf', skala: 1 },
  rucksack: { knochen: 'Spine2', bezug: 'rumpf', skala: 1 },   // 22.12. Nachschub-Träger
};
const sitzArt = t => t.replace(/^b\d_/, '');
// BW: Westen und Helme Richtung Oliv (das Muster bleibt), die Teile der Gegenseite unverändert
const TOENUNG = { bw: { b1_weste: 0x9aa07a, b7_weste: 0xa6aa86, b6_helm: 0x9da283, b3_helm: 0xa4a88a } };

const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
const modelle = new Map(); let laedt = null, fertig = false;
export function ausruestungLaden() {
  return laedt ??= Promise.all([...new Set([...Object.values(AUSRUESTUNG).flat().map(a => a.t), TRACHT.weste, 'b9_rucksack'])].map(async t => {
    try {
      const g = (await lader.loadAsync(`modelle/ausruestung/${t}.glb`)).scene;
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const b = new THREE.Box3().setFromObject(g); modelle.set(t, { g, b });
    } catch (e) { console.warn('Ausrüstung', t, e.message); }
  })).then(() => { fertig = true; });
}
export const ausruestungBereit = () => fertig;   // erst wenn ALLE geladen sind (sonst fehlten Teile, die später kamen)

// Kopf- und Rumpf-Ecken der Figur im KÖRPERRAHMEN (x = links, y = oben, z = vorn – aus Schultern und Wirbelsäule; manche Ruheposen sind
// als Ganzes gedreht), dazu der Rahmen selbst (Quaternion im Raum der Figurengruppe). Gemessen in der Ruhepose.
export const MASS = new Map();
function rahmen(koerper, inv) {
  const P = n => { const b = knochenStd(koerper, n); return b && b.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv); };
  const l = P('UpperArm_L'), r = P('UpperArm_R'), unten = P('Spine'), oben = P('Head'); if (!l || !r || !unten || !oben) return new THREE.Quaternion();
  const x = l.sub(r).normalize(), z = new THREE.Vector3().crossVectors(x, oben.sub(unten)).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}
function messen(name, gruppe, koerper) {
  if (MASS.has(name)) return MASS.get(name);
  gruppe.updateMatrixWorld(true);
  const inv = gruppe.matrixWorld.clone().invert(), q = rahmen(koerper, inv), qi = q.clone().invert(), kopf = new THREE.Box3(), rumpf = new THREE.Box3(), v = new THREE.Vector3();
  gruppe.traverse(o => {
    if (!o.isSkinnedMesh || /^koppel/.test(o.name) || o.parent?.name === 'koppel') return;   // 0.99.98 Koppeltaschen (tools/koppel_tauschen.mjs) verschieben die Rumpfbox nicht
    const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, n = o.geometry.attributes.position.count, knochen = o.skeleton.bones;
    for (let i = 0; i < n; i += 2) {
      let best = 0, bw = -1; for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > bw) { bw = w; best = si.getComponent(i, c); } }
      const kn = knochen[best]?.name ?? ''; const istKopf = /Head|Eye|Jaw/.test(kn), istRumpf = /Spine1$|Spine2$/.test(kn);
      if (!istKopf && !istRumpf) continue;
      o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv).applyQuaternion(qi);
      (istKopf ? kopf : rumpf).expandByPoint(v);
    }
  });
  const m = kopf.isEmpty() || rumpf.isEmpty() ? null : { kopf, rumpf, q };
  MASS.set(name, m); return m;
}

// Lage des Teils im Raum der Figurengruppe (Matrix) aus den Maßen
function lage(t, m, mod) {
  const s = SITZ[sitzArt(t)], gb = mod.b, gm = gb.getSize(new THREE.Vector3()), gc = gb.getCenter(new THREE.Vector3());
  const B = s.bezug === 'kopf' ? m.kopf : m.rumpf, bm = B.getSize(new THREE.Vector3()), bc = B.getCenter(new THREE.Vector3());
  const k = s.skala ?? (bm.x * s.breite) / gm.x, p = new THREE.Vector3();
  switch (sitzArt(t)) {
    case 'helm': p.set(bc.x, B.max.y + 0.025 - gm.y * k / 2, bc.z + 0.005); break;   // Oberkante knapp über dem Scheitel
    case 'headset': p.set(bc.x, B.max.y - gm.y * k / 2 + 0.01, bc.z); break;
    case 'weste': p.set(bc.x, bc.y - 0.02, B.max.z - gm.z * k / 2 + 0.03); break;   // Vorderplatte knapp vor der Brust (hinten hängt oft Gepäck am Rumpf)
    case 'funkgeraet': p.set(bc.x + bm.x * 0.26, bc.y - 0.05, B.max.z + gm.z / 2 - 0.01); break;   // links vorn an der Brust
    case 'rucksack': p.set(bc.x, B.max.y + 0.02 - gm.y * k / 2, B.min.z + 0.03); break;   // die Trageriemen (vordere Hälfte des Modells) stecken im Rumpf, der Sack liegt am Rücken an
    case 'funk': p.set(bc.x, bc.y + 0.02, B.min.z - gm.z * k / 2 + 0.03); break;   // auf dem Rücken
  }
  const v = VERSATZ[t]; if (v) { p.y += v.y ?? 0; p.z += (v.z ?? 0) + (v.gedehnt ?? 0) * k; }
  if (v?.kipp) {   // Q · T(p) · Rx · T(−Mitte) · S
    const M = new THREE.Matrix4().makeRotationFromQuaternion(m.q).multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)).multiply(new THREE.Matrix4().makeRotationX(v.kipp * Math.PI / 180));
    return M.multiply(new THREE.Matrix4().makeTranslation(-gc.x * k, -gc.y * k, -gc.z * k)).multiply(new THREE.Matrix4().makeScale(k, k, k));
  }
  return new THREE.Matrix4().compose(p.sub(gc.multiplyScalar(k)).applyQuaternion(m.q), m.q, new THREE.Vector3(k, k, k));
}

const tonMat = new Map();
function toenen(o, farbe) {
  o.traverse(x => {
    if (!x.isMesh || !farbe) return;
    const key = x.material.uuid + farbe; let m = tonMat.get(key);
    if (!m) { m = x.material.clone(); m.color.multiply(new THREE.Color(farbe)); tonMat.set(key, m); }
    x.material = m;
  });
}

// Teile an die Figur hängen; true = erledigt (auch wenn nichts passt), false = Modelle noch nicht geladen
export function anlegen(fig, art, figurName, id, seite, quelle, eigeneListe = null, ablage = 'teile') {   // quelle: Szene der Figurdaten (Ruhepose); eigeneListe/ablage: Tracht (client/tracht.mjs)
  const liste = eigeneListe ?? (AUSRUESTUNG[art] ?? []).filter(a => !a.jeder || globalThis.__ausAlle || id % a.jeder === 0);
  if (!liste.length) return true;
  if (!ausruestungBereit()) { ausruestungLaden(); return false; }
  const g = fig.gruppe, alt = { p: g.position.clone(), q: g.quaternion.clone(), s: g.scale.clone(), rx: g.rotation.x };
  // in der Ruhepose messen und anhängen (aufrecht; sonst verdrehen Zielhaltung und Ducken den Rumpf): Knochen merken, Bindepose, danach zurück
  const knochen = []; g.traverse(o => { if (o.isBone) knochen.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
  const ruhe = new Map(); quelle?.traverse(o => { if (o.isBone) ruhe.set(o.name, o); });   // Ruhepose aus dem ungeklonten Modell (wird nie animiert)
  for (const [o] of knochen) { const r = ruhe.get(o.name); if (r) { o.position.copy(r.position); o.quaternion.copy(r.quaternion); o.scale.copy(r.scale); } }
  g.position.set(0, 0, 0); g.quaternion.identity(); g.scale.set(1, 1, 1); g.updateMatrixWorld(true);
  const m = messen(figurName, g, fig.koerper); fig[ablage] = [];
  if (m) for (const a of liste) {
    const mod = modelle.get(a.t), s = SITZ[sitzArt(a.t)], kn = fig.koerper && knochenStd(fig.koerper, s.knochen); if (!mod || !kn) continue;
    const o = mod.g.clone(); toenen(o, TOENUNG[seite]?.[a.t]);
    kn.updateMatrixWorld(true);
    o.matrixAutoUpdate = true; new THREE.Matrix4().copy(kn.matrixWorld).invert().multiply(lage(a.t, m, mod)).decompose(o.position, o.quaternion, o.scale);
    o.name = 'aus_' + a.t; kn.add(o); fig[ablage].push(o);
  }
  for (const [o, p, q, sc] of knochen) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(sc); }
  g.position.copy(alt.p); g.quaternion.copy(alt.q); g.scale.copy(alt.s); g.updateMatrixWorld(true);
  return true;
}
export function teileSichtbar(fig, an) {
  if (!fig.teile || fig.teileAn === an) return; fig.teileAn = an;
  for (const o of fig.teile) o.visible = an;
}
