// Plan Ausbildung 3b (12.12., Gregor: „Zweibein klappt aus“; auch G22; spreiz = ° je Bein zur Seite, linkes/rechtes Bein nach z getrennt): MG3 und PKM haben im Modell ein eingeklapptes Zweibein unter dem Lauf. Beim Laden werden dessen
// Dreiecke aus den Netzen genommen und an ein Gelenk `zweibein` gehängt (Maße in m im Modellrahmen, x = Laufrichtung, y = oben; abgelesen an Seitenansichten mit
// 1-cm-Gitter). Liegt der Schütze still (anim 'liegen' = Zweibein auf, gemeinsam/waffen.mjs zweibeinAuf), klappt es nach unten aus (WINKEL), sonst wieder an.
// Gilt für die Figuren (auch Mitspieler) und die Ego-Ansicht; seit 21.12. auch für die MGs der Soldaten (erzeugeFeind: liegend oder auf der Brustwehr aufgelegt).
import * as THREE from 'three';

export const ZWEIBEIN = {
  // MG3: Beine in Object_8 (x 0,41–0,70, Fuß bis y 0,046, Halter am Laufmantel x 0,553–0,576 bleibt), Gelenkring Object_11 um (0,733 | 0,026)
  mg3: { gelenk: [0.733, 0.026], winkel: 100, spreiz: 15, teil: (n, t) => (n === 'Object_8' && t.x > 0.39 && t.x < 0.76 && (t.y < 0.0425 || (t.x < 0.44 && t.y < 0.0465)) && !(t.x > 0.55 && t.x < 0.58 && t.y > 0.0385))
    || (n === 'Object_11' && t.y < 0.042) },
  // MG5 (21.12.): eigenes Netz (tools/echt/waffen_bauen.mjs eigen), nach hinten unter den Handschutz geklappt, Gelenk vorn am Gasblock; die Klemme (y > 0,056) bleibt am Gewehr
  mg5: { gelenk: [0.53, 0.038], winkel: 100, spreiz: 18, teil: (n, t) => /^Object_(44|69)/.test(n) && t.x < 0.545 && t.y < 0.056 },
  // G28 (25.12.): eigenes Netz (tools/echt/g28_anbau.mjs), nach hinten unter den Handschutz geklappt; die Klemme bleibt am Handschutz
  g28: { gelenk: [0.5535, 0.034], winkel: 95, spreiz: 20, teil: n => /^g28_zweibein/.test(n) },
  // PKM: Beine unter dem Gasrohr (y < 0,057) von 0,318 bis zum Gelenk am Gasblock (0,595 | 0,048); im Modell sind beide Beine ein Stück → ohne Spreizen
  pkm: { gelenk: [0.595, 0.048], winkel: 100, spreiz: 0, teil: (n, t) => (n === 'Object_38' || n === 'Object_39') && t.x > 0.318 && t.x < 0.615 && t.y < 0.057 },
  // G22 (12.12.): im Modell steht das Zweibein schon offen (gespreizt, Füße bis y −0,22) → offen: true. Gregor: „das 2-bein muss um die basis klappen“ – die Beine sind
  // dünne Streben ab dem Gelenkblock (Lauf bei y 0,066, Stiel bis 0,02, Gelenkblock 0,015…−0,02; Ansatz y −0,011…−0,016 bei z 0 und −0,031, x 0,462–0,473),
  // darunter die Schiebebeine bis zu den Füßen; Gelenk = Unterkante des Gelenkblocks, Laufmitte z −0,016; Stiel und Block bleiben am Gewehr. Der Querriegel zwischen den Beinen (y −0,05…−0,06) klappt mit, wird aber nicht gedreht ('mitte'), sonst zerfällt er beim Zusammenführen
  // Mitte (z −0,016) zwei dünne Stangen vom Körper (y 0,004) zum Riegel (−0,05) – klappen ebenfalls als 'mitte' mit
  scharf: { gelenk: [0.4675, -0.014, -0.016], winkel: 90, spreiz: 30, offen: true,
    teil: (n, t, a, b, c) => {
      if (!(t.x > 0.42 && t.x < 0.5 && t.y > -0.25)) return false;
      if (Math.abs(t.z + 0.016) < 0.004 && Math.min(a.y, b.y, c.y) < -0.045 && Math.max(a.y, b.y, c.y) > -0.005) return 'mitte';   // Stangen
      if (t.y < -0.044 && t.y > -0.066 && Math.abs(t.z + 0.016) < 0.027) return 'mitte';   // Riegel
      return t.y < -0.025;   // Beine (Streben ab der Klemme, Schiebebeine, Füße)
    } },
};
export const KLAPP_S = 0.35;   // s zum Aus- oder Einklappen

