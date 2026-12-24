// 10.12. Gregor: Aufnäher an den BW-Soldaten – Flagge (klein) an beiden Oberarmen, ein Moral-Patch vorn auf Brust/Weste, ein anderer am rechten Arm unter der Flagge.
// Ein Aufnäher ist ein Ausschnitt der Dreiecke des Körpers (gleiche Haut, bewegt sich mit) mit eigener Textur, knapp vor der Oberfläche.
// Die Patch-Bilder liegen NUR lokal in client/patches/ (Fotos aus Shops, nie ins Repo); ohne den Ordner gibt es nur die Flaggen.
import * as THREE from 'three';
import { knochenStd } from './sockets.mjs';

export const PATCH_FIGUREN = new Set(['bw_m5', 'bw_m6', 'bw_f1', 'bw_f2', 'bw_a2', 'romy', 'greta']);
// 19.12. Gregor: „Die N-Soldaten haben im Spiel gar kein N auf der Schulter“ – die Modelle g_s1–g_s4 tragen ihr N nur am rechten Ärmel (in der Textur), g_s5 an beiden.
// Darum bekommen g_s1–g_s4 am linken Oberarm ein N in Lage und Größe des rechten (fast schwarz, weiß – wie das rechte); keine Flagge, keine Foto-Aufnäher.
export const N_FIGUREN = new Set(['g_s1', 'g_s2', 'g_s3', 'g_s4']);
// Maße in m: breite Flagge/Brust/Arm; Lage am Oberarm als Anteil Schulter → Ellbogen
const MASS = { flagge: { b: 0.045, h: 0.028, bei: 0.34, hoeher: 0.05 }, nZeichen: { b: 0.075, h: 0.075, ab: 0.085, vor: 0.02 }, arm: { g: 0.07, abstand: 0.008 }, brust: { g: 0.085, tief: 0.03, seite: 0.0 }, abheben: 0.004 };

