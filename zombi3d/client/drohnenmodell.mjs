// Drohnen von außen (Gregor 16.12.: „die Drohnen“): FPV-Drohne mit Kohlefaserrahmen, Motoren, Akku und untergehängtem Gefechtskopf, Abfangdrohne mit schlankem Rumpf,
// Beobachtungsdrohne mit Kamerakugel und Landebeinen. Ein Netz je Rumpf (Eckenfarben) plus vier Rotoren; Geometrien geteilt.
import * as THREE from 'three';
import { Teile, lageM } from './panzerteile.mjs';

// Profile von der Spitze nach hinten notiert
const V = (x, y, z) => new THREE.Vector3(x, y, z), CFK = 0x17181a, ALU = 0x6a6d70, KABEL = 0x6e1a14;
const ARTEN = {
  fpv: { arm: 0.22, prop: 0.125, blaetter: 3, hoch: 0.045 }, abfang: { arm: 0.19, prop: 0.1, blaetter: 3, hoch: 0.03 }, beob: { arm: 0.34, prop: 0.19, blaetter: 2, hoch: 0.09 },
  hx2: { arm: 0, prop: 0.095, blaetter: 2, hoch: 0 },   // 24.12. Panzerabwehrdrohne nach dem Vorbild HX-2 (Startrampe, server/hx2.mjs): vier große Flügel vorn, vier kleine hinten mit je einem Propeller
  lancet: { arm: 0, prop: 0.17, blaetter: 2, hoch: 0 },   // 24.12. Lancet-artige Drohne der Seite N: Rumpfröhre, zwei X-Leitwerke, Druckpropeller am Heck
};
const merk = new Map(); let RUMPF = null, BLATT = null, SCHEIBE = null;
const ecken = A => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [a * A.arm, b * A.arm]);
function drehkoerper(t, q, farbe, m, seg = 14) { t.dazu(new THREE.LatheGeometry([...q].reverse().map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateX(Math.PI / 2), farbe, m); }
function motor(t, x, y, z, r = 0.02) { t.walze(r, 0.018, ALU, lageM(x, y, z), 12); t.walze(r * 1.08, 0.014, CFK, lageM(x, y + 0.016, z), 12); t.walze(0.004, 0.03, 0xb0b2b4, lageM(x, y + 0.03, z), 6); }
export function rumpf(art) {
  const A = ARTEN[art], t = new Teile();
  if (art === 'fpv') {
    for (const [x, z] of ecken(A)) { const l = Math.hypot(x, z), w = Math.atan2(x, z); t.kasten(0.03, 0.009, l, CFK, lageM(x / 2, 0, z / 2, 0, w)); t.kasten(0.044, 0.01, 0.05, CFK, lageM(x, 0, z, 0, w)); motor(t, x, 0.014, z, 0.019); t.rohr([V(x * 0.15, 0.008, z * 0.15), V(x * 0.6, 0.009, z * 0.6), V(x * 0.92, 0.012, z * 0.92)], 0.0035, 0x2b2b2b, 6); }
    t.kasten(0.062, 0.006, 0.2, CFK, lageM(0, 0.0, 0)); t.kasten(0.056, 0.005, 0.2, CFK, lageM(0, 0.04, 0)); for (const x of [-0.022, 0.022]) for (const z of [-0.085, -0.03, 0.03, 0.085]) t.walze(0.0035, 0.036, 0xb03a1c, lageM(x, 0.02, z), 6);
    t.kasten(0.038, 0.012, 0.038, 0x1d4a2a, lageM(0, 0.014, 0.01)); t.kasten(0.038, 0.008, 0.038, 0x20242c, lageM(0, 0.028, 0.01));   // Elektronik
    t.kasten(0.07, 0.045, 0.15, 0x2c3036, lageM(0, 0.066, -0.01)); t.kasten(0.072, 0.02, 0.1, 0xb28a1e, lageM(0, 0.066, -0.01)); for (const z of [-0.05, 0.04]) t.kasten(0.076, 0.05, 0.016, 0x3b4b2c, lageM(0, 0.067, z));   // Akku mit Klettband
    t.rohr([V(0.01, 0.07, -0.085), V(0.02, 0.085, -0.12), V(0.015, 0.03, -0.12), V(0, 0.02, -0.06)], 0.004, KABEL, 12); t.rohr([V(-0.01, 0.07, -0.085), V(-0.02, 0.08, -0.125), V(-0.012, 0.03, -0.12), V(-0.004, 0.02, -0.06)], 0.004, 0x141414, 12);
    t.kasten(0.026, 0.026, 0.022, 0x111214, lageM(0, 0.022, 0.105, -0.45)); t.walze(0.008, 0.014, 0x24384a, lageM(0, 0.027, 0.12, Math.PI / 2 - 0.45), 10); for (const x of [-0.018, 0.018]) t.kasten(0.004, 0.034, 0.04, CFK, lageM(x, 0.02, 0.1));
    t.rohr([V(0, 0.04, -0.1), V(0, 0.08, -0.15), V(0, 0.15, -0.17)], 0.0035, 0x202020, 8); t.walze(0.013, 0.02, 0x9a2f1c, lageM(0, 0.16, -0.172), 10);
    // Gefechtskopf (Hohlladung) unter dem Rahmen, mit Kabelbindern und Klebeband
    const m = lageM(0, -0.062, 0.03); drehkoerper(t, [[0.001, 0.2], [0.008, 0.198], [0.012, 0.16], [0.018, 0.155], [0.042, 0.06], [0.043, 0.0], [0.04, -0.015], [0.02, -0.07], [0.018, -0.16], [0.001, -0.162]], 0x4c5433, m, 16); t.walze(0.0435, 0.012, 0x8a7a2a, lageM(0, -0.062, 0.085, Math.PI / 2), 16); t.walze(0.0205, 0.05, 0x26292a, lageM(0, -0.062, -0.09, Math.PI / 2), 12);
    for (const z of [-0.055, 0.06]) { t.dazu(new THREE.TorusGeometry(z > 0 ? 0.05 : 0.036, 0.0035, 4, 18), 0x101010, lageM(0, z > 0 ? -0.048 : -0.04, z, 0, 0, 0).multiply(new THREE.Matrix4().makeScale(1, 1.1, 1))); } for (const x of [-0.006, 0.006]) t.walze(0.0016, 0.1, 0xb08a4a, lageM(x, -0.062, 0.28, Math.PI / 2, x * 16), 4);
  } else if (art === 'lancet') {   // Maße nach dem Vorbild (Rumpf 1,65 m, Flügelkreuze vorn 1,0 m und hinten 0,8 m), Spitze +z
    const RUMPF_F = 0x8d9296, FLUEGEL = 0x9ba0a3, DUNKEL = 0x2a2d30;
    drehkoerper(t, [[0.001, 0.83], [0.03, 0.82], [0.052, 0.77], [0.058, 0.68], [0.058, -0.55], [0.045, -0.72], [0.026, -0.8], [0.001, -0.8]], RUMPF_F, lageM(0, 0, 0), 18);
    t.dazu(new THREE.SphereGeometry(0.046, 16, 10), 0x15191d, lageM(0, -0.012, 0.79)); t.walze(0.02, 0.02, 0x24384a, lageM(0, -0.02, 0.832, Math.PI / 2), 12);   // Kamerakopf
    t.walze(0.0595, 0.03, DUNKEL, lageM(0, 0, 0.6, Math.PI / 2), 18); t.walze(0.0595, 0.02, 0x9a2f1c, lageM(0, 0, 0.36, Math.PI / 2), 18);
    for (const [z, spann, tief] of [[0.3, 0.46, 0.13], [-0.52, 0.37, 0.12]]) for (let i = 0; i < 4; i++) {
      const M = new THREE.Matrix4().makeRotationZ(Math.PI / 4 + i * Math.PI / 2);
      t.kasten(spann, 0.012, tief, FLUEGEL, M.clone().multiply(lageM(0.05 + spann / 2, 0, z))); t.kasten(spann * 0.96, 0.007, 0.03, DUNKEL, M.clone().multiply(lageM(0.05 + spann / 2, 0, z - tief / 2 - 0.012))); t.kasten(0.02, 0.03, tief * 0.9, DUNKEL, M.clone().multiply(lageM(0.05 + spann, 0, z)));
    }
    t.kasten(0.03, 0.05, 0.22, DUNKEL, lageM(0, 0.07, -0.1)); t.walze(0.004, 0.16, 0x202020, lageM(0, 0.15, -0.2), 6);   // Antenne
  } else if (art === 'hx2') {   // 1,2 m lang; Spitze +z
    const RUMPF_F = 0x5d6450, FLUEGEL = 0x4b5242, DUNKEL = 0x20231f;
    drehkoerper(t, [[0.001, 0.6], [0.03, 0.597], [0.056, 0.57], [0.07, 0.5], [0.072, 0.4], [0.072, -0.42], [0.058, -0.54], [0.03, -0.6], [0.001, -0.602]], RUMPF_F, lageM(0, 0, 0), 20);
    for (const y of [0.022, -0.026]) { t.walze(0.017, 0.03, 0x0e1216, lageM(0, y, 0.592, Math.PI / 2), 12); t.walze(0.011, 0.034, 0x2b4a66, lageM(0, y, 0.594, Math.PI / 2), 10); }   // zwei Optiken am Bug
    t.walze(0.0735, 0.02, DUNKEL, lageM(0, 0, 0.42, Math.PI / 2), 20); t.walze(0.0735, 0.014, 0xc9a227, lageM(0, 0, 0.36, Math.PI / 2), 20); t.walze(0.008, 0.05, DUNKEL, lageM(0, 0.09, 0.3), 8);   // Trennfuge, Kennring, Zünder oben
    for (let i = 0; i < 4; i++) {
      const M = new THREE.Matrix4().makeRotationZ(Math.PI / 4 + i * Math.PI / 2);
      t.kasten(0.52, 0.014, 0.115, FLUEGEL, M.clone().multiply(lageM(0.06 + 0.26, 0, 0.12, 0, 0.06))); t.kasten(0.5, 0.008, 0.028, DUNKEL, M.clone().multiply(lageM(0.06 + 0.255, 0, 0.05, 0, 0.06))); t.kasten(0.05, 0.03, 0.15, RUMPF_F, M.clone().multiply(lageM(0.085, 0, 0.12)));   // großer Flügel vorn mit Klappe und Wurzel
      t.kasten(0.2, 0.012, 0.085, FLUEGEL, M.clone().multiply(lageM(0.05 + 0.1, 0, -0.45))); t.walze(0.02, 0.09, DUNKEL, M.clone().multiply(lageM(0.25, 0, -0.47, Math.PI / 2)), 12);   // kleiner Flügel hinten mit Motor
    }
  } else if (art === 'abfang') {
    drehkoerper(t, [[0.001, 0.2], [0.02, 0.185], [0.038, 0.14], [0.046, 0.06], [0.046, -0.08], [0.034, -0.16], [0.02, -0.18], [0.001, -0.18]], 0x3f4a35, lageM(0, 0.01, 0), 18); drehkoerper(t, [[0.001, 0.206], [0.021, 0.187], [0.034, 0.152]], 0x22303a, lageM(0, 0.01, 0.001), 16);
    t.walze(0.0468, 0.014, 0xb0351f, lageM(0, 0.01, 0.09, Math.PI / 2), 18); for (const w of [0, 1, 2, 3]) t.kasten(0.004, 0.07, 0.07, CFK, new THREE.Matrix4().makeRotationZ(w * Math.PI / 2 + Math.PI / 4).multiply(lageM(0, 0.065, -0.14)));
    for (const [x, z] of ecken(A)) { const l = Math.hypot(x, z), w = Math.atan2(x, z); t.kasten(0.034, 0.007, l, CFK, lageM(x / 2, 0.01, z / 2, 0, w)); motor(t, x, 0.02, z, 0.018); }
  } else {
    t.kasten(0.17, 0.07, 0.26, 0x8d9296, lageM(0, 0.02, 0)); t.kasten(0.14, 0.09, 0.22, 0x9a9fa2, lageM(0, 0.025, 0)); t.kasten(0.1, 0.1, 0.14, 0x5d6266, lageM(0, 0.035, -0.04)); t.kasten(0.12, 0.03, 0.02, 0x1a2730, lageM(0, 0.03, 0.125)); for (const x of [-0.035, 0.035]) t.walze(0.012, 0.01, 0x0f1a22, lageM(x, 0.03, 0.136, Math.PI / 2), 12);
    for (const [x, z] of ecken(A)) { const a = V(x * 0.2, 0.03, z * 0.26), c = V(x, 0.07, z); t.rohr([a, V(x * 0.5, 0.05, z * 0.55), c], 0.013, 0x74797d, 10); motor(t, x, 0.075, z, 0.026); t.walze(0.007, 0.15, 0x54595d, lageM(x * 0.96, 0.0, z * 0.96), 8); t.walze(0.011, 0.012, 0x1c1c1c, lageM(x * 0.96, -0.078, z * 0.96), 8); t.walze(0.008, 0.01, z > 0 ? 0xb5261c : 0x2d8a3c, lageM(x, 0.06, z + 0.02), 8); }
    t.walze(0.03, 0.03, 0x2a2d30, lageM(0, -0.03, 0.07), 14); t.dazu(new THREE.SphereGeometry(0.045, 18, 12), 0x24272a, lageM(0, -0.075, 0.07)); t.walze(0.02, 0.016, 0x142430, lageM(0, -0.08, 0.112, Math.PI / 2 + 0.2), 14); for (const x of [-0.047, 0.047]) t.kasten(0.008, 0.06, 0.03, 0x3a3e42, lageM(x, -0.055, 0.07));
    for (const x of [-0.05, 0.05]) t.walze(0.004, 0.11, 0x202020, lageM(x, 0.11, -0.12, -0.2), 6);
  }
  return t.geometrie();
}
function rotorGeo(A) {
  const t = new Teile(); t.walze(0.007, 0.012, 0x202224, lageM(0, 0, 0), 8);
  for (let i = 0; i < A.blaetter; i++) for (let k = 0; k < 4; k++) { const r = A.prop * (0.1 + 0.225 * k), b = A.prop * [0.11, 0.17, 0.15, 0.09][k]; t.kasten(A.prop * 0.235, 0.0022, b, k === 3 ? 0xc07a1c : 0x2a2d30, new THREE.Matrix4().makeRotationY(i * Math.PI * 2 / A.blaetter).multiply(lageM(r + A.prop * 0.11, 0, 0, 0.45 - 0.09 * k))); }
  return t.geometrie();
}
// Drohne als Gruppe; userData.rotoren drehen sich (client/drohneklient.mjs), laeuft: Schleier über den Blättern
export function drohneBauen(art = 'fpv', laeuft = true) {
  const A = ARTEN[art] ?? ARTEN.fpv, k = ARTEN[art] ? art : 'fpv'; RUMPF ??= new THREE.MeshStandardMaterial({ name: 'drohne', vertexColors: true, roughness: 0.6, metalness: 0.15 }); SCHEIBE ??= new THREE.MeshBasicMaterial({ color: 0x555a50, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  let G = merk.get(k); if (!G) merk.set(k, G = { rumpf: rumpf(k), rotor: rotorGeo(A), scheibe: new THREE.CircleGeometry(A.prop, 20).rotateX(-Math.PI / 2) });
  const g = new THREE.Group(), n = new THREE.Mesh(G.rumpf, RUMPF); n.castShadow = true; n.receiveShadow = true; g.add(n); g.name = 'drohne_' + k;
  g.userData.rotoren = (k === 'lancet' ? [[0, 0]] : k === 'hx2' ? [[0, 0], [0, 0], [0, 0], [0, 0]] : ecken(A)).map(([x, z], i) => { const r = new THREE.Group(); r.position.set(x, A.hoch + (k === 'beob' ? 0.025 : 0.0), z); r.rotation.y = i * 0.9; r.add(new THREE.Mesh(G.rotor, RUMPF)); if (laeuft) r.add(new THREE.Mesh(G.scheibe, SCHEIBE)); g.add(r); return r; });
  if (k === 'lancet') { const r = g.userData.rotoren[0], achse = new THREE.Group(); achse.rotation.x = Math.PI / 2; achse.position.set(0, 0, -0.83); r.position.set(0, 0, 0); achse.add(r); g.add(achse); }   // Druckpropeller: Achse längs
  if (k === 'hx2') g.userData.rotoren.forEach((r, i) => { const w = Math.PI / 4 + i * Math.PI / 2, achse = new THREE.Group(); achse.rotation.x = Math.PI / 2; achse.position.set(Math.cos(w) * 0.25, Math.sin(w) * 0.25, -0.525); r.position.set(0, 0, 0); achse.add(r); g.add(achse); });   // vier Druckpropeller
  return g;
}