// Beim Laden (vor dem Zusammenfassen für die Figuren, client/waffenmodelle.mjs): Beine abtrennen → Gruppe `zweibein` am Gelenk
export function zweibeinTrennen(g, f) {
  const Z = ZWEIBEIN[f]; if (!Z) return null;
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3(), v = new THREE.Vector3();
  const gruppe = new THREE.Group(); gruppe.name = 'zweibein'; gruppe.position.set(Z.gelenk[0], Z.gelenk[1], Z.gelenk[2] ?? 0);   // gelenk[2]: Drehachse quer versetzt (G22: Laufmitte)
  // je Bein: außen Spreizen (um die Laufachse x), innen Klappen (um z); Netze der Beine liegen in `zweibein_klapp` (waffeZusammenfassen lässt sie einzeln)
  const seiten = [-1, 1, 0].map(sg => { const sp = new THREE.Group(); sp.name = 'zweibein_seite'; sp.userData.seite = sg; const k = new THREE.Group(); k.name = 'zweibein_klapp'; sp.add(k); return sp; });
  const netze = []; g.traverse(m => { if (m.isMesh && !Array.isArray(m.material)) netze.push(m); });
  const fund = [];
  for (const m of netze) {
    M.multiplyMatrices(inv, m.matrixWorld); N.getNormalMatrix(M);
    const geo = m.geometry, P = geo.attributes.position, Nn = geo.attributes.normal, UV = geo.attributes.uv, C = geo.attributes.color, idx = geo.index, n = idx ? idx.count : P.count, bleibt = [], weg = [], mitte = [];
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(P, i0).applyMatrix4(M); b.fromBufferAttribute(P, i1).applyMatrix4(M); c.fromBufferAttribute(P, i2).applyMatrix4(M);
      const w = Z.teil(m.name, t.copy(a).add(b).add(c).multiplyScalar(1 / 3), a, b, c);
      (w === 'mitte' ? mitte : w ? weg : bleibt).push(i0, i1, i2);   // 'mitte': klappt mit, ohne Spreizen (eigene Seite 0)
    }
    if (!weg.length && !mitte.length) continue;
    fund.push({ m, weg, mitte, bleibt, M: M.clone(), N: N.clone() });
  }
  if (!fund.length) return null;
  // Mitte zwischen den Beinen (quer, z) aus den abgetrennten Ecken
  let z0 = Infinity, z1 = -Infinity; for (const { m, weg, M: Mf } of fund) for (const j of weg) { v.fromBufferAttribute(m.geometry.attributes.position, j).applyMatrix4(Mf); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
  const zMitte = (z0 + z1) / 2;
  for (const { m, weg: alle, mitte, bleibt, M, N } of fund) {
    const geo = m.geometry, P = geo.attributes.position, Nn = geo.attributes.normal, UV = geo.attributes.uv, C = geo.attributes.color;
    const teile = [[], [], mitte];   // Dreiecke nach Seite (Mittelpunkt in z; so bleiben beim MG3 die Fußplatten bei ihrem Bein)
    for (let i = 0; i < alle.length; i += 3) { const zm = (v.fromBufferAttribute(P, alle[i]).applyMatrix4(M).z + a.fromBufferAttribute(P, alle[i + 1]).applyMatrix4(M).z + b.fromBufferAttribute(P, alle[i + 2]).applyMatrix4(M).z) / 3; teile[zm < zMitte ? 0 : 1].push(alle[i], alle[i + 1], alle[i + 2]); }
    teile.forEach((weg, si) => { if (!weg.length) return;
    // abgetrennte Dreiecke: eigene Ecken im Modellrahmen, verschoben aufs Gelenk
    const pos = new Float32Array(weg.length * 3), nor = Nn ? new Float32Array(weg.length * 3) : null, uv = UV ? new Float32Array(weg.length * 2) : null, col = C ? new Float32Array(weg.length * C.itemSize) : null;
    weg.forEach((j, k) => {
      v.fromBufferAttribute(P, j).applyMatrix4(M); pos[k * 3] = v.x - Z.gelenk[0]; pos[k * 3 + 1] = v.y - Z.gelenk[1]; pos[k * 3 + 2] = v.z - (Z.gelenk[2] ?? 0);
      if (nor) { v.fromBufferAttribute(Nn, j).applyMatrix3(N).normalize(); nor[k * 3] = v.x; nor[k * 3 + 1] = v.y; nor[k * 3 + 2] = v.z; }
      if (uv) { uv[k * 2] = UV.getX(j); uv[k * 2 + 1] = UV.getY(j); }
      if (col) for (let q = 0; q < C.itemSize; q++) col[k * C.itemSize + q] = C.getComponent(j, q);
    });
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (nor) ng.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); else ng.computeVertexNormals();
    if (uv) ng.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (col) ng.setAttribute('color', new THREE.BufferAttribute(col, C.itemSize));
    const bein = new THREE.Mesh(ng, m.material); bein.name = 'zweibein_' + m.name; bein.frustumCulled = false; bein.castShadow = m.castShadow; seiten[si].children[0].add(bein);
    });
    // im Modell bleibt der Rest (Attribute gemeinsam, nur der Index ist neu – wie egoVisierAus)
    if (!bleibt.length) { m.visible = false; continue; }
    const rest = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) rest.setAttribute(k, geo.attributes[k]);
    rest.setIndex(bleibt); rest.groups = []; m.geometry = rest;
  }
  for (const sp of seiten) if (sp.children[0].children.length) gruppe.add(sp);
  g.add(gruppe);
  return gruppe;
}