function flaggeTextur() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 40; const g = c.getContext('2d');
  g.fillStyle = '#2c3024'; g.fillRect(0, 0, 64, 40);
  ['#161616', '#a8201c', '#cf9f10'].forEach((f, i) => { g.fillStyle = f; g.fillRect(3, 3 + i * 11.33, 58, 11.4); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function nTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#25271f'; g.fillRect(0, 0, 64, 64);   // fast schwarz wie das N, das die Modelle rechts tragen
  g.fillStyle = '#ecebe2'; g.fillRect(14, 11, 9, 42); g.fillRect(41, 11, 9, 42);   // Balken
  g.beginPath(); g.moveTo(23, 11); g.lineTo(32, 11); g.lineTo(41, 41); g.lineTo(41, 53); g.lineTo(32, 53); g.lineTo(23, 23); g.closePath(); g.fill();   // Schräge
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const material = tex => new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
let flagge = null, nZeichen = null, patches = null, laedt = null;
function laden() {
  return laedt ??= fetch('patches/liste.json').then(r => (r.ok ? r.json() : [])).catch(() => []).then(l => Promise.all(l.map(async p => {
    const t = await new THREE.TextureLoader().loadAsync('patches/' + p.d); t.colorSpace = THREE.SRGBColorSpace; return { mat: klemmen(material(t)), v: p.v };
  }))).then(l => { patches = l; }).catch(() => { patches = []; });
}

const zahl = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// Netz aus den Dreiecken der Körpernetze, die im Rechteck um `mitte` liegen: rechts/hoch = Achsen des Aufnähers, n = Blickrichtung von außen
function aufnaeher(netze, mitte, rechts, hoch, n, b, h, tiefe, mat, einNetz = false) {   // einNetz: nur das Netz der vordersten Fläche (19.12. N-Abzeichen: sonst lag ein zweites auf einem Riemen, der dem Arm nicht folgt)
  // vorderste Fläche entlang n an der Mitte suchen (Strahl von außen)
  let vorn = -Infinity, vornNetz = null; const d = new THREE.Vector3(), a = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3(), nt = new THREE.Vector3(), aus = new THREE.Vector3();
  const ray = new THREE.Ray(mitte.clone().addScaledVector(n, 0.4), n.clone().negate());
  for (const N of netze) for (let t = 0; t < N.idx.length; t += 3) {
    if (!ray.intersectTriangle(N.p[N.idx[t]], N.p[N.idx[t + 1]], N.p[N.idx[t + 2]], false, aus)) continue;
    const s = d.subVectors(aus, mitte).dot(n); if (Math.abs(s) <= tiefe && s > vorn) { vorn = s; vornNetz = N; }
  }
  if (vorn === -Infinity) return [];
  const teile = [];
  for (const N of einNetz ? [vornNetz] : netze) {
    const pos = [], nor = [], uv = [], si = [], sw = [];
    for (let t = 0; t < N.idx.length; t += 3) {
      const i = [N.idx[t], N.idx[t + 1], N.idx[t + 2]]; [a, e, f].forEach((v, k) => v.copy(N.p[i[k]]));
      nt.subVectors(e, a).cross(d.subVectors(f, a)).normalize(); if (nt.dot(n) < 0.25) continue;
      const q = [a, e, f].map(v => { d.subVectors(v, mitte); return [d.dot(rechts) / b + 0.5, d.dot(hoch) / h + 0.5, d.dot(n)]; });
      if (q.every(x => x[0] < 0) || q.every(x => x[0] > 1) || q.every(x => x[1] < 0) || q.every(x => x[1] > 1)) continue;
      if (Math.abs((q[0][2] + q[1][2] + q[2][2]) / 3 - vorn) > (einNetz ? 0.06 : 0.035)) continue;   // ein Netz: auch, wo sich der Arm wegkrümmt (sonst fehlte dem N eine Ecke)
      i.forEach((j, k) => {
        pos.push(...N.roh[j]); nor.push(...N.nor[j]); uv.push(q[k][0], q[k][1]); si.push(...N.si[j]); sw.push(...N.sw[j]);
      });
    }
    if (!pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(g, mat), o = N.netz;
    m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.name = 'aufnaeher'; m.frustumCulled = false; m.receiveShadow = true; m.userData.z3dKlein = Math.max(b, h);   // client/fernweg.mjs: ab rund 40 m nicht mehr zeichnen
   
    o.parent.add(m); m.bind(o.skeleton, o.bindMatrix); teile.push(m);
  }
  return teile;
}

// Rand der Textur ist durchsichtig und wird geklemmt (ClampToEdge ist Vorgabe); die Flagge hat keinen: außerhalb 0..1 abschneiden
function klemmen(mat) {
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if (vMapUv.x < 0.0 || vMapUv.x > 1.0 || vMapUv.y < 0.0 || vMapUv.y > 1.0) discard;\n#include <map_fragment>'); };
  return mat;
}

// fig: client/figur.mjs Figur; figur: Grundfigur (bw_m5 …); schluessel: bestimmt die Patches; quelle: ungeklonte Szene (Ruhepose)
// nurFlagge: Sparmodus im Spiel (Tablet, Handy) – nur die beiden Flaggen, ohne die Foto-Aufnäher (12.12. Gregor; je Aufnäher ein Zeichenaufruf mehr)
export function patchesSetzen(fig, figur, schluessel, quelle, nurFlagge = false) {
  const nSeite = N_FIGUREN.has(figur);
  if (!fig?.koerper || fig.patchesFertig || !(PATCH_FIGUREN.has(figur) || nSeite) || !quelle) return;
  if (!patches) { laden(); return; }
  fig.patchesFertig = true;
  const g = fig.gruppe, alt = { p: g.position.clone(), q: g.quaternion.clone(), s: g.scale.clone() };
  const knochen = []; g.traverse(o => { if (o.isBone) knochen.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
  const ruhe = new Map(); quelle.traverse(o => { if (o.isBone) ruhe.set(o.name, o); });
  for (const [o] of knochen) { const r = ruhe.get(o.name); if (r) { o.position.copy(r.position); o.quaternion.copy(r.quaternion); o.scale.copy(r.scale); } }
  g.position.set(0, 0, 0); g.quaternion.identity(); g.scale.set(1, 1, 1); g.updateMatrixWorld(true);

  // Körpernetze in Ruhepose (Weltlage) – ohne Helm, Mütze, Koppel und Kopf
  const netze = [], v = new THREE.Vector3(), q = new THREE.Vector3();
  fig.koerper.traverse(o => {
    if (!o.isSkinnedMesh || o.name === 'aufnaeher' || /helm|muetze|koppel|head/i.test(o.name + ' ' + (o.material?.name ?? '') + ' ' + (o.parent?.name ?? ''))) return;
    const A = o.geometry.attributes, idx = o.geometry.index?.array; if (!idx) return;
    const N = { netz: o, idx, p: [], roh: [], nor: [], si: [], sw: [] };
    // Maßstab Netz → Meter (die Rohdaten sind quantisiert): an zwei Ecken eines Dreiecks gemessen
    const r0 = new THREE.Vector3().fromBufferAttribute(A.position, idx[0]), r1 = new THREE.Vector3().fromBufferAttribute(A.position, idx[1]);
    const mass = o.getVertexPosition(idx[0], v).applyMatrix4(o.matrixWorld).distanceTo(o.getVertexPosition(idx[1], q).applyMatrix4(o.matrixWorld)) / (r0.distanceTo(r1) || 1) || 1;
    for (let i = 0; i < A.position.count; i++) {
      N.p.push(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).clone());
      q.fromBufferAttribute(A.normal, i); const roh = new THREE.Vector3().fromBufferAttribute(A.position, i);
      roh.addScaledVector(q, MASS.abheben / mass);   // knapp vor die Oberfläche
      N.roh.push(roh.toArray()); N.nor.push(q.toArray());
      N.si.push([0, 1, 2, 3].map(c => A.skinIndex.getComponent(i, c))); N.sw.push([0, 1, 2, 3].map(c => A.skinWeight.getComponent(i, c)));
    }
    netze.push(N);
  });

  const P = n => knochenStd(fig.koerper, n)?.getWorldPosition(new THREE.Vector3());
  const sl = P('UpperArm_L'), sr = P('UpperArm_R'), el = P('Forearm_L'), er = P('Forearm_R'), rumpf = P('Spine'), kopf = P('Head');
  const teile = [];
  if (sl && sr && el && er && rumpf && kopf) {
    const links = sl.clone().sub(sr).normalize(), vorn = links.clone().cross(kopf.clone().sub(rumpf)).normalize(), oben = vorn.clone().cross(links).normalize();
    const h = zahl(schluessel), n = nurFlagge || nSeite ? 0 : patches.length;
    flagge ??= klemmen(material(flaggeTextur()));
    if (nSeite && !nZeichen) nZeichen = klemmen(material(nTextur()));
    const zm = nSeite ? MASS.nZeichen : MASS.flagge;
    for (const [s, e, seite] of [[sl, el, 1], [sr, er, -1]]) {
      if (nSeite && seite < 0) continue;   // rechts trägt das Modell sein N schon
      const achse = e.clone().sub(s), lang = achse.length(); achse.normalize();
      // Außenseite des Oberarms: seitlich + oben, quer zum Arm (gilt für T-, A- und hängende Ruhepose)
      const raus = links.clone().multiplyScalar(seite).add(oben); raus.addScaledVector(achse, -raus.dot(achse)).normalize();
      if (nSeite) raus.applyAxisAngle(achse, -Math.PI / 2);   // g_s-Modelle: der Oberarm ist in der Ruhepose um 90° verdreht – „oben“ läge im Spiel vorn am Arm
      const hoch = achse.clone().negate(), rechts = hoch.clone().cross(raus).normalize();
      const mitte = nSeite ? s.clone().addScaledVector(achse, zm.ab).addScaledVector(vorn, zm.vor) : s.clone().addScaledVector(achse, lang * MASS.flagge.bei - MASS.flagge.hoeher);
      teile.push(...aufnaeher(netze, mitte, rechts, hoch, raus, zm.b, zm.h, 0.12, nSeite ? nZeichen : flagge, nSeite));
      if (seite < 0 && n) {
        const p = patches[(h + 3) % n], hoehe = MASS.arm.g / Math.max(1, p.v), breite = hoehe * p.v;
        const unter = mitte.clone().addScaledVector(achse, MASS.flagge.h / 2 + MASS.arm.abstand + hoehe / 2);
        teile.push(...aufnaeher(netze, unter, rechts, hoch, raus, breite, hoehe, 0.12, p.mat));
      }
    }
    const brust = P('UpperArm_L').add(sr).multiplyScalar(0.5).addScaledVector(oben, -MASS.brust.tief - 0.06);
    if (n && figur !== 'greta') {   // Greta: ausgeschnittenes Oberteil, vorn kein Platz
      const p = patches[h % n], hoehe = MASS.brust.g / Math.max(1, p.v), breite = hoehe * p.v, rechts = oben.clone().cross(vorn).normalize();
      fig.brustTeile = aufnaeher(netze, brust, rechts, oben, vorn, breite, hoehe, 0.3, p.mat);   // unter der angelegten Weste ausgeblendet
      teile.push(...fig.brustTeile);
      fig.brustPatch = { mat: p.mat, v: p.v };   // für die angelegte Weste (client/tracht.mjs)
    }
  }
  fig.aufnaeher = teile;
  for (const [o, p, qq, sc] of knochen) { o.position.copy(p); o.quaternion.copy(qq); o.scale.copy(sc); }
  g.position.copy(alt.p); g.quaternion.copy(alt.q); g.scale.copy(alt.s); g.updateMatrixWorld(true);
}

// Patch vorn auf der angelegten Weste (b8): jeder Eckpunkt liegt knapp (2 mm) vor der Westenfläche (Koordinaten des Westenmodells). Den Patch auf der
// Jacke darunter blendet er aus – sonst sähe man zwei.
// Y: Mitte im Westenmodell – glatte Fläche zwischen der erhabenen Klappe (ab 0,05) und den Magazintaschen
export function westenPatch(fig, an) {
  for (const t of fig.brustTeile ?? []) t.visible = !an;
  const w = fig.trachtWeste?.[0], p = fig.brustPatch; if (!an || !w || !p || w.userData.patch) return;
  const b = 0.064, h = b / Math.max(1, p.v), Y = 0.016, geo = new THREE.PlaneGeometry(h * p.v, h, 12, 32), P = geo.attributes.position;
  w.updateMatrixWorld(true);
  // 12.12. Tablet (Gregor: „hängt stärker, wenn BW-Soldaten ins Blickfeld kommen“): vorher 429 Strahlen gegen alle Dreiecke der Weste samt Knochenrechnung
  // (am Tablet Sekunden je Soldat). Jetzt die Eckpunkte einmal in Westen-Koordinaten, nur die Dreiecke hinter dem Aufnäher, Strahl entlang −z – gleiches Ergebnis.
  const wInv = new THREE.Matrix4().copy(w.matrixWorld).invert(), x0 = -h * p.v / 2 - 0.01, x1 = h * p.v / 2 + 0.01, y0 = Y - h / 2 - 0.01, y1 = Y + h / 2 + 0.01;
  const dreiecke = [];   // [a, b, c, Rückseiten aus] in Westen-Koordinaten
  w.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const g = o.geometry, n = g.attributes.position.count, idx = g.index, M = new THREE.Matrix4().multiplyMatrices(wInv, o.matrixWorld), mat = [].concat(o.material)[0];
    const pk = new Array(n), ecke = i => pk[i] ??= o.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(M);
    const hinten = mat?.side === THREE.BackSide, cull = hinten || mat?.side === THREE.FrontSide, zahlD = idx ? idx.count : n;
    for (let t = 0; t + 2 < zahlD; t += 3) {
      const A = ecke(idx ? idx.getX(t) : t), B = ecke(idx ? idx.getX(t + 1) : t + 1), C = ecke(idx ? idx.getX(t + 2) : t + 2);
      if (Math.max(A.x, B.x, C.x) < x0 || Math.min(A.x, B.x, C.x) > x1 || Math.max(A.y, B.y, C.y) < y0 || Math.min(A.y, B.y, C.y) > y1) continue;
      dreiecke.push(hinten ? [C, B, A, true] : [A, B, C, cull]);   // wie three.js checkIntersection
    }
  });
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, -1)), treffer = new THREE.Vector3();
  const tiefe = [];
  for (let i = 0; i < P.count; i++) {
    ray.origin.set(P.getX(i), P.getY(i) + Y, 0.5); let best = null;
    for (const [A, B, C, cull] of dreiecke) if (ray.intersectTriangle(A, B, C, cull, treffer) && (best === null || treffer.z > best)) best = treffer.z;
    tiefe.push(best);
  }
  const da = tiefe.filter(z => z !== null).sort((x, y) => x - y); if (!da.length) return;
  const mitte = da[da.length >> 1];
  // je Punkt die vorderste Stelle der nächsten Nachbarn: folgt Klappe und Schlaufen (nichts schwebt), keine Kante sticht durch
  const sp = 13, z = i => tiefe[i] ?? mitte;
  for (let i = 0; i < P.count; i++) {
    let m = -Infinity; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * sp + dx; if (j >= 0 && j < P.count && Math.abs(j % sp - i % sp) <= 1) m = Math.max(m, z(j)); }
    P.setXYZ(i, P.getX(i), P.getY(i) + Y, m + 0.0025);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, p.mat); m.receiveShadow = true; w.add(m); w.userData.patch = m;
}