// Je Waffenobjekt (nach dem Klonen): das Zweibein folgt o.userData.zweibeinSoll (true = ausgeklappt), weich über KLAPP_S. Gerechnet beim Zeichnen
// (onBeforeRender, Zeit aus performance.now): kein Aufruf je Bild nötig; die Änderung zeigt sich ein Bild später.
export function zweibeinBeleben(o) {
  const z = o.getObjectByName('zweibein'), art = o.userData?.art, Z = ZWEIBEIN[o.userData?.datei] ?? ZWEIBEIN[art]; if (!z || !Z) return null;
  let u = 0, t = 0; const ziel = Z.winkel * Math.PI / 180, spreiz = (Z.spreiz ?? 0) * Math.PI / 180, seiten = z.children.filter(c => c.name === 'zweibein_seite');
  // Spreizen erst in der zweiten Hälfte (die Beine lösen sich vom Lauf, dann gehen sie auseinander); Seite +1 (größeres z) nach +z: Drehung um x negativ
  // offen (G22): Klappen außen (um z, nach vorn), Zusammenführen innen (um x); u = 1 ist die Lage im Modell
  const stellen = w => { u = Math.max(0, Math.min(1, w)); const s = u * u * (3 - 2 * u), sp = Math.max(0, (u - 0.5) * 2);
    for (const c of seiten) { if (Z.offen) { c.rotation.z = (1 - s) * ziel; c.children[0].rotation.x = c.userData.seite * (1 - sp) * spreiz; } else { c.children[0].rotation.z = s * ziel; c.rotation.x = -c.userData.seite * sp * spreiz; } } };
  const schritt = () => {
    const jetzt = performance.now() / 1000, dt = t ? Math.min(0.1, jetzt - t) : 0; t = jetzt;
    const soll = o.userData.zweibeinSoll ? 1 : 0; if (u !== soll) stellen(u + Math.sign(soll - u) * dt / KLAPP_S);
  };
  z.traverse(m => { if (m.isMesh) m.onBeforeRender = schritt; });
  z.userData.stellen = stellen; if (Z.offen) stellen(0);   // offen: im Modell ausgeklappt → zu Beginn einklappen
  return z;
}
